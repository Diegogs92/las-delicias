-- Imagen opcional para las promos de la tienda virtual.
-- Se usa el mismo bucket que las fotos de productos (tienda-virtual-fotos),
-- por eso se guarda la URL publica y no el path.
ALTER TABLE tienda_virtual_promos
  ADD COLUMN IF NOT EXISTS foto_url text;
