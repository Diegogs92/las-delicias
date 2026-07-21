-- Excepciones de horario por fecha puntual.
--
-- Hasta ahora, el modal de "Horario por día" en /asistencias editaba
-- directamente `empleados_turnos_base` (una fila por empleado, con columnas
-- por día de la semana: hora_entrada_jueves, etc.). Eso significaba que
-- corregir el horario de, por ejemplo, "jueves 30/07" modificaba TODOS los
-- jueves, de cualquier semana, pasada o futura.
--
-- Esta tabla guarda excepciones puntuales por fecha exacta, con prioridad
-- sobre el horario base semanal (y sobre el horario de feriado). Así, editar
-- un día concreto en el modal solo afecta esa fecha.
CREATE TABLE IF NOT EXISTS public.empleados_horario_excepciones (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empleado_id  UUID NOT NULL REFERENCES public.empleados(id) ON DELETE CASCADE,
  fecha        DATE NOT NULL,
  trabaja      BOOLEAN NOT NULL DEFAULT TRUE,
  hora_entrada TIME,
  hora_salida  TIME,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (empleado_id, fecha)
);

CREATE INDEX IF NOT EXISTS idx_empleados_horario_excepciones_fecha
  ON public.empleados_horario_excepciones (fecha);

ALTER TABLE public.empleados_horario_excepciones ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'empleados_horario_excepciones'
      AND policyname = 'Allow anon all empleados_horario_excepciones'
  ) THEN
    CREATE POLICY "Allow anon all empleados_horario_excepciones"
      ON public.empleados_horario_excepciones
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
