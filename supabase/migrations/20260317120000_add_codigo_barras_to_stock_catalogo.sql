-- Agregar columna codigo_barras a stock_parametros_catalogo
ALTER TABLE stock_parametros_catalogo
  ADD COLUMN IF NOT EXISTS codigo_barras TEXT;

-- Indice unico para evitar duplicados (solo sobre valores no nulos)
CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_catalogo_codigo_barras
  ON stock_parametros_catalogo (codigo_barras)
  WHERE codigo_barras IS NOT NULL;
