-- Esquema inicial de Finanzas personales
-- Monedas: CLP, USD y UF (el crédito hipotecario suele estar en UF).
-- Cada fila tiene user_id para que RLS solo deje ver los datos propios.
-- Los procesos automáticos (lectura de correos) usan la service role key y
-- deben enviar user_id explícitamente.

create type moneda as enum ('CLP', 'USD', 'UF');

create type tipo_cuenta as enum (
  'cuenta_corriente', 'cuenta_vista', 'tarjeta_credito', 'linea_credito',
  'inversion', 'credito_hipotecario', 'credito_consumo', 'efectivo', 'otro'
);

create type tipo_movimiento as enum ('gasto', 'ingreso', 'transferencia_interna');

create type origen_movimiento as enum ('email', 'cartola', 'manual');

-- Cuentas: corriente, tarjetas, inversiones y deudas (en cualquier banco)
create table cuentas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null,
  institucion text not null,              -- 'Banco de Chile', 'Santander', corredora...
  tipo tipo_cuenta not null,
  moneda moneda not null default 'CLP',
  ultimos_digitos text,                   -- para reconocer la cuenta en los correos
  activa boolean not null default true,
  creado_en timestamptz not null default now()
);

-- Categorías con jerarquía opcional (ej. Comida > Delivery)
create table categorias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null,
  tipo tipo_movimiento not null,
  padre_id uuid references categorias(id) on delete set null,
  color text,
  icono text,
  unique (user_id, nombre)
);

-- Movimientos: cada compra, transferencia o ingreso
create table movimientos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cuenta_id uuid not null references cuentas(id) on delete restrict,
  fecha timestamptz not null,
  tipo tipo_movimiento not null,
  monto numeric(16,2) not null check (monto >= 0),   -- siempre positivo; el signo lo da "tipo"
  moneda moneda not null default 'CLP',
  monto_clp numeric(16,0),                          -- convertido con tipos_cambio
  comercio text,                                    -- comercio o contraparte de la transferencia
  descripcion text,
  categoria_id uuid references categorias(id) on delete set null,
  categoria_manual boolean not null default false,  -- true si tú la corregiste (no la pisa la regla)
  cuota_actual smallint,
  cuotas_total smallint,
  origen origen_movimiento not null,
  origen_ref text,                                  -- id del correo o línea de cartola, evita duplicados
  notas text,
  creado_en timestamptz not null default now(),
  unique (user_id, origen, origen_ref)
);
create index movimientos_fecha_idx on movimientos (user_id, fecha desc);
create index movimientos_categoria_idx on movimientos (categoria_id);

-- Reglas para categorizar automáticamente por texto del comercio
create table reglas_categoria (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patron text not null,                -- se compara con ILIKE '%patron%' contra comercio/descripcion
  categoria_id uuid not null references categorias(id) on delete cascade,
  prioridad int not null default 100,  -- menor número gana
  creado_en timestamptz not null default now()
);

-- Valor diario de USD y UF en pesos
create table tipos_cambio (
  fecha date not null,
  moneda moneda not null check (moneda <> 'CLP'),
  valor_clp numeric(12,4) not null,
  primary key (fecha, moneda)
);

-- Fotos de saldo para inversiones y deudas (patrimonio en el tiempo)
create table saldos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cuenta_id uuid not null references cuentas(id) on delete cascade,
  fecha date not null,
  saldo numeric(16,4) not null,        -- en la moneda de la cuenta; deudas en positivo
  origen origen_movimiento not null default 'manual',
  unique (cuenta_id, fecha)
);

-- Detalle de créditos (hipotecario Santander, consumo, etc.)
create table creditos (
  cuenta_id uuid primary key references cuentas(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  monto_original numeric(16,4) not null,
  tasa_anual numeric(6,4),             -- ej. 0.0450 = 4,5 %
  plazo_meses int,
  cuota_mensual numeric(16,4),         -- en la moneda de la cuenta (UF para hipotecario)
  fecha_inicio date,
  dia_pago smallint check (dia_pago between 1 and 31)
);

-- Presupuesto mensual por categoría
create table presupuestos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  categoria_id uuid not null references categorias(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  monto_clp numeric(16,0) not null,
  unique (user_id, categoria_id, mes)
);

-- Seguridad: cada usuario solo ve lo suyo
do $$
declare t text;
begin
  foreach t in array array['cuentas','categorias','movimientos','reglas_categoria','saldos','creditos','presupuestos'] loop
    execute format('alter table %I enable row level security', t);
    execute format($p$create policy "propios_%1$s" on %1$I for all to authenticated
                     using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
  end loop;
end $$;

alter table tipos_cambio enable row level security;
create policy "leer_tipos_cambio" on tipos_cambio for select to authenticated using (true);

-- Resumen mensual por categoría (solo gastos e ingresos, sin transferencias internas)
create view resumen_mensual with (security_invoker = true) as
select
  m.user_id,
  date_trunc('month', m.fecha at time zone 'America/Santiago')::date as mes,
  m.tipo,
  coalesce(c.nombre, 'Sin categoría') as categoria,
  count(*) as cantidad,
  sum(m.monto_clp) as total_clp
from movimientos m
left join categorias c on c.id = m.categoria_id
where m.tipo <> 'transferencia_interna'
group by 1, 2, 3, 4;

-- Categoriza un movimiento con la primera regla que calce
create function aplicar_reglas_categoria() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.categoria_manual or new.categoria_id is not null then
    return new;
  end if;
  select r.categoria_id into new.categoria_id
  from reglas_categoria r
  where r.user_id = new.user_id
    and (coalesce(new.comercio, '') ilike '%' || r.patron || '%'
         or coalesce(new.descripcion, '') ilike '%' || r.patron || '%')
  order by r.prioridad, length(r.patron) desc
  limit 1;
  return new;
end $$;

create trigger movimientos_categorizar
before insert or update of comercio, descripcion, categoria_id on movimientos
for each row execute function aplicar_reglas_categoria();

-- Convierte a CLP con el tipo de cambio del día (o el último disponible)
create function calcular_monto_clp() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.moneda = 'CLP' then
    new.monto_clp := round(new.monto);
  else
    select round(new.monto * tc.valor_clp) into new.monto_clp
    from tipos_cambio tc
    where tc.moneda = new.moneda and tc.fecha <= (new.fecha at time zone 'America/Santiago')::date
    order by tc.fecha desc limit 1;
  end if;
  return new;
end $$;

create trigger movimientos_monto_clp
before insert or update of monto, moneda, fecha on movimientos
for each row execute function calcular_monto_clp();
