alter table public.empleados_planillas
  add column if not exists descuento_aplicado numeric(12,2) not null default 0;
