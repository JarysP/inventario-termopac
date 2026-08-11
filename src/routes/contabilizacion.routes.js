const express = require('express');
const router = express.Router();
const pool = require('../db');
const contabilidadService = require('../services/contabilidadService');

// Auxiliar por defecto para este módulo (Inventario) si el WS no expone
// uno con ese nombre exacto. Según WS_Contabilidad_Conexion.docx, el
// catálogo fijo es: Facturación=1, Nóminas=2, CxC=3, CxP=4, Otros Auxiliares=5.
const AUXILIAR_ID_DEFAULT = Number(process.env.CONTABILIDAD_AUXILIAR_ID || 5);

function periodoDesdeFecha(fecha) {
  const d = new Date(fecha);
  const anio = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return `${anio}-${mes}`;
}

// PANTALLA CONTABILIZAR
router.get('/', async (req, res) => {
  const { rows: pendientes } = await pool.query(
    `SELECT t.*, a.descripcion AS articulo_descripcion
       FROM transacciones t
       JOIN articulos a ON a.id = t.articulo_id
      WHERE t.id_asiento IS NULL
      ORDER BY t.fecha ASC, t.id ASC`
  );

  const totalMonto = pendientes.reduce((acc, t) => acc + Number(t.monto), 0);

  // El período tomado de la fecha más reciente entre las transacciones pendientes
  let periodo = '';
  let descripcionSugerida = 'Asiento de Inventarios';
  if (pendientes.length) {
    const ultimaFecha = pendientes[pendientes.length - 1].fecha;
    periodo = periodoDesdeFecha(ultimaFecha);
    descripcionSugerida = `Asiento de Inventarios correspondiente al periodo ${periodo}`;
  }

  let cuentas = [];
  let auxiliares = [];
  let errorWS = null;

  try {
    [cuentas, auxiliares] = await Promise.all([
      contabilidadService.getCuentas(),
      contabilidadService.getAuxiliares(),
    ]);
  } catch (err) {
    errorWS = err.message;
  }

  res.render('contabilizacion/index', {
    pendientes,
    totalMonto,
    descripcionSugerida,
    cuentas,
    auxiliares,
    auxiliarIdDefault: AUXILIAR_ID_DEFAULT,
    errorWS,
    exito: req.query.exito || null,
    error: req.query.error || null,
    baseUrl: contabilidadService.BASE_URL,
  });
});

// PROCESAR CONTABILIZACIÓN
router.post('/', async (req, res) => {
  const { descripcion, cuentaDebitoId, cuentaCreditoId, auxiliarId, ids } = req.body;

  const idsPendientes = (ids || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
    .map(Number);

  if (!idsPendientes.length) {
    return res.redirect('/contabilizacion?error=' + encodeURIComponent('No hay transacciones pendientes por contabilizar.'));
  }
  if (!cuentaDebitoId || !cuentaCreditoId) {
    return res.redirect('/contabilizacion?error=' + encodeURIComponent('Debes seleccionar cuenta débito y cuenta crédito.'));
  }

  const client = await pool.connect();
  try {
    // Recalcular el total exactamente sobre las transacciones que el usuario
    // vio en pantalla (por id), para no arrastrar nada que haya entrado después.
    const { rows: pendientes } = await client.query(
      `SELECT id, monto FROM transacciones WHERE id_asiento IS NULL AND id = ANY($1::int[])`,
      [idsPendientes]
    );

    if (!pendientes.length) {
      return res.redirect('/contabilizacion?error=' + encodeURIComponent('Las transacciones seleccionadas ya no están pendientes.'));
    }

    const totalMonto = pendientes.reduce((acc, t) => acc + Number(t.monto), 0);

    const asiento = {
      auxiliarId: Number(auxiliarId) || AUXILIAR_ID_DEFAULT,
      cuentaDebitoId: Number(cuentaDebitoId),
      cuentaCreditoId: Number(cuentaCreditoId),
      descripcion: descripcion && descripcion.trim() ? descripcion.trim() : 'Asiento de Inventarios',
      monto: Number(totalMonto.toFixed(2)),
    };

    const respuesta = await contabilidadService.enviarAsiento(asiento);
    const idAsiento = contabilidadService.extraerIdAsiento(respuesta);

    await client.query('BEGIN');
    await client.query(
      `UPDATE transacciones SET id_asiento = $1 WHERE id = ANY($2::int[])`,
      [idAsiento, pendientes.map((p) => p.id)]
    );
    await client.query('COMMIT');

    res.redirect(
      '/contabilizacion?exito=' +
        encodeURIComponent(`Asiento enviado correctamente${idAsiento ? ' (ID ' + idAsiento + ')' : ''}.`)
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.redirect('/contabilizacion?error=' + encodeURIComponent('No se pudo contabilizar: ' + err.message));
  } finally {
    client.release();
  }
});

module.exports = router;
