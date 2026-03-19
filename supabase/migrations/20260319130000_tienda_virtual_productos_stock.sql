-- Agregar columnas de stock por sucursal a tienda_virtual_productos
ALTER TABLE public.tienda_virtual_productos
  ADD COLUMN IF NOT EXISTS stock_don_bosco INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS stock_fanzolato INTEGER DEFAULT NULL;

-- NULL = sin control de stock (se muestra como disponible en tienda)
-- 0   = sin stock
-- >0  = cantidad disponible
