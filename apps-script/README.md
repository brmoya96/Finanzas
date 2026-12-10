# Captura automática de correos del Banco de Chile

El script lee los correos del Banco de Chile en tu Gmail y agrega cada movimiento a la hoja
**Movimientos** de la planilla "Finanzas personales". No borra ni modifica correos.

## Qué entiende

| Asunto del correo | Se registra como |
|---|---|
| Compra con Tarjeta de Crédito | Gasto en la tarjeta (CLP o USD) |
| Cargo en Cuenta | Gasto en la cuenta corriente |
| Transferencia a Terceros | Gasto. Si va a tu propia cuenta: Transferencia interna, salvo en el "Banco para efectivo" de la hoja Configuración, que cuenta como gasto en la categoría que indiques ahí |
| Transferencias de Fondos a … (ej. Servipag) | Gasto |
| Transferencias de Fondos de … | Ingreso |
| Aviso de transferencia de fondos | Ingreso, salvo que el que transfiere seas tú (es copia de la anterior) |
| Liquidación de Remuneración (PDF adjunto) | Ingreso, categoría Sueldo, con el líquido a pagar. Necesita el servicio Drive API |
| Pago de Tarjeta de Crédito Nacional | Transferencia interna, categoría Pago tarjeta |
| Comprobante Pago Tarjeta, cartolas, estados de cuenta, avisos de clave | Se ignoran |

La categoría sale de la hoja **Reglas** (gana el texto más largo). Si ninguna calza, queda vacía
para que la elijas tú; la próxima vez agrega una regla.

## Instalación (una vez, unos 5 minutos)

1. Abre la planilla y ve a **Extensiones > Apps Script**.
2. Borra lo que haya en `Código.gs` y pega el contenido de [`Codigo.gs`](Codigo.gs).
3. Crea un archivo nuevo (**+ > Secuencia de comandos**) llamado `Interpretar` y pega [`Interpretar.gs`](Interpretar.gs).
4. En **Servicios** (el + al lado izquierdo) agrega **Drive API**. Se usa para leer el PDF de tu liquidación de sueldo.
5. Guarda. En **Configuración del proyecto** (engranaje), revisa que la zona horaria sea `(GMT-03:00) Santiago`.
6. Elige la función `probarLectura` arriba y presiona **Ejecutar**. Google te pedirá permisos
   (leer Gmail, editar la planilla, conectarse a mindicador.cl para el dólar y la UF). Acepta.
   En **Registro de ejecución** verás lo que entendió de los correos de los últimos 15 días, sin escribir nada.
7. Si se ve bien, ejecuta `importarHistorial` (carga los últimos 90 días).
8. Ejecuta `instalarActivadores`. Desde ahí revisa el correo cada 15 minutos y actualiza el dólar y la UF cada mañana.

Para volver a cargar todo desde cero, borra las filas de Movimientos y ejecuta `importarHistorial` otra vez:
el ID de cada correo evita duplicados.

## Gastos compartidos o que no son tuyos

La columna **Mi parte** de la hoja Reglas indica qué porcentaje del movimiento es tuyo
(vacío = 100%). Ejemplos: 50% para lo que compartes con tu pareja, 0% para pagos que haces
por cuenta de terceros o devoluciones de deudas. El Resumen usa la columna **Mi monto CLP**.
