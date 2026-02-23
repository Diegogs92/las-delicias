BEGIN;

-- -----------------------------------------------------------------
-- Tablas: reventa_plantillas + reventa_plantilla_items
-- Objetivo: optimización segura (sin borrado y sin romper históricos)
-- -----------------------------------------------------------------

-- Plantillas: índice por updated_at para vistas de edición/última modificación
CREATE INDEX IF NOT EXISTS idx_reventa_plantillas_updated_at
  ON public.reventa_plantillas (updated_at DESC);

-- Ítems: constraints defensivas (NOT VALID)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_plantilla_items_cantidad_nonneg'
  ) THEN
    ALTER TABLE public.reventa_plantilla_items
      ADD CONSTRAINT reventa_plantilla_items_cantidad_nonneg
      CHECK (cantidad >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_plantilla_items_cantidad_reasonable'
  ) THEN
    ALTER TABLE public.reventa_plantilla_items
      ADD CONSTRAINT reventa_plantilla_items_cantidad_reasonable
      CHECK (cantidad < 100000) NOT VALID;
  END IF;
END $$;

-- Índices para joins y operaciones masivas
CREATE INDEX IF NOT EXISTS idx_reventa_plantilla_items_producto
  ON public.reventa_plantilla_items (producto_id);

CREATE INDEX IF NOT EXISTS idx_reventa_plantilla_items_plantilla_producto
  ON public.reventa_plantilla_items (plantilla_id, producto_id);

CREATE INDEX IF NOT EXISTS idx_reventa_plantilla_items_updated_at
  ON public.reventa_plantilla_items (updated_at DESC);

COMMIT;
