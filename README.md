# Finanzas

Seguimiento personal de gastos, ingresos, inversiones y deudas (CLP, USD y UF).

## Base de datos (Supabase)

Las migraciones están en `supabase/migrations/`:

- `..._esquema_inicial.sql`: cuentas, movimientos, categorías, reglas de categorización,
  tipos de cambio, saldos (inversiones y deudas), créditos y presupuestos. Incluye RLS,
  la vista `resumen_mensual` y triggers que categorizan y convierten a CLP al insertar.
- `..._categorias_iniciales.sql`: función `sembrar_datos_iniciales(user_id)` con
  categorías y reglas para comercios chilenos comunes.
