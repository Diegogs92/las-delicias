-- Migration: guardar monto pagado y saldo previo en reventa_pedidos_dia
-- Date: 2025-12-27

ALTER TABLE public.reventa_pedidos_dia
  ADD COLUMN IF NOT EXISTS monto_pagado NUMERIC(12, 2);

ALTER TABLE public.reventa_pedidos_dia
  ADD COLUMN IF NOT EXISTS saldo_previo NUMERIC(12, 2);
