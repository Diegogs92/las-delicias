ALTER TABLE public.empleados_fichajes
  DROP CONSTRAINT IF EXISTS empleados_fichajes_motivo_salida_temprana_check;

ALTER TABLE public.empleados_fichajes
  ADD CONSTRAINT empleados_fichajes_motivo_salida_temprana_check
  CHECK (motivo_salida_temprana IS NULL OR motivo_salida_temprana IN ('enfermedad', 'particular', 'fin_produccion'));
