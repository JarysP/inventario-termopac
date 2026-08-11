# Integración Facturación Termopac ↔ Inventario (Trigger)

Proyecto ISO-805 — 2do Parcial. Cubre los requerimientos de las diapositivas 1 a 6:
Gestión de Artículos, Almacenes, Tipos de Inventario, Transacciones, y rebaja
automática de existencias al facturar, mediante **Trigger de base de datos**.

## Arquitectura

```
┌───────────────────────┐        ┌────────────────────────┐
│  App Facturación      │        │  App Inventario         │
│  (Termopac)           │        │                          │
│  - Crear factura       │──────▶│  Trigger AFTER INSERT   │
│  - Insertar detalle    │ INSERT│  ON detalle_factura      │
│    de factura          │        │  ↓                       │
└───────────────────────┘        │  1. UPDATE articulos     │
                                  │     (rebaja existencia)  │
                                  │  2. INSERT transacciones │
                                  │     (tipo SALIDA,        │
                                  │      origen TRIGGER)     │
                                  └────────────────────────┘
                 PostgreSQL (mismo motor de BD)
```

**Justificación de la arquitectura:**

- **Integración a nivel de base de datos (Trigger) en lugar de llamada por API/código**:
  garantiza que *ninguna* factura pueda insertarse sin que la existencia se
  actualice — la regla vive en el motor, no depende de que cada desarrollador
  recuerde llamarla en cada punto del código que factura.
- **Transaccionalidad (ACID)**: el `UPDATE` a `articulos` y el `INSERT` a
  `transacciones` ocurren en la misma transacción que el `INSERT` a
  `detalle_factura`. Si algo falla, todo se revierte (no quedan facturas sin
  reflejar en inventario, ni inventarios rebajados sin factura).
- **Validación de negocio en el trigger**: se verifica existencia suficiente
  antes de rebajar, evitando existencias negativas.
- **PostgreSQL (Open Source)**: motor gratuito, con soporte maduro de
  triggers/PL-pgSQL, `GENERATED COLUMNS`, y transacciones — ideal para este
  tipo de integración sin licenciamiento.
- **Node.js + Express (Open Source)**: capa de presentación/API desacoplada
  de la lógica de integridad; si mañana se cambia el frontend o se agrega
  una API para Termopac real, la regla de negocio (el trigger) no cambia.

## Modelo de datos

- `tipos_inventario` (id, descripcion, cuenta_contable, estado)
- `almacenes` (id, descripcion, estado)
- `articulos` (id, descripcion, existencia, tipo_inventario_id, costo_unitario, estado)
- `transacciones` (id, tipo_transaccion, articulo_id, fecha, cantidad, monto, origen, **id_asiento**)
- `facturas` (id, numero_factura, fecha, cliente, estado) — simula Termopac
- `detalle_factura` (id, factura_id, articulo_id, cantidad, precio_unitario, monto)
  → **el INSERT aquí dispara el trigger**

Ver `db/schema.sql` para el DDL completo y el código del trigger
(`fn_rebajar_existencia` / `trg_detalle_factura_rebaja`).

Si ya tienes la base de datos creada con una versión anterior del schema,
aplica la migración en vez de recrear todo:
```bash
psql -d inventario_termopac -f db/migration_contabilizacion.sql
```

## Interfaz con el Sistema de Contabilidad (slide 7)

Toda transacción de inventario nace con `id_asiento = NULL` ("pendiente").
En **Contabilizar** (`/contabilizacion`) se listan todas las transacciones
pendientes con su monto total. Al presionar **Contabilizar**:

1. Se calcula el monto total de las transacciones pendientes.
2. Se arma la descripción por defecto tomando el **período de la fecha más
   reciente** entre esas transacciones: `Asiento de Inventarios correspondiente
   al periodo AAAA-MM`.
3. Se envía **una sola petición** `POST /api/entradas` al WS de Contabilidad
   (`https://sistema-contabilidad.onrender.com`) con `auxiliarId`,
   `cuentaDebitoId`, `cuentaCreditoId`, `descripcion` y `monto` — el propio
   WS genera las dos líneas contables (débito y crédito).
4. Si la respuesta es exitosa, se actualiza `id_asiento` en todas las
   transacciones incluidas con el id devuelto por el WS, marcándolas como
   contabilizadas. Si falla, ninguna transacción cambia (se puede reintentar).

Las cuentas contables y el auxiliar se seleccionan en la pantalla, cargados
en vivo desde `GET /api/cuentas` y `GET /api/auxiliares`. El módulo de
Inventario no tiene un `auxiliarId` fijo documentado por Contabilidad
(solo Facturación=1, Nóminas=2, CxC=3, CxP=4), así que se usa por defecto
**Otros Auxiliares = 5** (configurable con `CONTABILIDAD_AUXILIAR_ID` en `.env`).

Código relevante:
- `src/services/contabilidadService.js` — cliente HTTP del WS (con timeout
  ampliado por el cold start del servidor gratuito, ~50s).
- `src/routes/contabilizacion.routes.js` — pantalla y lógica de envío.
- `src/views/contabilizacion/index.ejs` — vista.

## Instalación y ejecución

### 1. Requisitos
- Node.js 18+
- PostgreSQL 14+

### 2. Base de datos
```bash
createdb inventario_termopac
psql -d inventario_termopac -f db/schema.sql
```

### 3. Backend
```bash
cp .env.example .env
# edita .env con tus credenciales de PostgreSQL
npm install
npm start
```

Abre `http://localhost:3000`.

## Cómo probar el trigger

1. Ve a **Artículos** y anota la existencia de, por ejemplo, "Resina Termoplástica 25kg" (500).
2. Ve a **Facturación → Nueva Factura**, selecciona ese artículo, cantidad 50.
3. Genera la factura.
4. En la pantalla de detalle verás la "Existencia Actual" ya rebajada (450) y la
   transacción generada automáticamente con origen **Trigger (Factura)**.
5. Confírmalo también en **Transacciones**, filtrando por ese artículo.

## Alcance

- ✅ CRUD Tipos de Inventario
- ✅ CRUD Almacenes
- ✅ CRUD Artículos
- ✅ Transacciones (consulta por criterios + registro manual de Entrada/Ajuste)
- ✅ App simple de Facturación que genera facturas y dispara el trigger
- ✅ Trigger de integración Facturación → Inventario
- ✅ Interfaz con el Sistema de Contabilidad vía Web Service (pantalla Contabilizar)
- ⏳ Pendiente: despliegue en la nube.
