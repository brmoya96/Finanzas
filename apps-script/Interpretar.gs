/**
 * Interpreta un correo del Banco de Chile y devuelve un movimiento, o null si no es uno.
 * Funciones puras (sin servicios de Google) para poder probarlas fuera de Apps Script.
 */

function interpretarCorreo(asunto, texto, fechaCorreo, ctx) {
  const t = texto.replace(/[|*]/g, ' ').replace(/\s+/g, ' ');
  const a = normalizar(asunto);
  let mov = null;

  if (a.startsWith('COMPRA CON TARJETA DE CREDITO') || a.startsWith('CARGO EN CUENTA')) {
    const m = t.match(/compra por (US\$|USD|\$)\s?([\d.,]+) con (?:Tarjeta de Cr[ée]dito|cargo a Cuenta) \D*(\d{4}) en (.+?) el (\d{2}\/\d{2}\/\d{4}) (\d{2}:\d{2})/i);
    if (!m) return null;
    const usd = m[1] !== '$';
    mov = {
      fecha: fechaChile(m[5], m[6]),
      cuenta: cuentaPorDigitos(ctx.cuentas, m[3]),
      tipo: 'Gasto',
      comercio: m[4].trim(),
      descripcion: asunto,
      monto: monto(m[2], usd),
      moneda: usd ? 'USD' : 'CLP',
    };
  } else if (a.startsWith('TRANSFERENCIA A TERCEROS')) {
    const cuentaOrigen = (t.match(/Origen .*?N\S* de Cuenta ([\d-]+)/i) || [])[1] || '';
    const destino = t.split(/Destino/i)[1] || '';
    const nombre = ((destino.match(/Nombre y Apellido (.+?) Rut/i) || [])[1] || '').trim();
    const rut = (destino.match(/Rut ([\dkK.-]+)/i) || [])[1] || '';
    const banco = ((destino.match(/Banco (.+?) (?:Email|Monto)/i) || [])[1] || '').trim();
    const m = t.match(/Monto \$\s?([\d.]+)/i);
    const f = t.match(/(\d{2}) de (\w+) de (\d{4}) (\d{2}:\d{2})/i);
    if (!m) return null;
    const propia = ctx.config.rut && limpiarRut(rut) === ctx.config.rut;
    // A tu propia cuenta en el "Banco para efectivo" (Configuración) es plata que sacas para pagar en mano: gasto.
    const efectivo = propia && ctx.config.bancoEfectivo && normalizar(banco) === ctx.config.bancoEfectivo;
    mov = {
      fecha: f ? fechaChileTexto(f[1], f[2], f[3], f[4]) : fechaCorreo,
      cuenta: cuentaPorDigitos(ctx.cuentas, cuentaOrigen.replace(/\D/g, '').slice(-4)),
      tipo: propia && !efectivo ? 'Transferencia interna' : 'Gasto',
      comercio: nombre,
      descripcion: 'Transferencia a ' + nombre + (banco ? ' (' + banco + ')' : '') + (efectivo ? ' para efectivo' : ''),
      monto: monto(m[1], false),
      moneda: 'CLP',
      categoria: efectivo ? ctx.config.categoriaEfectivo : (propia ? 'Entre mis cuentas' : ''),
    };
  } else if (a.startsWith('AVISO DE TRANSFERENCIA DE FONDOS')) {
    // Llega cuando alguien con cuenta en Banco de Chile te transfiere.
    // Si el que transfiere eres tú, es copia de una "Transferencia a Terceros": se ignora.
    const quien = ((t.match(/cliente (.+?) ha efectuado/i) || [])[1] || '').trim();
    if (!quien || (ctx.config.nombre && normalizar(quien).startsWith(ctx.config.nombre))) return null;
    const m = t.match(/Monto \$\s?([\d.]+)/i);
    const f = t.match(/(\d{2}) de (\w+) de (\d{4}) (\d{2}:\d{2})/i);
    const cta = ((t.match(/Cuenta destino .*?([\d-]{8,})/i) || [])[1] || '').replace(/\D/g, '').slice(-4);
    if (!m) return null;
    mov = {
      fecha: f ? fechaChileTexto(f[1], f[2], f[3], f[4]) : fechaCorreo,
      cuenta: cuentaPorDigitos(ctx.cuentas, cta),
      tipo: 'Ingreso',
      comercio: quien,
      descripcion: 'Transferencia de ' + quien,
      monto: monto(m[1], false),
      moneda: 'CLP',
    };
  } else if (a.startsWith('TRANSFERENCIAS DE FONDOS DE ')) {
    const quien = asunto.replace(/^Transferencias de Fondos de /i, '').trim();
    const m = t.match(/le ha transferido \$\s?([\d.]+)/i) || t.match(/Monto \$\s?([\d.]+)/i);
    const cta = ((t.match(/Cuenta (\d{6,})/i) || [])[1] || '').slice(-4);
    if (!m) return null;
    mov = {
      fecha: fechaCorreo,
      cuenta: cuentaPorDigitos(ctx.cuentas, cta),
      tipo: 'Ingreso',
      comercio: quien,
      descripcion: 'Transferencia de ' + quien,
      monto: monto(m[1], false),
      moneda: 'CLP',
    };
  } else if (a.startsWith('TRANSFERENCIAS DE FONDOS A ')) {
    const quien = asunto.replace(/^Transferencias de Fondos a /i, '').trim();
    const m = t.match(/Monto \$\s?([\d.]+)/i);
    const cta = ((t.match(/desde su Cuenta \w+ (\d{6,})/i) || [])[1] || '').slice(-4);
    if (!m) return null;
    mov = {
      fecha: fechaCorreo,
      cuenta: cuentaPorDigitos(ctx.cuentas, cta),
      tipo: 'Gasto',
      comercio: quien,
      descripcion: 'Transferencia a ' + quien,
      monto: monto(m[1], false),
      moneda: 'CLP',
    };
  } else if (a.startsWith('PAGO DE TARJETA DE CREDITO')) {
    const m = t.match(/Monto \$\s?([\d.]+)/i);
    const f = t.match(/(\d{2}) de (\w+) de (\d{4}) (\d{2}:\d{2})/i);
    const cta = ((t.match(/N\S* de cuenta ([\d-]+)/i) || [])[1] || '').replace(/\D/g, '').slice(-4);
    if (!m) return null;
    mov = {
      fecha: f ? fechaChileTexto(f[1], f[2], f[3], f[4]) : fechaCorreo,
      cuenta: cuentaPorDigitos(ctx.cuentas, cta),
      tipo: 'Transferencia interna',
      comercio: 'Pago tarjeta de crédito',
      descripcion: asunto,
      monto: monto(m[1], false),
      moneda: 'CLP',
      categoria: 'Pago tarjeta',
    };
  } else {
    // "Comprobante Pago Tarjeta" repite el pago anterior; el resto no son movimientos.
    return null;
  }

  // Solo el comercio o la contraparte: la descripción trae el nombre del banco (Falabella, Ripley...) y confunde las reglas.
  if (!mov.categoria) mov.categoria = categorizar(ctx.reglas, mov.comercio);
  if (!mov.categoria && mov.tipo === 'Ingreso') mov.categoria = 'Transferencias recibidas';
  return mov;
}

