-- Allow multiple reventa orders per client per day

ALTER TABLE public.reventa_pedidos_dia
  DROP CONSTRAINT IF EXISTS reventa_pedidos_dia_cliente_id_fecha_entrega_key;

CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_cliente_fecha
  ON public.reventa_pedidos_dia(cliente_id, fecha_entrega);

ALTER TABLE public.reventa_pagos_ajustes
  ADD COLUMN IF NOT EXISTS pedido_id UUID REFERENCES public.reventa_pedidos_dia(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_reventa_pagos_ajustes_pedido
  ON public.reventa_pagos_ajustes(pedido_id);
