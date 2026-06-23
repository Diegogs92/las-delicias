-- Agregar columna codigo_barras a fanzolato_productos
ALTER TABLE fanzolato_productos
  ADD COLUMN IF NOT EXISTS codigo_barras TEXT;

-- Indice unico para evitar duplicados (solo sobre valores no nulos)
CREATE UNIQUE INDEX IF NOT EXISTS idx_fanzolato_productos_codigo_barras
  ON fanzolato_productos (codigo_barras)
  WHERE codigo_barras IS NOT NULL;
