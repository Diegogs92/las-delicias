-- Horario por día de la semana en empleados_turnos_base.
--
-- Hasta ahora el horario de lunes a sábado era único (el turno activo:
-- mañana o tarde), y el domingo tenía su propio horario. Ahora cada día tiene
-- su propio par entrada/salida, de modo que —por ejemplo— el sábado pueda
-- tener un horario distinto al de lunes a viernes.
--
-- El domingo ya tenía hora_entrada_domingo / hora_salida_domingo; acá se
-- agregan las columnas de lunes a sábado. Las columnas legacy de turnos
-- (hora_entrada_manana, hora_salida_manana, hora_entrada_tarde,
-- hora_salida_tarde, turno_activo) se conservan pero dejan de usarse.

ALTER TABLE public.empleados_turnos_base
  ADD COLUMN IF NOT EXISTS hora_entrada_lunes     TIME NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida_lunes      TIME NOT NULL DEFAULT '14:00',
  ADD COLUMN IF NOT EXISTS hora_entrada_martes    TIME NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida_martes     TIME NOT NULL DEFAULT '14:00',
  ADD COLUMN IF NOT EXISTS hora_entrada_miercoles TIME NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida_miercoles  TIME NOT NULL DEFAULT '14:00',
  ADD COLUMN IF NOT EXISTS hora_entrada_jueves    TIME NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida_jueves     TIME NOT NULL DEFAULT '14:00',
  ADD COLUMN IF NOT EXISTS hora_entrada_viernes   TIME NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida_viernes    TIME NOT NULL DEFAULT '14:00',
  ADD COLUMN IF NOT EXISTS hora_entrada_sabado    TIME NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida_sabado     TIME NOT NULL DEFAULT '14:00';

-- Backfill: mapear el horario único (turno activo) a cada día de lunes a sábado
-- para preservar el comportamiento actual. El domingo conserva su horario.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'empleados_turnos_base'
      AND column_name = 'turno_activo'
  ) THEN
    EXECUTE $sql$
      UPDATE public.empleados_turnos_base SET
        hora_entrada_lunes     = CASE WHEN turno_activo = 'tarde' THEN hora_entrada_tarde ELSE hora_entrada_manana END,
        hora_salida_lunes      = CASE WHEN turno_activo = 'tarde' THEN hora_salida_tarde  ELSE hora_salida_manana  END,
        hora_entrada_martes    = CASE WHEN turno_activo = 'tarde' THEN hora_entrada_tarde ELSE hora_entrada_manana END,
        hora_salida_martes     = CASE WHEN turno_activo = 'tarde' THEN hora_salida_tarde  ELSE hora_salida_manana  END,
        hora_entrada_miercoles = CASE WHEN turno_activo = 'tarde' THEN hora_entrada_tarde ELSE hora_entrada_manana END,
        hora_salida_miercoles  = CASE WHEN turno_activo = 'tarde' THEN hora_salida_tarde  ELSE hora_salida_manana  END,
        hora_entrada_jueves    = CASE WHEN turno_activo = 'tarde' THEN hora_entrada_tarde ELSE hora_entrada_manana END,
        hora_salida_jueves     = CASE WHEN turno_activo = 'tarde' THEN hora_salida_tarde  ELSE hora_salida_manana  END,
        hora_entrada_viernes   = CASE WHEN turno_activo = 'tarde' THEN hora_entrada_tarde ELSE hora_entrada_manana END,
        hora_salida_viernes    = CASE WHEN turno_activo = 'tarde' THEN hora_salida_tarde  ELSE hora_salida_manana  END,
        hora_entrada_sabado    = CASE WHEN turno_activo = 'tarde' THEN hora_entrada_tarde ELSE hora_entrada_manana END,
        hora_salida_sabado     = CASE WHEN turno_activo = 'tarde' THEN hora_salida_tarde  ELSE hora_salida_manana  END
    $sql$;
  END IF;
END $$;
