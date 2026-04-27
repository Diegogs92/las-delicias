BEGIN;

-- ─── 1. Feriados ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.feriados (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha       DATE NOT NULL UNIQUE,
  descripcion TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Feriados nacionales Argentina 2026
-- Güemes: jun 17 (mié) trasladado a lun jun 15
-- Soberanía: nov 20 (vie) trasladada a lun nov 23
INSERT INTO public.feriados (fecha, descripcion) VALUES
  ('2026-01-01', 'Año Nuevo'),
  ('2026-02-16', 'Carnaval'),
  ('2026-02-17', 'Carnaval'),
  ('2026-03-24', 'Día Nacional de la Memoria por la Verdad y la Justicia'),
  ('2026-04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas'),
  ('2026-04-03', 'Viernes Santo'),
  ('2026-05-01', 'Día del Trabajador'),
  ('2026-05-25', 'Día de la Revolución de Mayo'),
  ('2026-06-15', 'Día de Güemes'),
  ('2026-06-20', 'Paso a la Inmortalidad del Gral. Manuel Belgrano'),
  ('2026-07-09', 'Día de la Independencia'),
  ('2026-08-17', 'Paso a la Inmortalidad del Gral. José de San Martín'),
  ('2026-10-12', 'Día del Respeto a la Diversidad Cultural'),
  ('2026-11-23', 'Día de la Soberanía Nacional'),
  ('2026-12-08', 'Inmaculada Concepción de María'),
  ('2026-12-25', 'Navidad')
ON CONFLICT (fecha) DO NOTHING;

ALTER TABLE public.feriados ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'feriados' AND policyname = 'Allow anon all feriados'
  ) THEN
    CREATE POLICY "Allow anon all feriados" ON public.feriados
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ─── 2. Empleados que trabajan en feriado ────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.feriados_empleados (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feriado_id  UUID NOT NULL REFERENCES public.feriados(id) ON DELETE CASCADE,
  empleado_id UUID NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  UNIQUE (feriado_id, empleado_id)
);

ALTER TABLE public.feriados_empleados ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'feriados_empleados' AND policyname = 'Allow anon all feriados_empleados'
  ) THEN
    CREATE POLICY "Allow anon all feriados_empleados" ON public.feriados_empleados
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ─── 3. Vacaciones ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.empleados_vacaciones (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id UUID NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  fecha_inicio DATE NOT NULL,
  fecha_fin    DATE NOT NULL,
  observaciones TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fecha_fin_posterior CHECK (fecha_fin >= fecha_inicio)
);

CREATE INDEX IF NOT EXISTS idx_empleados_vacaciones_empleado
  ON public.empleados_vacaciones (empleado_id);
CREATE INDEX IF NOT EXISTS idx_empleados_vacaciones_fechas
  ON public.empleados_vacaciones (fecha_inicio, fecha_fin);

ALTER TABLE public.empleados_vacaciones ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'empleados_vacaciones' AND policyname = 'Allow anon all empleados_vacaciones'
  ) THEN
    CREATE POLICY "Allow anon all empleados_vacaciones" ON public.empleados_vacaciones
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ─── 4. Ausencias justificadas ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.empleados_ausencias (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id  UUID NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  fecha        DATE NOT NULL,
  justificacion TEXT NOT NULL DEFAULT 'sin_certificado'
    CHECK (justificacion IN ('sin_certificado', 'con_certificado', 'con_art')),
  observaciones TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (empleado_id, fecha)
);

CREATE INDEX IF NOT EXISTS idx_empleados_ausencias_fecha
  ON public.empleados_ausencias (fecha DESC);

ALTER TABLE public.empleados_ausencias ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'empleados_ausencias' AND policyname = 'Allow anon all empleados_ausencias'
  ) THEN
    CREATE POLICY "Allow anon all empleados_ausencias" ON public.empleados_ausencias
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

COMMIT;
