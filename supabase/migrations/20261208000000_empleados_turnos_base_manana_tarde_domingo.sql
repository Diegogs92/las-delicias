-- Extiende empleados_turnos_base para soportar:
--  · Dos turnos por empleado (mañana y tarde), cada uno con su horario.
--  · Un turno activo (cuál de los dos trabaja actualmente el empleado).
--  · Configuración independiente para domingo (puede trabajar o no, con su propio horario).

ALTER TABLE public.empleados_turnos_base
  ADD COLUMN IF NOT EXISTS hora_entrada_manana  TIME    NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida_manana   TIME    NOT NULL DEFAULT '13:00',
  ADD COLUMN IF NOT EXISTS hora_entrada_tarde   TIME    NOT NULL DEFAULT '14:00',
  ADD COLUMN IF NOT EXISTS hora_salida_tarde    TIME    NOT NULL DEFAULT '20:00',
  ADD COLUMN IF NOT EXISTS turno_activo         TEXT    NOT NULL DEFAULT 'manana',
  ADD COLUMN IF NOT EXISTS trabaja_domingo      BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS hora_entrada_domingo TIME    NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS hora_salida_domingo  TIME    NOT NULL DEFAULT '13:00';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_turnos_base_turno_activo_check'
  ) THEN
    ALTER TABLE public.empleados_turnos_base
      ADD CONSTRAINT empleados_turnos_base_turno_activo_check
      CHECK (turno_activo IN ('manana', 'tarde'));
  END IF;
END $$;

-- Backfill: mapear el horario legacy (hora_entrada/hora_salida) al turno
-- correspondiente y dejar marcado como activo.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'empleados_turnos_base'
      AND column_name = 'hora_entrada'
  ) THEN
    EXECUTE $sql$
      UPDATE public.empleados_turnos_base
      SET
        hora_entrada_manana = CASE WHEN hora_entrada <  TIME '13:00' THEN hora_entrada ELSE hora_entrada_manana END,
        hora_salida_manana  = CASE WHEN hora_entrada <  TIME '13:00' THEN hora_salida  ELSE hora_salida_manana  END,
        hora_entrada_tarde  = CASE WHEN hora_entrada >= TIME '13:00' THEN hora_entrada ELSE hora_entrada_tarde  END,
        hora_salida_tarde   = CASE WHEN hora_entrada >= TIME '13:00' THEN hora_salida  ELSE hora_salida_tarde   END,
        turno_activo        = CASE WHEN hora_entrada <  TIME '13:00' THEN 'manana' ELSE 'tarde' END
      WHERE hora_entrada IS NOT NULL
    $sql$;
  END IF;
END $$;

ALTER TABLE public.empleados_turnos_base
  DROP COLUMN IF EXISTS hora_entrada,
  DROP COLUMN IF EXISTS hora_salida;
