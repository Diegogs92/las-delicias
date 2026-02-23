BEGIN;

-- Reforzar estructura sin riesgo para datos existentes
ALTER TABLE IF EXISTS public.reventa_productos_salon
  ADD COLUMN IF NOT EXISTS foto_url TEXT,
  ADD COLUMN IF NOT EXISTS stock_fanzolato INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_don_bosco INTEGER NOT NULL DEFAULT 0;

-- Constraints defensivas (NOT VALID para no romper filas legacy)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_productos_salon_precio_nonneg'
  ) THEN
    ALTER TABLE public.reventa_productos_salon
      ADD CONSTRAINT reventa_productos_salon_precio_nonneg
      CHECK (precio >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_productos_salon_stock_fanzolato_nonneg'
  ) THEN
    ALTER TABLE public.reventa_productos_salon
      ADD CONSTRAINT reventa_productos_salon_stock_fanzolato_nonneg
      CHECK (stock_fanzolato >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_productos_salon_stock_don_bosco_nonneg'
  ) THEN
    ALTER TABLE public.reventa_productos_salon
      ADD CONSTRAINT reventa_productos_salon_stock_don_bosco_nonneg
      CHECK (stock_don_bosco >= 0) NOT VALID;
  END IF;
END $$;

-- Índices de acceso frecuentes
CREATE INDEX IF NOT EXISTS idx_reventa_productos_salon_activo_nombre
  ON public.reventa_productos_salon (activo, nombre);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_salon_categoria
  ON public.reventa_productos_salon (categoria);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_salon_stock_fanzolato
  ON public.reventa_productos_salon (stock_fanzolato);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_salon_stock_don_bosco
  ON public.reventa_productos_salon (stock_don_bosco);

COMMIT;
