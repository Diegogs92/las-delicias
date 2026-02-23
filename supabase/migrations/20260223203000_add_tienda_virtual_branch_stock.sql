BEGIN;

ALTER TABLE public.reventa_productos_salon
  ADD COLUMN IF NOT EXISTS stock_fanzolato INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_don_bosco INTEGER NOT NULL DEFAULT 0;

DO $$
DECLARE
  has_stock BOOLEAN;
  has_cantidad_stock BOOLEAN;
  has_cantidad_disponible BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'reventa_productos_salon'
      AND column_name = 'stock'
  ) INTO has_stock;

  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'reventa_productos_salon'
      AND column_name = 'cantidad_stock'
  ) INTO has_cantidad_stock;

  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'reventa_productos_salon'
      AND column_name = 'cantidad_disponible'
  ) INTO has_cantidad_disponible;

  IF has_stock THEN
    EXECUTE '
      UPDATE public.reventa_productos_salon
      SET stock_fanzolato = COALESCE(stock, 0),
          stock_don_bosco = COALESCE(stock, 0)
      WHERE stock_fanzolato = 0 AND stock_don_bosco = 0
    ';
  ELSIF has_cantidad_stock THEN
    EXECUTE '
      UPDATE public.reventa_productos_salon
      SET stock_fanzolato = COALESCE(cantidad_stock, 0),
          stock_don_bosco = COALESCE(cantidad_stock, 0)
      WHERE stock_fanzolato = 0 AND stock_don_bosco = 0
    ';
  ELSIF has_cantidad_disponible THEN
    EXECUTE '
      UPDATE public.reventa_productos_salon
      SET stock_fanzolato = COALESCE(cantidad_disponible, 0),
          stock_don_bosco = COALESCE(cantidad_disponible, 0)
      WHERE stock_fanzolato = 0 AND stock_don_bosco = 0
    ';
  END IF;
END $$;

COMMIT;
