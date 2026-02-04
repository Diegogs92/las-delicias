alter table public.empleados_planilla_dias
  add column if not exists fecha_hasta date,
  add column if not exists trabajado boolean,
  add column if not exists certificado_url text;
