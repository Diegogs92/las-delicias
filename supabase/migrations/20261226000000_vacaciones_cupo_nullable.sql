-- Cupo de vacaciones: distinguir "sin cupo definido" de "cupo de 0 dias".
--
-- La columna nacio como INT NOT NULL DEFAULT 0, asi que todo empleado al que
-- nunca se le cargo el cupo quedo en 0. El panel calcula el saldo como
-- (cupo - dias tomados), por lo que esos empleados muestran un saldo negativo
-- que parece un error de calculo cuando en realidad es un dato faltante.
--
-- Un cupo de 0 dias no existe en la practica: todo empleado tiene vacaciones.
-- Por eso los 0 actuales se interpretan como "nunca configurado" -> NULL.

BEGIN;

ALTER TABLE public.empleados
  ALTER COLUMN vacaciones_dias_disponibles DROP NOT NULL;

ALTER TABLE public.empleados
  ALTER COLUMN vacaciones_dias_disponibles DROP DEFAULT;

UPDATE public.empleados
SET vacaciones_dias_disponibles = NULL
WHERE vacaciones_dias_disponibles = 0;

COMMIT;
