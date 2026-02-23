BEGIN;

-- -----------------------------------------------------------------
-- Tables: reventa_clientes_salon, reventa_pedidos_salon, reventa_pedido_salon_items,
--         reventa_pagos_salon, reventa_pedido_promociones, reventa_plantilla_promociones
-- Goal: safe optimization (no deletes, no historical data breakage)
-- -----------------------------------------------------------------

-- =========================
-- reventa_clientes_salon
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_clientes_salon') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'reventa_clientes_salon'
        AND column_name = 'nombre'
    ) THEN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'reventa_clientes_salon_nombre_not_blank'
          AND conrelid = 'public.reventa_clientes_salon'::regclass
      ) THEN
        ALTER TABLE public.reventa_clientes_salon
          ADD CONSTRAINT reventa_clientes_salon_nombre_not_blank
          CHECK (length(btrim(nombre)) > 0) NOT VALID;
      END IF;

      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_clientes_salon_nombre ON public.reventa_clientes_salon (nombre)';
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_clientes_salon_created_at ON public.reventa_clientes_salon (created_at DESC)';
  END IF;
END $$;

-- =========================
-- reventa_pedidos_salon
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_pedidos_salon') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'reventa_pedidos_salon'
        AND column_name = 'fecha'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_salon_fecha_created ON public.reventa_pedidos_salon (fecha, created_at DESC)';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'reventa_pedidos_salon'
        AND column_name = 'salon_cliente_id'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_salon_salon_cliente_mes ON public.reventa_pedidos_salon (salon_cliente_id, mes DESC)';
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'reventa_pedidos_salon'
          AND column_name = 'fecha'
      ) THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_salon_salon_cliente_fecha ON public.reventa_pedidos_salon (salon_cliente_id, fecha DESC)';
      END IF;
    ELSIF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'reventa_pedidos_salon'
        AND column_name = 'cliente_id'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_salon_cliente_mes ON public.reventa_pedidos_salon (cliente_id, mes DESC)';
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_salon_created_at ON public.reventa_pedidos_salon (created_at DESC)';
  END IF;
END $$;

-- =========================
-- reventa_pedido_salon_items
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_pedido_salon_items') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_pedido_salon_items_cantidad_nonneg'
        AND conrelid = 'public.reventa_pedido_salon_items'::regclass
    ) THEN
      ALTER TABLE public.reventa_pedido_salon_items
        ADD CONSTRAINT reventa_pedido_salon_items_cantidad_nonneg
        CHECK (cantidad >= 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_pedido_salon_items_precio_nonneg'
        AND conrelid = 'public.reventa_pedido_salon_items'::regclass
    ) THEN
      ALTER TABLE public.reventa_pedido_salon_items
        ADD CONSTRAINT reventa_pedido_salon_items_precio_nonneg
        CHECK (precio >= 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_pedido_salon_items_variedad_not_blank'
        AND conrelid = 'public.reventa_pedido_salon_items'::regclass
    ) THEN
      ALTER TABLE public.reventa_pedido_salon_items
        ADD CONSTRAINT reventa_pedido_salon_items_variedad_not_blank
        CHECK (length(btrim(variedad)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedido_salon_items_pedido_variedad ON public.reventa_pedido_salon_items (pedido_id, variedad)';

    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'reventa_pedido_salon_items'
        AND column_name = 'unidad'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedido_salon_items_unidad ON public.reventa_pedido_salon_items (unidad)';
    END IF;
  END IF;
END $$;

-- =========================
-- reventa_pagos_salon
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_pagos_salon') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_pagos_salon_monto_nonneg'
        AND conrelid = 'public.reventa_pagos_salon'::regclass
    ) THEN
      ALTER TABLE public.reventa_pagos_salon
        ADD CONSTRAINT reventa_pagos_salon_monto_nonneg
        CHECK (monto_pagado >= 0) NOT VALID;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'reventa_pagos_salon'
        AND column_name = 'salon_cliente_id'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pagos_salon_salon_cliente_mes ON public.reventa_pagos_salon (salon_cliente_id, mes DESC)';
    ELSIF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'reventa_pagos_salon'
        AND column_name = 'cliente_id'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pagos_salon_cliente_mes ON public.reventa_pagos_salon (cliente_id, mes DESC)';
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pagos_salon_created_at ON public.reventa_pagos_salon (created_at DESC)';
  END IF;
END $$;

-- =========================
-- reventa_pedido_promociones
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_pedido_promociones') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_pedido_promociones_cantidad_nonneg'
        AND conrelid = 'public.reventa_pedido_promociones'::regclass
    ) THEN
      ALTER TABLE public.reventa_pedido_promociones
        ADD CONSTRAINT reventa_pedido_promociones_cantidad_nonneg
        CHECK (cantidad >= 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedido_promociones_updated_at ON public.reventa_pedido_promociones (updated_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_pedido_promociones_created_at ON public.reventa_pedido_promociones (created_at DESC)';
  END IF;
END $$;

-- =========================
-- reventa_plantilla_promociones
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_plantilla_promociones') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_plantilla_promociones_cantidad_nonneg'
        AND conrelid = 'public.reventa_plantilla_promociones'::regclass
    ) THEN
      ALTER TABLE public.reventa_plantilla_promociones
        ADD CONSTRAINT reventa_plantilla_promociones_cantidad_nonneg
        CHECK (cantidad >= 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_plantilla_promociones_updated_at ON public.reventa_plantilla_promociones (updated_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_plantilla_promociones_created_at ON public.reventa_plantilla_promociones (created_at DESC)';
  END IF;
END $$;

COMMIT;
