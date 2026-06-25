-- Horario de trabajo por empleado en cada feriado.
--
-- Hasta ahora `feriados_empleados` solo registraba QUIÉN trabaja un feriado
-- (feriado_id + empleado_id). Ahora cada empleado seleccionado para un feriado
-- puede tener su propio horario de entrada/salida, que reemplaza el horario base
-- de ese día de la semana a la hora de fichar (QR).
--
-- Default 06:00–14:00 para preservar el comportamiento previo (turno mañana).

ALTER TABLE public.feriados_empleados
  ADD COLUMN IF NOT EXISTS hora_entrada TIME NOT NULL DEFAULT '06:00',
  ADD COLUMN IF NOT EXISTS hora_salida  TIME NOT NULL DEFAULT '14:00';
