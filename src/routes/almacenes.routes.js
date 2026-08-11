const express = require('express');
const router = express.Router();
const pool = require('../db');

router.get('/', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM almacenes ORDER BY id');
  res.render('almacenes/list', { almacenes: rows });
});

router.get('/nuevo', (req, res) => {
  res.render('almacenes/form', { almacen: null });
});

router.post('/', async (req, res) => {
  const { descripcion, estado } = req.body;
  await pool.query(
    'INSERT INTO almacenes (descripcion, estado) VALUES ($1,$2)',
    [descripcion, estado || 'ACTIVO']
  );
  res.redirect('/almacenes');
});

router.get('/:id/editar', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM almacenes WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.redirect('/almacenes');
  res.render('almacenes/form', { almacen: rows[0] });
});

router.put('/:id', async (req, res) => {
  const { descripcion, estado } = req.body;
  await pool.query(
    'UPDATE almacenes SET descripcion=$1, estado=$2 WHERE id=$3',
    [descripcion, estado, req.params.id]
  );
  res.redirect('/almacenes');
});

router.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM almacenes WHERE id=$1', [req.params.id]);
  res.redirect('/almacenes');
});

module.exports = router;
