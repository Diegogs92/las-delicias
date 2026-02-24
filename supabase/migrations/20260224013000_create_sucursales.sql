BEGIN;

-- -----------------------------------------------------------------
-- Table: sucursales
-- Goal: canonical branch catalog for app-wide usage
-- -----------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.sucursales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  direccion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT sucursales_codigo_not_blank CHECK (length(btrim(codigo)) > 0),
  CONSTRAINT sucursales_nombre_not_blank CHECK (length(btrim(nombre)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_sucursales_activo_codigo
  ON public.sucursales (activo, codigo);

CREATE INDEX IF NOT EXISTS idx_sucursales_created_at
  ON public.sucursales (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sucursales_updated_at
  ON public.sucursales (updated_at DESC);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'set_updated_at'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'sucursales_set_updated_at'
    ) THEN
      CREATE TRIGGER sucursales_set_updated_at
      BEFORE UPDATE ON public.sucursales
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
  END IF;
END $$;

ALTER TABLE public.sucursales ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sucursales' AND policyname = 'Allow anon all sucursales'
  ) THEN
    CREATE POLICY "Allow anon all sucursales" ON public.sucursales
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

INSERT INTO public.sucursales (codigo, nombre, direccion, activo)
VALUES
  ('YB', 'Yerba Buena', 'Fanzolato y Avellaneda, Yerba Buena', true),
  ('DB', 'Don Bosco', 'Don Bosco 1715, San Miguel de Tucuman', true)
ON CONFLICT (codigo) DO UPDATE
SET
  nombre = EXCLUDED.nombre,
  direccion = EXCLUDED.direccion,
  activo = EXCLUDED.activo,
  updated_at = now();

COMMIT;
