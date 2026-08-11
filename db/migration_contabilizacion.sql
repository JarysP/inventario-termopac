-- =========================================================
-- Migración: soporte de contabilización (interfaz con WS
-- de Contabilidad). Ejecutar sobre una BD ya existente que
-- fue creada con una versión previa de schema.sql.
--
-- Uso:
--   psql -d inventario_termopac -f db/migration_contabilizacion.sql
-- =========================================================

ALTER TABLE transacciones
    ADD COLUMN IF NOT EXISTS id_asiento INTEGER;

CREATE INDEX IF NOT EXISTS idx_transacciones_pendientes
    ON transacciones (id_asiento) WHERE id_asiento IS NULL;
