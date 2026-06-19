-- Días de la semana que trabaja cada empleado.
-- Permite marcar con un check qué días le corresponde trabajar; los días NO
-- marcados no se computan como ausencia en la pantalla de asistencias.
--
-- Lunes a sábado se crean con DEFAULT TRUE para preservar el comportamiento
-- actual (hasta ahora todos los empleados se consideraban ausentes de lunes a
-- sábado si no fichaban). El domingo ya existe como `trabaja_domingo`
-- (DEFAULT FALSE) en una migración anterior.

ALTER TABLE public.empleados_turnos_base
  ADD COLUMN IF NOT EXISTS trabaja_lunes     BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS trabaja_martes    BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS trabaja_miercoles BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS trabaja_jueves    BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS trabaja_viernes   BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS trabaja_sabado    BOOLEAN NOT NULL DEFAULT TRUE;