function categorizar(reglas, texto) {
  const t = normalizar(texto);
  const orden = reglas.slice().sort((x, y) => y.patron.length - x.patron.length);
  const r = orden.find(r => t.includes(normalizar(r.patron)));
  return r ? r.categoria : '';
}

function cuentaPorDigitos(cuentas, digitos) {
  const c = cuentas.find(c => digitos && c.digitos === digitos);
  return c ? c.nombre : (digitos ? 'Desconocida ****' + digitos : '');
}

function monto(txt, conDecimales) {
  // Formato chileno: 70.000 o 12,50 (USD)
  if (conDecimales) return parseFloat(txt.replace(/\./g, '').replace(',', '.'));
  return parseInt(txt.replace(/[.,]/g, ''), 10);
}

function normalizar(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
}

function limpiarRut(r) {
  return String(r).replace(/[^\dkK]/g, '').toUpperCase();
}

const MESES_ = { enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7, septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11 };

function fechaChile(dmy, hm) {
  const [d, m, y] = dmy.split('/').map(Number);
  const [h, mi] = hm.split(':').map(Number);
  return new Date(y, m - 1, d, h, mi);
}

function fechaChileTexto(d, mes, y, hm) {
  const [h, mi] = hm.split(':').map(Number);
  return new Date(Number(y), MESES_[mes.toLowerCase()], Number(d), h, mi);
}

if (typeof module !== 'undefined') module.exports = { interpretarCorreo, categorizar };
