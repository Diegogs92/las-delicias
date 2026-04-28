-- Reemplaza la columna turno (mañana/tarde) por horario específico de entrada y salida.
ALTER TABLE public.empleados_turnos_base
  DROP COLUMN IF EXISTS turno,
  ADD COLUMN IF NOT EXISTS hora_entrada TIME NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS hora_salida  TIME NOT NULL DEFAULT '16:00';
