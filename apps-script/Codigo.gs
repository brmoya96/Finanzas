/**
 * Finanzas personales: captura automática de correos del Banco de Chile.
 *
 * Se instala dentro de la planilla "Finanzas personales" (Extensiones > Apps Script).
 * Funciones para correr a mano:
 *   - probarLectura():      muestra en el registro lo que entendería de los últimos correos, sin escribir nada.
 *   - importarHistorial():  carga los movimientos de los últimos DIAS_HISTORIAL días.
 *   - instalarActivadores(): deja corriendo la captura cada 15 minutos y el tipo de cambio cada mañana.
 */

const DIAS_HISTORIAL = 90;
const HOJA_MOV = 'Movimientos';
const HOJA_CUENTAS = 'Cuentas';
const HOJA_REGLAS = 'Reglas';
const HOJA_TC = 'Tipos de cambio';
const HOJA_CONFIG = 'Configuración';
const CONSULTA = '{from:(bancochile.cl) subject:"Liquidación de Remuneración"} -subject:(cartola OR "estado de cuenta" OR clave OR notificación OR Fw)';

// ---------------------------------------------------------------- activadores

function instalarActivadores() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('capturarCorreos').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('actualizarTiposDeCambio').timeBased().everyDays(1).atHour(9).create();
  capturarCorreos();
  actualizarTiposDeCambio();
}

function capturarCorreos() {
  procesar_('newer_than:3d', false);
}

function importarHistorial() {
  procesar_('newer_than:' + DIAS_HISTORIAL + 'd', false);
}

function probarLectura() {
  procesar_('newer_than:15d', true);
}

// ---------------------------------------------------------------- proceso

function procesar_(filtroFecha, soloMostrar) {
  const ss = SpreadsheetApp.getActive();
  const hoja = ss.getSheetByName(HOJA_MOV);
  const ctx = {
    cuentas: leerCuentas_(ss),
    reglas: leerReglas_(ss),
    config: leerConfig_(ss),
  };
  const yaCargados = new Set(
    hoja.getRange(2, 1, Math.max(hoja.getLastRow() - 1, 1), 1).getValues().flat().filter(String).map(String)
  );

  const filas = [];
  let inicio = 0;
  while (true) {
    const hilos = GmailApp.search(CONSULTA + ' ' + filtroFecha, inicio, 100);
    if (hilos.length === 0) break;
    hilos.forEach(hilo => hilo.getMessages().forEach(msg => {
      const id = msg.getId();
      if (yaCargados.has(id)) return;
      const asunto = msg.getSubject();
      const mov = /Liquidaci.n de Remuneraci.n/i.test(asunto)
        ? leerLiquidacion_(msg, ctx)
        : interpretarCorreo(asunto, textoPlano_(msg.getBody()), msg.getDate(), ctx);
      if (!mov) return;
      yaCargados.add(id);
      filas.push([
        id, mov.fecha, null, mov.cuenta, mov.tipo, mov.comercio, mov.descripcion,
        mov.monto, mov.moneda, null, mov.categoria || '', '', '', 'Correo', '',
      ]);
    }));
    inicio += hilos.length;
    if (hilos.length < 100) break;
  }

  if (soloMostrar) {
    filas.forEach(f => Logger.log([f[1], f[3], f[4], f[5], f[7], f[8], f[10]].join(' | ')));
    Logger.log(filas.length + ' movimientos nuevos (no se escribió nada).');
    return filas;
  }
  if (filas.length === 0) return filas;

  filas.sort((a, b) => a[1] - b[1]);
  const desde = siguienteFilaLibre_(hoja);
  // Columnas C (Mes) y J (Monto CLP) se calculan con fórmulas: se escriben por bloques sin tocarlas.
  hoja.getRange(desde, 1, filas.length, 2).setValues(filas.map(f => f.slice(0, 2)));
  hoja.getRange(desde, 4, filas.length, 6).setValues(filas.map(f => f.slice(3, 9)));
  hoja.getRange(desde, 11, filas.length, 5).setValues(filas.map(f => f.slice(10, 15)));
  return filas;
}

function siguienteFilaLibre_(hoja) {
  const ids = hoja.getRange('A:A').getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] !== '') return i + 2;
  return 2;
}

