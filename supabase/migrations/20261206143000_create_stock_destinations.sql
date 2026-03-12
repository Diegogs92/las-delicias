BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.stock_destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_destinations_nombre_not_blank CHECK (length(btrim(nombre)) > 0),
  CONSTRAINT stock_destinations_nombre_unique UNIQUE (nombre)
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'set_updated_at'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_trigger
      WHERE tgname = 'stock_destinations_set_updated_at'
    ) THEN
      CREATE TRIGGER stock_destinations_set_updated_at
      BEFORE UPDATE ON public.stock_destinations
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
  END IF;
END $$;

ALTER TABLE public.stock_destinations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'stock_destinations'
      AND policyname = 'Allow anon all stock_destinations'
  ) THEN
    CREATE POLICY "Allow anon all stock_destinations"
      ON public.stock_destinations
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

GRANT ALL ON public.stock_destinations TO anon, authenticated, service_role;

INSERT INTO public.stock_destinations (nombre)
VALUES
  ('Sangucheria'),
  ('Pasteleria'),
  ('Cantina'),
  ('Fanzolato')
ON CONFLICT (nombre) DO NOTHING;

COMMIT;
