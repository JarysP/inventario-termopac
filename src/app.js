require('dotenv').config();
const express = require('express');
const path = require('path');
const methodOverride = require('method-override');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/', (req, res) => res.render('index'));

app.use('/tipos-inventario', require('./routes/tiposInventario.routes'));
app.use('/almacenes', require('./routes/almacenes.routes'));
app.use('/articulos', require('./routes/articulos.routes'));
app.use('/transacciones', require('./routes/transacciones.routes'));
app.use('/contabilizacion', require('./routes/contabilizacion.routes'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor corriendo en http://localhost:${PORT}`));
