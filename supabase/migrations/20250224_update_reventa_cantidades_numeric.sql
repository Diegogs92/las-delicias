-- Migration: allow decimal quantities (hasta 2 decimales) en reventa
-- Date: 2025-02-24

-- Plantillas: cantidad a numeric con check >= 0 y < 100
ALTER TABLE public.reventa_plantilla_items
  ALTER COLUMN cantidad TYPE numeric(6,2) USING cantidad::numeric;

ALTER TABLE public.reventa_plantilla_items
  DROP CONSTRAINT IF EXISTS reventa_plantilla_items_cantidad_check;

ALTER TABLE public.reventa_plantilla_items
  ADD CONSTRAINT reventa_plantilla_items_cantidad_check CHECK (cantidad >= 0 AND cantidad < 100);

-- Pedidos diarios: cantidad a numeric con check >= 0 y < 100
ALTER TABLE public.reventa_pedido_items
  ALTER COLUMN cantidad TYPE numeric(6,2) USING cantidad::numeric;

ALTER TABLE public.reventa_pedido_items
  DROP CONSTRAINT IF EXISTS reventa_pedido_items_cantidad_check;

ALTER TABLE public.reventa_pedido_items
  ADD CONSTRAINT reventa_pedido_items_cantidad_check CHECK (cantidad >= 0 AND cantidad < 100);
