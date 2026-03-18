-- Eliminar columna legacy 'envase' de stock_parametros_catalogo
-- La información ahora está en unidad_base y unidad_transporte
ALTER TABLE stock_parametros_catalogo DROP COLUMN IF EXISTS envase;
