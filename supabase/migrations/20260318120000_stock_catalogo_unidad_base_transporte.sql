-- Agregar columnas de unidad base y unidad de transporte a stock_parametros_catalogo
-- Modelo de dos niveles:
--   unidad_base: la unidad mínima individual (ej: "botella", "bolsa", "tacho")
--   unidad_transporte: la unidad de empaque/traslado (ej: "pack", "caja", "fardo")
--   unidades_por_transporte: cuántas unidades base hay en una unidad de transporte (ej: 4)
--   peso_tamano / unidad_medida: volumen o peso por unidad base (ej: 5 l, 1 kg)

ALTER TABLE stock_parametros_catalogo
  ADD COLUMN IF NOT EXISTS unidad_base              text,
  ADD COLUMN IF NOT EXISTS unidad_transporte        text,
  ADD COLUMN IF NOT EXISTS unidades_por_transporte  integer;

-- Migrar datos existentes
-- El campo 'envase' pasa a ser 'unidad_base' (la unidad individual)
-- El campo 'cantidad' pasa a ser 'unidades_por_transporte'
-- Si había 'cantidad' > 1, el 'envase' era realmente una unidad de transporte:
--   en ese caso, unidad_base queda vacía y debe completarse manualmente
UPDATE stock_parametros_catalogo
SET
  unidad_base             = CASE WHEN cantidad IS NULL OR cantidad <= 1 THEN envase ELSE NULL END,
  unidad_transporte       = CASE WHEN cantidad > 1 THEN envase ELSE NULL END,
  unidades_por_transporte = CASE WHEN cantidad > 1 THEN cantidad::integer ELSE NULL END
WHERE unidad_base IS NULL;
