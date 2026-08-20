-- Licencias programadas (enfermedad / ART / otras).
--
-- Mismo modelo que empleados_vacaciones: un rango por fila, fuente única para
-- el panel de fichajes (lib/empleados/asistencias.ts) y la ficha del empleado.
-- A diferencia de las vacaciones, NO consumen cupo. El presentismo depende del
-- certificado: con certificado no lo afecta, sin certificado lo anula (mismo
-- criterio que las faltas).

BEGIN;

CREATE TABLE IF NOT EXISTS public.empleados_licencias (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id   UUID NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  fecha_inicio  DATE NOT NULL,
  fecha_fin     DATE NOT NULL,
  tipo          TEXT NOT NULL DEFAULT 'enfermedad'
    CHECK (tipo IN ('enfermedad', 'art', 'otra')),
  con_certificado BOOLEAN NOT NULL DEFAULT true,
  observaciones TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT empleados_licencias_fecha_fin_posterior CHECK (fecha_fin >= fecha_inicio)
);

-- Idempotente: si la tabla ya existía sin la columna, la agrega igual.
ALTER TABLE public.empleados_licencias
  ADD COLUMN IF NOT EXISTS con_certificado BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_empleados_licencias_empleado
  ON public.empleados_licencias (empleado_id);
CREATE INDEX IF NOT EXISTS idx_empleados_licencias_fechas
  ON public.empleados_licencias (fecha_inicio, fecha_fin);

ALTER TABLE public.empleados_licencias ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'empleados_licencias' AND policyname = 'Allow anon all empleados_licencias'
  ) THEN
    CREATE POLICY "Allow anon all empleados_licencias" ON public.empleados_licencias
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

COMMIT;
