-- Add sequential number for reventa orders

CREATE SEQUENCE IF NOT EXISTS public.reventa_pedido_reventa_seq;

ALTER TABLE public.reventa_pedidos_dia
  ADD COLUMN IF NOT EXISTS pedido_reventa BIGINT;

UPDATE public.reventa_pedidos_dia
SET pedido_reventa = nextval('public.reventa_pedido_reventa_seq')
WHERE pedido_reventa IS NULL;

ALTER TABLE public.reventa_pedidos_dia
  ALTER COLUMN pedido_reventa SET DEFAULT nextval('public.reventa_pedido_reventa_seq'),
  ALTER COLUMN pedido_reventa SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_pedido_reventa
  ON public.reventa_pedidos_dia(pedido_reventa);
