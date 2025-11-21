-- Migration: add entregado flag to reventa_pedidos_dia
-- Date: 2025-02-23

ALTER TABLE public.reventa_pedidos_dia
ADD COLUMN IF NOT EXISTS entregado BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_entregado ON public.reventa_pedidos_dia(entregado);
