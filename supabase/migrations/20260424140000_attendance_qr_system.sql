BEGIN;

-- ---------------------------------------------------------------------------
-- Fichaje por QR con geolocalizacion
--   - Extiende public.sucursales con token de QR, coordenadas y radio tolerado
--   - Crea tabla public.empleados_fichajes (entrada + salida por turno/dia)
-- ---------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Extensiones a la tabla sucursales ------------------------------------------
ALTER TABLE public.sucursales
  ADD COLUMN IF NOT EXISTS qr_token TEXT,
  ADD COLUMN IF NOT EXISTS latitud NUMERIC(10, 7),
  ADD COLUMN IF NOT EXISTS longitud NUMERIC(10, 7),
  ADD COLUMN IF NOT EXISTS radio_metros INTEGER NOT NULL DEFAULT 150;

-- Tokens aleatorios si faltan (48 hex chars = 192 bits)
UPDATE public.sucursales
SET qr_token = encode(gen_random_bytes(24), 'hex')
WHERE qr_token IS NULL OR length(btrim(qr_token)) = 0;

ALTER TABLE public.sucursales
  ALTER COLUMN qr_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS sucursales_qr_token_unique
  ON public.sucursales (qr_token);

-- Seed coordenadas para las sucursales existentes
UPDATE public.sucursales
SET latitud = -26.8225957, longitud = -65.2224497, radio_metros = 150
WHERE codigo = 'DB';

UPDATE public.sucursales
SET
  latitud = -26.7946131,
  longitud = -65.2680514,
  radio_metros = 150,
  nombre = 'Fanzolato',
  direccion = COALESCE(direccion, 'Fanzolato y Avellaneda, Yerba Buena')
WHERE codigo = 'YB';

-- Tabla de fichajes ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.empleados_fichajes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id UUID NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  sucursal_id UUID NOT NULL REFERENCES public.sucursales(id) ON DELETE RESTRICT,
  fecha DATE NOT NULL,
  turno TEXT NOT NULL CHECK (turno IN ('manana', 'tarde')),
  estado TEXT NOT NULL CHECK (estado IN ('puntual', 'tarde', 'ausente')),
  hora_entrada TIMESTAMPTZ,
  hora_salida TIMESTAMPTZ,
  lat_entrada NUMERIC(10, 7),
  lng_entrada NUMERIC(10, 7),
  lat_salida NUMERIC(10, 7),
  lng_salida NUMERIC(10, 7),
  precision_entrada NUMERIC(8, 2),
  precision_salida NUMERIC(8, 2),
  distancia_entrada_m NUMERIC(8, 2),
  distancia_salida_m NUMERIC(8, 2),
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (empleado_id, fecha, turno)
);

CREATE INDEX IF NOT EXISTS idx_empleados_fichajes_empleado_fecha
  ON public.empleados_fichajes (empleado_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_empleados_fichajes_sucursal_fecha
  ON public.empleados_fichajes (sucursal_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_empleados_fichajes_fecha_turno
  ON public.empleados_fichajes (fecha DESC, turno);

-- Trigger updated_at (reutiliza helper si existe)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'set_updated_at'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'empleados_fichajes_set_updated_at'
    ) THEN
      CREATE TRIGGER empleados_fichajes_set_updated_at
      BEFORE UPDATE ON public.empleados_fichajes
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
  END IF;
END $$;

-- RLS (mismo patron permisivo que el resto del esquema) ----------------------
ALTER TABLE public.empleados_fichajes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'empleados_fichajes'
      AND policyname = 'Allow anon all empleados_fichajes'
  ) THEN
    CREATE POLICY "Allow anon all empleados_fichajes" ON public.empleados_fichajes
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

COMMIT;
