-- =========================================================
-- Proyecto: Integración Inventario <-> Facturación Termopac
-- Motor: PostgreSQL
-- =========================================================

DROP TABLE IF EXISTS detalle_factura CASCADE;
DROP TABLE IF EXISTS facturas CASCADE;
DROP TABLE IF EXISTS transacciones CASCADE;
DROP TABLE IF EXISTS articulos CASCADE;
DROP TABLE IF EXISTS almacenes CASCADE;
DROP TABLE IF EXISTS tipos_inventario CASCADE;

-- =========================================================
-- Módulo INVENTARIO
-- =========================================================

CREATE TABLE tipos_inventario (
    id                SERIAL PRIMARY KEY,
    descripcion       VARCHAR(100) NOT NULL,
    cuenta_contable   VARCHAR(20)  NOT NULL,
    estado            VARCHAR(10)  NOT NULL DEFAULT 'ACTIVO'
                       CHECK (estado IN ('ACTIVO','INACTIVO'))
);

CREATE TABLE almacenes (
    id            SERIAL PRIMARY KEY,
    descripcion   VARCHAR(100) NOT NULL,
    estado        VARCHAR(10)  NOT NULL DEFAULT 'ACTIVO'
                   CHECK (estado IN ('ACTIVO','INACTIVO'))
);

CREATE TABLE articulos (
    id                   SERIAL PRIMARY KEY,
    descripcion          VARCHAR(150) NOT NULL,
    existencia           NUMERIC(12,2) NOT NULL DEFAULT 0,
    tipo_inventario_id   INTEGER NOT NULL REFERENCES tipos_inventario(id),
    costo_unitario       NUMERIC(12,2) NOT NULL DEFAULT 0,
    estado               VARCHAR(10) NOT NULL DEFAULT 'ACTIVO'
                          CHECK (estado IN ('ACTIVO','INACTIVO'))
);

CREATE TABLE transacciones (
    id                SERIAL PRIMARY KEY,
    tipo_transaccion  VARCHAR(20) NOT NULL
                       CHECK (tipo_transaccion IN ('ENTRADA','SALIDA','TRASLADO','AJUSTE')),
    articulo_id       INTEGER NOT NULL REFERENCES articulos(id),
    fecha             TIMESTAMP NOT NULL DEFAULT NOW(),
    cantidad          NUMERIC(12,2) NOT NULL,
    monto             NUMERIC(12,2) NOT NULL,
    origen            VARCHAR(30) NOT NULL DEFAULT 'MANUAL'
                       CHECK (origen IN ('MANUAL','TRIGGER_FACTURACION')),
    -- NULL mientras la transacción no ha sido enviada al WS de Contabilidad.
    -- Se completa con el id devuelto por el WS al presionar "Contabilizar".
    id_asiento        INTEGER
);

CREATE INDEX idx_transacciones_pendientes ON transacciones (id_asiento) WHERE id_asiento IS NULL;

-- =========================================================
-- Módulo FACTURACIÓN (simplificado, representa a Termopac)
-- En un entorno real este sería otro sistema/BD; aquí se
-- modela en el mismo motor para poder disparar el trigger.
-- =========================================================

CREATE TABLE facturas (
    id               SERIAL PRIMARY KEY,
    numero_factura   VARCHAR(30) NOT NULL UNIQUE,
    fecha            TIMESTAMP NOT NULL DEFAULT NOW(),
    cliente          VARCHAR(150),
    estado           VARCHAR(15) NOT NULL DEFAULT 'EMITIDA'
                      CHECK (estado IN ('EMITIDA','ANULADA'))
);

CREATE TABLE detalle_factura (
    id                SERIAL PRIMARY KEY,
    factura_id        INTEGER NOT NULL REFERENCES facturas(id) ON DELETE CASCADE,
    articulo_id       INTEGER NOT NULL REFERENCES articulos(id),
    cantidad          NUMERIC(12,2) NOT NULL CHECK (cantidad > 0),
    precio_unitario   NUMERIC(12,2) NOT NULL,
    monto             NUMERIC(12,2) GENERATED ALWAYS AS (cantidad * precio_unitario) STORED
);

-- =========================================================
-- TRIGGER: al facturar (insertar detalle_factura) se rebaja
-- la existencia del artículo y se registra la transacción
-- de salida en Inventario. Este es el corazón de la
-- integración Facturación -> Inventario.
-- =========================================================

CREATE OR REPLACE FUNCTION fn_rebajar_existencia()
RETURNS TRIGGER AS $$
DECLARE
    v_existencia NUMERIC(12,2);
BEGIN
    SELECT existencia INTO v_existencia
      FROM articulos
     WHERE id = NEW.articulo_id
     FOR UPDATE;

    IF v_existencia IS NULL THEN
        RAISE EXCEPTION 'El artículo % no existe', NEW.articulo_id;
    END IF;

    IF v_existencia < NEW.cantidad THEN
        RAISE EXCEPTION 'Existencia insuficiente para el artículo % (disponible: %, solicitado: %)',
            NEW.articulo_id, v_existencia, NEW.cantidad;
    END IF;

    UPDATE articulos
       SET existencia = existencia - NEW.cantidad
     WHERE id = NEW.articulo_id;

    INSERT INTO transacciones (tipo_transaccion, articulo_id, fecha, cantidad, monto, origen)
    VALUES ('SALIDA', NEW.articulo_id, NOW(), NEW.cantidad, NEW.monto, 'TRIGGER_FACTURACION');

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_detalle_factura_rebaja ON detalle_factura;

CREATE TRIGGER trg_detalle_factura_rebaja
AFTER INSERT ON detalle_factura
FOR EACH ROW
EXECUTE FUNCTION fn_rebajar_existencia();

-- =========================================================
-- Datos semilla mínimos para poder probar de inmediato
-- =========================================================

INSERT INTO tipos_inventario (descripcion, cuenta_contable) VALUES
 ('Materia Prima', '1201-01'),
 ('Producto Terminado', '1201-02');

INSERT INTO almacenes (descripcion) VALUES
 ('Almacén Principal'),
 ('Almacén Pedro Brand');

INSERT INTO articulos (descripcion, existencia, tipo_inventario_id, costo_unitario) VALUES
 ('Resina Termoplástica 25kg', 500, 1, 850.00),
 ('Envase Termopac 1L', 1200, 2, 12.50),
 ('Tapa Rosca Estándar', 3000, 2, 2.10);
