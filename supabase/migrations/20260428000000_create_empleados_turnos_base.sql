-- Configuración base de turnos por empleado.
-- Define el turno habitual de cada empleado (mañana o tarde).
-- Las excepciones por fecha se siguen guardando en empleados_turnos.

CREATE TABLE IF NOT EXISTS public.empleados_turnos_base (
  empleado_id UUID PRIMARY KEY REFERENCES public.empleados(id) ON DELETE CASCADE,
  turno       TEXT NOT NULL CHECK (turno IN ('manana', 'tarde')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.empleados_turnos_base ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'empleados_turnos_base'
      AND policyname = 'Allow anon all empleados_turnos_base'
  ) THEN
    CREATE POLICY "Allow anon all empleados_turnos_base"
      ON public.empleados_turnos_base
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
