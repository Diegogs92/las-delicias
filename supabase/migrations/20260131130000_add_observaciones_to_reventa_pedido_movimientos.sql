ALTER TABLE public.reventa_pedido_movimientos
  ADD COLUMN IF NOT EXISTS observaciones text;
