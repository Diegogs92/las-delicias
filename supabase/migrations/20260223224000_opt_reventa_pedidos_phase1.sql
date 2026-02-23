BEGIN;

-- -----------------------------------------------------------------
-- Tablas: reventa_pedidos_dia + reventa_pedido_items
-- Objetivo: optimización segura (sin borrado y sin romper históricos)
-- -----------------------------------------------------------------

-- Constraints defensivas para pedidos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pedidos_dia_monto_pagado_nonneg'
  ) THEN
    ALTER TABLE public.reventa_pedidos_dia
      ADD CONSTRAINT reventa_pedidos_dia_monto_pagado_nonneg
      CHECK (monto_pagado IS NULL OR monto_pagado >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pedidos_dia_fecha_entrega_not_future_20y'
  ) THEN
    ALTER TABLE public.reventa_pedidos_dia
      ADD CONSTRAINT reventa_pedidos_dia_fecha_entrega_not_future_20y
      CHECK (fecha_entrega <= (CURRENT_DATE + INTERVAL '20 years')::date) NOT VALID;
  END IF;
END $$;

-- Índices de consulta para listado diario / pendientes / cliente
CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_fecha_entrega
  ON public.reventa_pedidos_dia (fecha_entrega);

CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_fecha_entrega_entregado
  ON public.reventa_pedidos_dia (fecha_entrega, entregado);

CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_cliente_created
  ON public.reventa_pedidos_dia (cliente_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_cadete_fecha
  ON public.reventa_pedidos_dia (cadete_id, fecha_entrega);

-- Items: asegurar constraint de cantidad y acelerar joins por producto
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pedido_items_cantidad_nonneg'
  ) THEN
    ALTER TABLE public.reventa_pedido_items
      ADD CONSTRAINT reventa_pedido_items_cantidad_nonneg
      CHECK (cantidad >= 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_items_producto
  ON public.reventa_pedido_items (producto_id);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_items_pedido_producto
  ON public.reventa_pedido_items (pedido_id, producto_id);

COMMIT;
