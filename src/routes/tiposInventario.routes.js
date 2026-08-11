const express = require('express');
const router = express.Router();
const pool = require('../db');

// LISTAR
router.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM tipos_inventario ORDER BY id');
  res.render('tiposInventario/list', { tipos: rows });
});

// FORM CREAR
router.get('/nuevo', (req, res) => {
  res.render('tiposInventario/form', { tipo: null });
});

// CREAR
router.post('/', async (req, res) => {
  const { descripcion, cuenta_contable, estado } = req.body;
  await pool.query(
    'INSERT INTO tipos_inventario (descripcion, cuenta_contable, estado) VALUES ($1,$2,$3)',
    [descripcion, cuenta_contable, estado || 'ACTIVO']
  );
  res.redirect('/tipos-inventario');
});

// FORM EDITAR
router.get('/:id/editar', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM tipos_inventario WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.redirect('/tipos-inventario');
  res.render('tiposInventario/form', { tipo: rows[0] });
});

// ACTUALIZAR
router.put('/:id', async (req, res) => {
  const { descripcion, cuenta_contable, estado } = req.body;
  await pool.query(
    'UPDATE tipos_inventario SET descripcion=$1, cuenta_contable=$2, estado=$3 WHERE id=$4',
    [descripcion, cuenta_contable, estado, req.params.id]
  );
  res.redirect('/tipos-inventario');
});

// ELIMINAR
router.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM tipos_inventario WHERE id=$1', [req.params.id]);
  res.redirect('/tipos-inventario');
});

module.exports = router;
