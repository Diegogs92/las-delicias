-- Limpia entregas y ajustes de Reventa para reiniciar rendiciones
-- Date: 2025-03-14

TRUNCATE TABLE
  public.reventa_pagos_ajustes,
  public.reventa_pedido_items,
  public.reventa_pedidos_dia,
  public.reventa_egresos
RESTART IDENTITY CASCADE;

-- Opcional: forzar reload de esquema por si alguna vista cachea metadatos
NOTIFY pgrst, 'reload schema';
