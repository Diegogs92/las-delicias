-- Doble turno: segundo bloque de horario por día.
--
-- Hasta ahora cada día de la semana tenía UN solo par entrada/salida
-- (hora_entrada_lunes / hora_salida_lunes, etc.). Eso hacía imposible
-- representar a un empleado que hace doble turno el mismo día —por ejemplo
-- 08:00–12:00 y 16:00–20:00— y rompía el fichaje por QR: al fichar la segunda
-- entrada, app/api/fichaje/route.ts resolvía otra vez el turno a partir del
-- ÚNICO horario configurado, caía siempre en el mismo turno y devolvía
-- 409 "Ya fichaste el turno mañana de hoy". El empleado no podía fichar.
--
-- Se agrega un segundo bloque opcional por día. NULL = ese día tiene un solo
-- bloque (comportamiento actual, sin cambios para nadie).
--
-- Convención de turnos, ya usada por empleados_fichajes.turno:
--   · Un solo bloque   → el turno se deduce de la hora de entrada (<13:00 = mañana).
--   · Dos bloques      → el primero es 'manana' y el segundo 'tarde',
--                        independientemente de la hora del reloj.

ALTER TABLE public.empleados_turnos_base
  ADD COLUMN IF NOT EXISTS hora_entrada_2_lunes     TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2_lunes      TIME,
  ADD COLUMN IF NOT EXISTS hora_entrada_2_martes    TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2_martes     TIME,
  ADD COLUMN IF NOT EXISTS hora_entrada_2_miercoles TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2_miercoles  TIME,
  ADD COLUMN IF NOT EXISTS hora_entrada_2_jueves    TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2_jueves     TIME,
  ADD COLUMN IF NOT EXISTS hora_entrada_2_viernes   TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2_viernes    TIME,
  ADD COLUMN IF NOT EXISTS hora_entrada_2_sabado    TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2_sabado     TIME,
  ADD COLUMN IF NOT EXISTS hora_entrada_2_domingo   TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2_domingo    TIME;

-- Excepciones puntuales por fecha: también admiten doble turno, para poder
-- cargar un día suelto con dos bloques sin tocar la plantilla semanal.
ALTER TABLE public.empleados_horario_excepciones
  ADD COLUMN IF NOT EXISTS hora_entrada_2 TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2  TIME;

-- Horario de feriado por empleado: mismo criterio.
ALTER TABLE public.feriados_empleados
  ADD COLUMN IF NOT EXISTS hora_entrada_2 TIME,
  ADD COLUMN IF NOT EXISTS hora_salida_2  TIME;

-- Un segundo bloque es válido solo si tiene entrada Y salida.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_horario_excepciones_bloque2_check'
  ) THEN
    ALTER TABLE public.empleados_horario_excepciones
      ADD CONSTRAINT empleados_horario_excepciones_bloque2_check
      CHECK ((hora_entrada_2 IS NULL) = (hora_salida_2 IS NULL));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'feriados_empleados_bloque2_check'
  ) THEN
    ALTER TABLE public.feriados_empleados
      ADD CONSTRAINT feriados_empleados_bloque2_check
      CHECK ((hora_entrada_2 IS NULL) = (hora_salida_2 IS NULL));
  END IF;
END $$;
