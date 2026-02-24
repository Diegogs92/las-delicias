BEGIN;

DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
END $$;

CREATE TABLE IF NOT EXISTS public.sucursales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  direccion TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sucursales ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sucursales' AND policyname = 'Allow anon all sucursales'
  ) THEN
    CREATE POLICY "Allow anon all sucursales" ON public.sucursales
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.sucursales
    WHERE lower(codigo) = 'fanzolato'
  ) AND NOT EXISTS (
    SELECT 1
    FROM public.sucursales
    WHERE upper(codigo) = 'YB'
  ) THEN
    UPDATE public.sucursales
    SET
      codigo = 'YB',
      nombre = 'Yerba Buena',
      direccion = 'Fanzolato y Avellaneda, Yerba Buena',
      activo = true,
      updated_at = now()
    WHERE lower(codigo) = 'fanzolato';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.sucursales
    WHERE lower(codigo) = 'don_bosco'
  ) AND NOT EXISTS (
    SELECT 1
    FROM public.sucursales
    WHERE upper(codigo) = 'DB'
  ) THEN
    UPDATE public.sucursales
    SET
      codigo = 'DB',
      nombre = 'Don Bosco',
      direccion = 'Don Bosco 1715, San Miguel de Tucuman',
      activo = true,
      updated_at = now()
    WHERE lower(codigo) = 'don_bosco';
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
