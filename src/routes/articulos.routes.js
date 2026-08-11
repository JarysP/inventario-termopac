const express = require('express');
const router = express.Router();
const pool = require('../db');

// LISTAR (con descripción del tipo de inventario)
router.get('/', async (req, res) => {
  const { rows } = await pool.query(`
    SELECT a.*, t.descripcion AS tipo_descripcion
      FROM articulos a
      JOIN tipos_inventario t ON t.id = a.tipo_inventario_id
     ORDER BY a.id`);
  res.render('articulos/list', { articulos: rows });
});

router.get('/nuevo', async (req, res) => {
  const { rows: tipos } = await pool.query('SELECT * FROM tipos_inventario WHERE estado=$1', ['ACTIVO']);
  res.render('articulos/form', { articulo: null, tipos });
});

router.post('/', async (req, res) => {
  const { descripcion, existencia, tipo_inventario_id, costo_unitario, estado } = req.body;
  
  const existenciaNum = Number(existencia);
  if (!Number.isFinite(existenciaNum) || existenciaNum <= 0) {
    return res.status(400).send('La existencia debe ser un número mayor a cero.');
  }

  const costoUnitarioNum = Number(costo_unitario);
  if (!Number.isFinite(costoUnitarioNum) || costoUnitarioNum <= 0) {
    return res.status(400).send('El costo unitario debe ser un número mayor a cero.');
  }

  await pool.query(
    `INSERT INTO articulos (descripcion, existencia, tipo_inventario_id, costo_unitario, estado)
     VALUES ($1,$2,$3,$4,$5)`,
    [descripcion, existenciaNum, tipo_inventario_id, costoUnitarioNum, estado || 'ACTIVO']
  );
  res.redirect('/articulos');
});

router.get('/:id/editar', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM articulos WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.redirect('/articulos');
  const { rows: tipos } = await pool.query('SELECT * FROM tipos_inventario WHERE estado=$1', ['ACTIVO']);
  res.render('articulos/form', { articulo: rows[0], tipos });
});

router.put('/:id', async (req, res) => {
  const { descripcion, existencia, tipo_inventario_id, costo_unitario, estado } = req.body;

  const existenciaNum = Number(existencia);
  if (!Number.isFinite(existenciaNum) || existenciaNum <= 0) {
    return res.status(400).send('La existencia debe ser un número mayor a cero.');
  }

  const costoUnitarioNum = Number(costo_unitario);
  if (!Number.isFinite(costoUnitarioNum) || costoUnitarioNum <= 0) {
    return res.status(400).send('El costo unitario debe ser un número mayor a cero.');
  }

  await pool.query(
    `UPDATE articulos
        SET descripcion=$1, existencia=$2, tipo_inventario_id=$3, costo_unitario=$4, estado=$5
      WHERE id=$6`,
    [descripcion, existenciaNum, tipo_inventario_id, costoUnitarioNum, estado, req.params.id]
  );
  res.redirect('/articulos');
});

router.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM articulos WHERE id=$1', [req.params.id]);
  res.redirect('/articulos');
});

module.exports = router;