function textoPlano_(html) {
  const acentos = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' };
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&([aeiouAEIOU])acute;/g, (_, v) => acentos[v])
    .replace(/&ntilde;/g, 'ñ').replace(/&Ntilde;/g, 'Ñ')
    .replace(/&ordm;/g, 'º').replace(/&deg;/g, '°')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

// ---------------------------------------------------------------- sueldo

/**
 * Lee el líquido a pagar del PDF adjunto a "Liquidación de Remuneración".
 * Necesita el servicio avanzado "Drive API" activado en el proyecto (Servicios > Drive API).
 * Convierte el PDF a un documento temporal para leer el texto y luego lo borra.
 */
function leerLiquidacion_(msg, ctx) {
  if (typeof Drive === 'undefined') {
    Logger.log('Para leer liquidaciones activa el servicio Drive API (Servicios > + > Drive API).');
    return null;
  }
  const pdf = msg.getAttachments().find(a => /pdf$/i.test(a.getName()));
  if (!pdf) return null;
  const doc = Drive.Files.create(
    { name: 'tmp-liquidacion', mimeType: MimeType.GOOGLE_DOCS },
    pdf.copyBlob(),
    { ocrLanguage: 'es' }
  );
  let texto = '';
  try {
    texto = DocumentApp.openById(doc.id).getBody().getText();
  } finally {
    DriveApp.getFileById(doc.id).setTrashed(true);
  }
  const m = texto.match(/LIQUIDO A PAGAR\s+([\d.]+)/i);
  if (!m) return null;
  const cta = ((texto.match(/N.mero de cuenta\s+(\d+)/i) || [])[1] || '').slice(-4);
  const periodo = ((msg.getPlainBody().match(/correspondiente a ([^.]+)\./i) || [])[1] || '').trim();
  return {
    fecha: msg.getDate(),
    cuenta: cuentaPorDigitos(ctx.cuentas, cta),
    tipo: 'Ingreso',
    comercio: ctx.config.empleador || 'Sueldo',
    descripcion: 'Liquidación de remuneración ' + periodo,
    monto: parseInt(m[1].replace(/\./g, ''), 10),
    moneda: 'CLP',
    categoria: 'Sueldo',
  };
}

// ---------------------------------------------------------------- lectura de hojas

function leerCuentas_(ss) {
  return ss.getSheetByName(HOJA_CUENTAS).getDataRange().getValues().slice(1)
    .filter(r => r[0])
    .map(r => ({ nombre: String(r[0]), institucion: String(r[1]), tipo: String(r[2]), digitos: String(r[4]).trim() }));
}

function leerReglas_(ss) {
  return ss.getSheetByName(HOJA_REGLAS).getDataRange().getValues().slice(1)
    .filter(r => r[0] && r[1])
    .map(r => ({ patron: String(r[0]).toUpperCase(), categoria: String(r[1]) }));
}

function leerConfig_(ss) {
  const hoja = ss.getSheetByName(HOJA_CONFIG);
  const cfg = {};
  if (hoja) hoja.getDataRange().getValues().slice(1).forEach(r => { if (r[0]) cfg[String(r[0])] = String(r[1]); });
  return {
    rut: limpiarRut(cfg['Mi RUT'] || ''),
    nombre: normalizar(cfg['Mi nombre'] || ''),
    bancoEfectivo: normalizar(cfg['Banco para efectivo'] || ''),
    categoriaEfectivo: cfg['Categoría del efectivo'] || '',
    empleador: cfg['Empleador'] || '',
  };
}

// ---------------------------------------------------------------- tipo de cambio

function actualizarTiposDeCambio() {
  const hoja = SpreadsheetApp.getActive().getSheetByName(HOJA_TC);
  const r = UrlFetchApp.fetch('https://mindicador.cl/api', { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return;
  const d = JSON.parse(r.getContentText());
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const ultima = hoja.getLastRow();
  if (ultima > 1) {
    const f = hoja.getRange(ultima, 1).getValue();
    if (f instanceof Date && f.getTime() === hoy.getTime()) return;
  }
  hoja.appendRow([hoy, d.dolar.valor, d.uf.valor]);
}
