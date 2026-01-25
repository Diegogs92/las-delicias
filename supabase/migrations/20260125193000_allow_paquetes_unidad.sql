-- Migration: Allow 'paq' as unidad for reventa items
ALTER TABLE public.reventa_plantilla_items
  DROP CONSTRAINT IF EXISTS reventa_plantilla_items_unidad_check;

ALTER TABLE public.reventa_plantilla_items
  ADD CONSTRAINT reventa_plantilla_items_unidad_check
  CHECK (unidad IN ('gr', 'kg', 'un', 'paq'));

ALTER TABLE public.reventa_pedido_items
  DROP CONSTRAINT IF EXISTS reventa_pedido_items_unidad_check;

ALTER TABLE public.reventa_pedido_items
  ADD CONSTRAINT reventa_pedido_items_unidad_check
  CHECK (unidad IN ('gr', 'kg', 'un', 'paq'));
