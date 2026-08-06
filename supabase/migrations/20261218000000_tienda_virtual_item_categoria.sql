-- Categoria del producto en cada item del pedido.
--
-- El ticket imprimia "Ternera y queso" y "Salame y queso" sin decir que eran
-- pebetes. El nombre del producto en el catalogo es solo el sabor: lo que dice
-- QUE es sale de la categoria, que se mostraba como encabezado de grupo en la
-- tienda y se perdia al guardar el pedido. Quien arma el pedido leia dos
-- sabores sin saber sobre que pan iban.
--
-- Va como SNAPSHOT y no como JOIN al catalogo, igual que nombre y precio: si
-- mañana mueven el producto de categoria, el pedido viejo tiene que seguir
-- diciendo lo que se vendio ese dia. Ademas las promos no tienen producto_id,
-- asi que para ellas no habria join posible.
--
-- NULLABLE: los items anteriores a esta migracion no la tienen y no se les
-- puede inventar una.

BEGIN;

ALTER TABLE public.tienda_virtual_pedido_items
  ADD COLUMN IF NOT EXISTS categoria TEXT;

COMMENT ON COLUMN public.tienda_virtual_pedido_items.categoria IS
  'Categoria del producto al momento de la venta (snapshot). NULL = item anterior a la columna.';

COMMIT;
