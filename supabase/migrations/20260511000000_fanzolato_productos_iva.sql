-- Alícuota de IVA configurable por producto.
-- Valores válidos según tabla ARCA: 0, 10.5, 21, 27.
-- La mayoría de productos de panadería aplica 10.5% (alícuota reducida).
ALTER TABLE public.fanzolato_productos
  ADD COLUMN IF NOT EXISTS iva NUMERIC(5,2) NOT NULL DEFAULT 10.5
    CHECK (iva IN (0, 10.5, 21, 27));
