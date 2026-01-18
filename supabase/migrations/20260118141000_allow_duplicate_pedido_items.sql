-- Migration: Allow duplicate products per pedido
ALTER TABLE public.reventa_pedido_items
  DROP CONSTRAINT IF EXISTS reventa_pedido_items_pedido_id_producto_id_key;
