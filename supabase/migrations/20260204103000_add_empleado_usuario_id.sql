alter table public.empleados
  add column if not exists usuario_id uuid references auth.users(id) on delete set null;
