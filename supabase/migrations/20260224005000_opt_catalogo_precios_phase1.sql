BEGIN;

-- -----------------------------------------------------------------
-- Tables: reventa_productos, variedad_precios, variedad_precios_historial,
--         reventa_productos_historial, promociones, sandwiches,
--         reventa_productos_empleados, reventa_productos_empleados_historial
-- Goal: safe optimization (no deletes, no historical data breakage)
-- -----------------------------------------------------------------

-- =========================
-- reventa_productos
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_productos') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_productos_nombre_not_blank'
        AND conrelid = 'public.reventa_productos'::regclass
    ) THEN
      ALTER TABLE public.reventa_productos
        ADD CONSTRAINT reventa_productos_nombre_not_blank
        CHECK (length(btrim(nombre)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_productos_updated_at ON public.reventa_productos (updated_at DESC)';
  END IF;
END $$;

-- =========================
-- variedad_precios
-- =========================
DO $$
BEGIN
  IF to_regclass('public.variedad_precios') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'variedad_precios_variedad_not_blank'
        AND conrelid = 'public.variedad_precios'::regclass
    ) THEN
      ALTER TABLE public.variedad_precios
        ADD CONSTRAINT variedad_precios_variedad_not_blank
        CHECK (length(btrim(variedad)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_variedad_precios_updated_at ON public.variedad_precios (updated_at DESC)';
  END IF;
END $$;

-- =========================
-- variedad_precios_historial
-- =========================
DO $$
BEGIN
  IF to_regclass('public.variedad_precios_historial') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'variedad_precios_historial_variedad_not_blank'
        AND conrelid = 'public.variedad_precios_historial'::regclass
    ) THEN
      ALTER TABLE public.variedad_precios_historial
        ADD CONSTRAINT variedad_precios_historial_variedad_not_blank
        CHECK (length(btrim(variedad)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_variedad_precios_historial_variedad_cambiado ON public.variedad_precios_historial (variedad, cambiado_en DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_variedad_precios_historial_cambiado ON public.variedad_precios_historial (cambiado_en DESC)';
  END IF;
END $$;

-- =========================
-- reventa_productos_historial
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_productos_historial') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_productos_historial_producto_cambiado ON public.reventa_productos_historial (producto_id, cambiado_en DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_productos_historial_cambiado ON public.reventa_productos_historial (cambiado_en DESC)';
  END IF;
END $$;

-- =========================
-- promociones
-- =========================
DO $$
BEGIN
  IF to_regclass('public.promociones') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'promociones_producto_not_blank'
        AND conrelid = 'public.promociones'::regclass
    ) THEN
      ALTER TABLE public.promociones
        ADD CONSTRAINT promociones_producto_not_blank
        CHECK (length(btrim(producto)) > 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'promociones_cantidad_positive'
        AND conrelid = 'public.promociones'::regclass
    ) THEN
      ALTER TABLE public.promociones
        ADD CONSTRAINT promociones_cantidad_positive
        CHECK (cantidad > 0) NOT VALID;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'promociones_precio_positive'
        AND conrelid = 'public.promociones'::regclass
    ) THEN
      ALTER TABLE public.promociones
        ADD CONSTRAINT promociones_precio_positive
        CHECK (precio > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_promociones_destino_activo ON public.promociones (destino, activo)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_promociones_updated_at ON public.promociones (updated_at DESC)';
  END IF;
END $$;

-- =========================
-- sandwiches
-- =========================
DO $$
BEGIN
  IF to_regclass('public.sandwiches') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'sandwiches_variedad_not_blank'
        AND conrelid = 'public.sandwiches'::regclass
    ) THEN
      ALTER TABLE public.sandwiches
        ADD CONSTRAINT sandwiches_variedad_not_blank
        CHECK (length(btrim(variedad)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_sandwiches_created_at ON public.sandwiches (created_at DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_sandwiches_variedad ON public.sandwiches (variedad)';
  END IF;
END $$;

-- =========================
-- reventa_productos_empleados
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_productos_empleados') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'reventa_productos_empleados_nombre_not_blank'
        AND conrelid = 'public.reventa_productos_empleados'::regclass
    ) THEN
      ALTER TABLE public.reventa_productos_empleados
        ADD CONSTRAINT reventa_productos_empleados_nombre_not_blank
        CHECK (length(btrim(nombre)) > 0) NOT VALID;
    END IF;

    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_productos_empleados_activo_categoria ON public.reventa_productos_empleados (activo, categoria)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_productos_empleados_updated_at ON public.reventa_productos_empleados (updated_at DESC)';
  END IF;
END $$;

-- =========================
-- reventa_productos_empleados_historial
-- =========================
DO $$
BEGIN
  IF to_regclass('public.reventa_productos_empleados_historial') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_productos_emp_hist_producto_cambiado ON public.reventa_productos_empleados_historial (producto_id, cambiado_en DESC)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_reventa_productos_emp_hist_cambiado ON public.reventa_productos_empleados_historial (cambiado_en DESC)';
  END IF;
END $$;

COMMIT;
