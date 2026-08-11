// =========================================================
// Cliente del WS de Contabilidad
// Documentado en: WS_Contabilidad_Conexion.docx /
//                 WS_Contabilidad_Consulta_Catalogos.docx
//
// Endpoints:
//   GET  /api/cuentas      -> catálogo de cuentas contables
//   GET  /api/auxiliares   -> catálogo de auxiliares (grupos)
//   POST /api/entradas     -> registra el asiento (WS genera
//                             internamente la línea DB y CR)
//
// Nota: el servidor gratuito (Render) puede tardar ~50s en
// la primera petición tras un rato inactivo ("cold start"),
// por eso el timeout es generoso.
// =========================================================

const BASE_URL = process.env.CONTABILIDAD_BASE_URL || 'https://sistema-contabilidad.onrender.com';
const TIMEOUT_MS = Number(process.env.CONTABILIDAD_TIMEOUT_MS || 60000);

async function fetchConTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const mensaje = (data && (data.mensaje || data.message || data.error)) || `HTTP ${res.status}`;
      throw new Error(mensaje);
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(
        `El servicio de Contabilidad no respondió en ${TIMEOUT_MS / 1000}s (posible cold start del servidor gratuito). Intenta de nuevo.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** GET /api/cuentas -> [{ id, codigo, nombre, permiteTransacciones, estado }] */
async function getCuentas() {
  const data = await fetchConTimeout(`${BASE_URL}/api/cuentas`);
  return Array.isArray(data) ? data : [];
}

/** GET /api/auxiliares -> [{ id, nombre, descripcion, estado }] */
async function getAuxiliares() {
  const data = await fetchConTimeout(`${BASE_URL}/api/auxiliares`);
  return Array.isArray(data) ? data : [];
}

/**
 * POST /api/entradas
 * Envía una sola línea; el WS genera automáticamente el
 * débito y el crédito.
 * @param {{auxiliarId:number, cuentaDebitoId:number, cuentaCreditoId:number, descripcion:string, monto:number}} asiento
 */
async function enviarAsiento(asiento) {
  const data = await fetchConTimeout(`${BASE_URL}/api/entradas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(asiento),
  });
  return data;
}

/** Intenta extraer el id del asiento devuelto por el WS, sin importar el nombre exacto del campo. */
function extraerIdAsiento(respuesta) {
  if (!respuesta || typeof respuesta !== 'object') return null;
  const candidatos = ['id', 'asientoId', 'idAsiento', 'numeroAsiento', 'entradaId'];
  for (const campo of candidatos) {
    if (respuesta[campo] !== undefined && respuesta[campo] !== null) {
      return respuesta[campo];
    }
  }
  return null;
}

module.exports = { getCuentas, getAuxiliares, enviarAsiento, extraerIdAsiento, BASE_URL };
