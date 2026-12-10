# Planilla "Finanzas personales"

Configuración regional: Chile (`es_CL`), zona horaria America/Santiago.
Ojo: con esa configuración las fórmulas usan `;` como separador de argumentos.

| Hoja | Columnas | Notas |
|---|---|---|
| Resumen | Mes (B3, editable), Ingresos, Gastos, Ahorro, Tasa de ahorro, Movimientos sin categoría; tabla por categoría desde la fila 11 (gasto, presupuesto, diferencia, % del gasto) | Todo son fórmulas. Excluye transferencias internas. |
| Movimientos | A ID · B Fecha · C Mes (fórmula) · D Cuenta · E Tipo · F Comercio o contraparte · G Descripción · H Monto · I Moneda · J Monto CLP (fórmula) · K Categoría · L Cuota · M Total cuotas · N Origen · O Notas | Monto siempre positivo; el signo lo da Tipo (Gasto, Ingreso, Transferencia interna). ID = id del correo para no duplicar. C y J se calculan solas: no escribir en ellas. |
| Cuentas | Cuenta · Institución · Tipo · Moneda · Últimos dígitos · Activa | Banco de Chile (cuenta corriente y tarjeta), Santander (cuenta y crédito hipotecario en UF). |
| Categorías | Categoría · Tipo · Presupuesto mensual (CLP) | 22 categorías iniciales. |
| Reglas | Texto a buscar en el comercio · Categoría | El script debe probar primero los textos más largos (UBER EATS antes que UBER). |
| Saldos | Fecha · Cuenta · Saldo · Moneda (fórmula) · Saldo CLP (fórmula) | Fotos de saldo para inversiones y deudas. |
| Créditos | Cuenta · Monto original · Moneda (fórmula) · Tasa anual · Plazo · Dividendo mensual · Fecha de inicio · Día de pago | Crédito hipotecario Santander. |
| Tipos de cambio | Fecha · USD (CLP) · UF (CLP) | Ordenado por fecha ascendente; la conversión usa el último valor anterior o igual a la fecha. |
