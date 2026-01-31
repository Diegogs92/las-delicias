-- Migration: permitir pedido_id nulo en reventa_pedido_movimientos
-- Date: 2026-01-31

ALTER TABLE public.reventa_pedido_movimientos
  ALTER COLUMN pedido_id DROP NOT NULL;
