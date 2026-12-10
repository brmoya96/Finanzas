-- Categorías y reglas iniciales. Se cargan para un usuario con:
--   select sembrar_datos_iniciales('<uuid del usuario>');
-- Se puede correr más de una vez sin duplicar.

create function sembrar_datos_iniciales(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into categorias (user_id, nombre, tipo, color) values
    (p_user, 'Vivienda',          'gasto',   '#6366f1'),  -- dividendo, gastos comunes, contribuciones
    (p_user, 'Servicios básicos', 'gasto',   '#0ea5e9'),  -- luz, agua, gas, internet, celular
    (p_user, 'Supermercado',      'gasto',   '#22c55e'),
    (p_user, 'Restaurantes',      'gasto',   '#f97316'),
    (p_user, 'Delivery',          'gasto',   '#fb923c'),
    (p_user, 'Transporte',        'gasto',   '#eab308'),  -- bencina, TAG, Uber, estacionamiento
    (p_user, 'Salud',             'gasto',   '#ef4444'),
    (p_user, 'Deporte',           'gasto',   '#14b8a6'),
    (p_user, 'Suscripciones',     'gasto',   '#a855f7'),
    (p_user, 'Compras',           'gasto',   '#ec4899'),
    (p_user, 'Viajes',            'gasto',   '#06b6d4'),
    (p_user, 'Educación',         'gasto',   '#84cc16'),
    (p_user, 'Seguros',           'gasto',   '#64748b'),
    (p_user, 'Comisiones e intereses', 'gasto', '#78716c'),
    (p_user, 'Regalos',           'gasto',   '#f43f5e'),
    (p_user, 'Otros gastos',      'gasto',   '#94a3b8'),
    (p_user, 'Sueldo',            'ingreso', '#16a34a'),
    (p_user, 'Transferencias recibidas', 'ingreso', '#4ade80'),
    (p_user, 'Otros ingresos',    'ingreso', '#86efac'),
    (p_user, 'Pago tarjeta',      'transferencia_interna', '#cbd5e1'),
    (p_user, 'Ahorro e inversión','transferencia_interna', '#0f766e'),
    (p_user, 'Entre mis cuentas', 'transferencia_interna', '#e2e8f0')
  on conflict (user_id, nombre) do nothing;

  insert into reglas_categoria (user_id, patron, categoria_id, prioridad)
  select p_user, r.patron, c.id, 100
  from (values
    ('LIDER', 'Supermercado'), ('JUMBO', 'Supermercado'), ('UNIMARC', 'Supermercado'),
    ('SANTA ISABEL', 'Supermercado'), ('TOTTUS', 'Supermercado'), ('ACUENTA', 'Supermercado'),
    ('RAPPI', 'Delivery'), ('PEDIDOSYA', 'Delivery'), ('UBER EATS', 'Delivery'),
    ('UBER', 'Transporte'), ('DIDI', 'Transporte'), ('CABIFY', 'Transporte'),
    ('COPEC', 'Transporte'), ('SHELL', 'Transporte'), ('PETROBRAS', 'Transporte'), ('ARAMCO', 'Transporte'),
    ('AUTOPISTA', 'Transporte'),
    ('NETFLIX', 'Suscripciones'), ('SPOTIFY', 'Suscripciones'), ('YOUTUBE', 'Suscripciones'),
    ('DISNEY', 'Suscripciones'), ('APPLE.COM', 'Suscripciones'), ('GOOGLE', 'Suscripciones'),
    ('AMAZON PRIME', 'Suscripciones'), ('HBO', 'Suscripciones'), ('STRAVA', 'Suscripciones'),
    ('ENEL', 'Servicios básicos'), ('AGUAS ANDINAS', 'Servicios básicos'), ('METROGAS', 'Servicios básicos'),
    ('ENTEL', 'Servicios básicos'), ('MOVISTAR', 'Servicios básicos'), ('WOM', 'Servicios básicos'),
    ('VTR', 'Servicios básicos'), ('CLARO', 'Servicios básicos'),
    ('CRUZ VERDE', 'Salud'), ('SALCOBRAND', 'Salud'), ('AHUMADA', 'Salud'), ('CLINICA', 'Salud'),
    ('ISAPRE', 'Salud'), ('FONASA', 'Salud'),
    ('FALABELLA', 'Compras'), ('PARIS', 'Compras'), ('RIPLEY', 'Compras'), ('MERCADOLIBRE', 'Compras'),
    ('AMAZON', 'Compras'), ('SODIMAC', 'Compras'),
    ('LATAM', 'Viajes'), ('SKY AIRLINE', 'Viajes'), ('JETSMART', 'Viajes'), ('AIRBNB', 'Viajes'), ('BOOKING', 'Viajes'),
    ('DIVIDENDO', 'Vivienda'), ('GASTOS COMUNES', 'Vivienda'),
    ('COMISION', 'Comisiones e intereses'), ('INTERES', 'Comisiones e intereses'),
    ('PAGO TARJETA', 'Pago tarjeta'), ('PAGO TC', 'Pago tarjeta'),
    ('REMUNERACION', 'Sueldo'), ('SUELDO', 'Sueldo')
  ) as r(patron, categoria)
  join categorias c on c.user_id = p_user and c.nombre = r.categoria
  where not exists (
    select 1 from reglas_categoria x where x.user_id = p_user and x.patron = r.patron
  );
end $$;

revoke execute on function sembrar_datos_iniciales(uuid) from public, anon, authenticated;
