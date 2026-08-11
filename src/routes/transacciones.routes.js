const express = require('express');
const router = express.Router();
const pool = require('../db');

// LISTAR (incluye consulta por criterios: artículo y/o tipo)
router.get('/', async (req, res) => {
  const { articulo_id, tipo_transaccion } = req.query;
  const conditions = [];
  const values = [];

  if (articulo_id) {
    values.push(articulo_id);
    conditions.push(`t.articulo_id = $${values.length}`);
  }
  if (tipo_transaccion) {
    values.push(tipo_transaccion);
    conditions.push(`t.tipo_transaccion = $${values.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await pool.query(
    `SELECT t.*, a.descripcion AS articulo_descripcion
       FROM transacciones t
       JOIN articulos a ON a.id = t.articulo_id
       ${where}
      ORDER BY t.fecha DESC, t.id DESC`,
    values
  );
  const { rows: articulos } = await pool.query('SELECT id, descripcion FROM articulos ORDER BY descripcion');
  res.render('transacciones/list', {
    transacciones: rows,
    articulos,
    filtro: { articulo_id: articulo_id || '', tipo_transaccion: tipo_transaccion || '' }
  });
});

// FORM CREAR (incluye ENTRADA, SALIDA y TRASLADO; el trigger valida y actualiza existencia)
router.get('/nuevo', async (req, res) => {
  // SE AGREGA costo_unitario A LA CONSULTA SQL:
  const { rows: articulos } = await pool.query('SELECT id, descripcion, costo_unitario FROM articulos ORDER BY descripcion');
  res.render('transacciones/form', { articulos });
});

router.post('/', async (req, res) => {
  const { tipo_transaccion, articulo_id, cantidad } = req.body;
  const cantidadNum = Number(cantidad);

  if (!Number.isFinite(cantidadNum) || cantidadNum <= 0) {
    return res.status(400).send('La cantidad debe ser un número mayor a cero.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // El monto SIEMPRE se calcula en el servidor con el costo_unitario
    // real del artículo (nunca se confía en un precio enviado por el cliente).
    const { rows } = await client.query(
      'SELECT costo_unitario FROM articulos WHERE id = $1 FOR UPDATE',
      [articulo_id]
    );
    if (!rows.length) throw new Error('El artículo no existe.');

    const costoUnitario = Number(rows[0].costo_unitario);
    const montoNum = Math.abs(cantidadNum) * costoUnitario;

    // El trigger trg_transaccion_actualiza_existencia valida existencia
    // suficiente y actualiza articulos.existencia según tipo_transaccion.
    await client.query(
      `INSERT INTO transacciones (tipo_transaccion, articulo_id, cantidad, monto, origen)
       VALUES ($1,$2,$3,$4,'MANUAL')`,
      [tipo_transaccion, articulo_id, cantidadNum, montoNum]
    );

    await client.query('COMMIT');
    res.redirect('/transacciones');
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).send('Error registrando transacción: ' + err.message);
  } finally {
    client.release();
  }
});

module.exports = router;