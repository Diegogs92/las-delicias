-- Descripcion larga del producto, para el modal de detalle de la tienda virtual.
-- Es distinta de unidad_de_venta: esa es la presentacion (Unidad, Medio kilo),
-- esta cuenta que es el producto.
ALTER TABLE public.tienda_virtual_productos
  ADD COLUMN IF NOT EXISTS descripcion text;
