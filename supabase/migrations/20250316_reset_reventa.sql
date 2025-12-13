-- Resetea reventa: saldos, entregas y egresos
-- Date: 2025-03-16

TRUNCATE TABLE
  public.reventa_pagos_ajustes,
  public.reventa_pedido_items,
  public.reventa_pedidos_dia,
  public.reventa_egresos
RESTART IDENTITY CASCADE;

-- Opcional: refrescar cache de PostgREST
NOTIFY pgrst, 'reload schema';
