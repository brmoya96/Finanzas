# Finanzas

Seguimiento personal de gastos, ingresos, inversiones y deudas (CLP, USD y UF).

## Cómo está armado

1. **Base de datos:** una planilla de Google Sheets ("Finanzas personales") en Google Drive.
   La estructura está descrita en [docs/planilla.md](docs/planilla.md).
2. **Captura automática** (próximo paso): un Google Apps Script lee los correos del
   Banco de Chile y agrega cada compra o transferencia a la hoja Movimientos.
3. **Dashboard web** (más adelante): lee la planilla y muestra el resumen.
