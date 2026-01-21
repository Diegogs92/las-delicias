ALTER TABLE public.reventa_pedidos_salon
  ADD COLUMN IF NOT EXISTS observaciones text;

ALTER TABLE public.reventa_pedido_salon_items
  ADD COLUMN IF NOT EXISTS unidad text;

UPDATE public.reventa_pedido_salon_items
SET unidad = 'un'
WHERE unidad IS NULL;

ALTER TABLE public.reventa_pedido_salon_items
  ALTER COLUMN unidad SET NOT NULL;
