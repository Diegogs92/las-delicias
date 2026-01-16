-- Allow quantities up to 999 for reventa templates and daily items.

ALTER TABLE public.reventa_plantilla_items
  DROP CONSTRAINT IF EXISTS reventa_plantilla_items_cantidad_check;

ALTER TABLE public.reventa_plantilla_items
  ADD CONSTRAINT reventa_plantilla_items_cantidad_check CHECK (cantidad >= 0 AND cantidad < 1000);

ALTER TABLE public.reventa_pedido_items
  DROP CONSTRAINT IF EXISTS reventa_pedido_items_cantidad_check;

ALTER TABLE public.reventa_pedido_items
  ADD CONSTRAINT reventa_pedido_items_cantidad_check CHECK (cantidad >= 0 AND cantidad < 1000);
