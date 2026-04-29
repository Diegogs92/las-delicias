create table if not exists public.empleados_puestos (
  id   serial primary key,
  nombre text not null unique
);

insert into public.empleados_puestos (nombre) values
  ('Pastelero'),
  ('Despacho'),
  ('Panadero'),
  ('Cadete'),
  ('Sanguchería'),
  ('Administración'),
  ('Sistemas y Procesos')
on conflict (nombre) do nothing;
