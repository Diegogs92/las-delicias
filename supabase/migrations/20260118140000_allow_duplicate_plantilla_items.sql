-- Migration: Allow duplicate products per plantilla
ALTER TABLE public.reventa_plantilla_items
  DROP CONSTRAINT IF EXISTS reventa_plantilla_items_plantilla_id_producto_id_key;
