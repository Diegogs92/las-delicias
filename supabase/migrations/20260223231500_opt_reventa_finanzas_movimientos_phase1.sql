BEGIN;

-- -----------------------------------------------------------------
-- Tablas: reventa_pagos_ajustes + reventa_egresos + reventa_pedido_movimientos
-- Objetivo: optimización segura (sin borrado y sin romper históricos)
-- -----------------------------------------------------------------

-- =========================
-- reventa_pagos_ajustes
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pagos_ajustes_monto_reasonable'
      AND conrelid = 'public.reventa_pagos_ajustes'::regclass
  ) THEN
    ALTER TABLE public.reventa_pagos_ajustes
      ADD CONSTRAINT reventa_pagos_ajustes_monto_reasonable
      CHECK (abs(monto) < 1000000000) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pagos_ajustes_alertar_ge_pedido_fecha'
      AND conrelid = 'public.reventa_pagos_ajustes'::regclass
  ) THEN
    ALTER TABLE public.reventa_pagos_ajustes
      ADD CONSTRAINT reventa_pagos_ajustes_alertar_ge_pedido_fecha
      CHECK (alertar_en_fecha >= pedido_fecha) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_pagos_ajustes_cliente_alertar
  ON public.reventa_pagos_ajustes (cliente_id, alertar_en_fecha);

CREATE INDEX IF NOT EXISTS idx_reventa_pagos_ajustes_pedido_fecha
  ON public.reventa_pagos_ajustes (pedido_fecha);

CREATE INDEX IF NOT EXISTS idx_reventa_pagos_ajustes_created_at
  ON public.reventa_pagos_ajustes (created_at DESC);

-- =========================
-- reventa_egresos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_egresos_monto_reasonable'
      AND conrelid = 'public.reventa_egresos'::regclass
  ) THEN
    ALTER TABLE public.reventa_egresos
      ADD CONSTRAINT reventa_egresos_monto_reasonable
      CHECK (monto < 1000000000) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_egresos_monto_entregado_reasonable'
      AND conrelid = 'public.reventa_egresos'::regclass
  ) THEN
    ALTER TABLE public.reventa_egresos
      ADD CONSTRAINT reventa_egresos_monto_entregado_reasonable
      CHECK (monto_entregado IS NULL OR monto_entregado < 1000000000) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_egresos_fecha_concepto
  ON public.reventa_egresos (fecha, concepto);

CREATE INDEX IF NOT EXISTS idx_reventa_egresos_concepto_fecha
  ON public.reventa_egresos (concepto, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_egresos_cadete_fecha
  ON public.reventa_egresos (cadete_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_egresos_realizado_fecha
  ON public.reventa_egresos (egreso_realizado, fecha DESC);

-- =========================
-- reventa_pedido_movimientos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pedido_movimientos_precio_unitario_nonneg'
      AND conrelid = 'public.reventa_pedido_movimientos'::regclass
  ) THEN
    ALTER TABLE public.reventa_pedido_movimientos
      ADD CONSTRAINT reventa_pedido_movimientos_precio_unitario_nonneg
      CHECK (precio_unitario >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pedido_movimientos_subtotal_nonneg'
      AND conrelid = 'public.reventa_pedido_movimientos'::regclass
  ) THEN
    ALTER TABLE public.reventa_pedido_movimientos
      ADD CONSTRAINT reventa_pedido_movimientos_subtotal_nonneg
      CHECK (subtotal >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pedido_movimientos_subtotal_reasonable'
      AND conrelid = 'public.reventa_pedido_movimientos'::regclass
  ) THEN
    ALTER TABLE public.reventa_pedido_movimientos
      ADD CONSTRAINT reventa_pedido_movimientos_subtotal_reasonable
      CHECK (subtotal < 1000000000) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_movimientos_fecha_tipo
  ON public.reventa_pedido_movimientos (fecha_entrega, tipo);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_movimientos_producto_fecha
  ON public.reventa_pedido_movimientos (producto_id, fecha_entrega DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_movimientos_created_at
  ON public.reventa_pedido_movimientos (created_at DESC);

COMMIT;
