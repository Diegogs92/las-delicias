-- Motivo de salida anticipada (cuando el empleado ficha salida antes del horario configurado)
ALTER TABLE public.empleados_fichajes
  ADD COLUMN IF NOT EXISTS motivo_salida_temprana text
  CHECK (motivo_salida_temprana IS NULL OR motivo_salida_temprana IN ('enfermedad', 'particular'));

COMMENT ON COLUMN public.empleados_fichajes.motivo_salida_temprana IS
  'Motivo cuando el empleado ficha salida antes de su hora_salida configurada. Valores: enfermedad | particular';
