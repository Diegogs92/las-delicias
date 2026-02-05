-- Turnos de trabajo por dia
create table if not exists public.empleados_turnos (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  fecha date not null,
  turno text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_empleados_turnos_fecha_turno_empleado
  on public.empleados_turnos(fecha, turno, empleado_id);

create index if not exists idx_empleados_turnos_fecha
  on public.empleados_turnos(fecha);

alter table public.empleados_turnos enable row level security;

create policy "Allow anon select empleados_turnos" on public.empleados_turnos for select using (true);
create policy "Allow anon insert empleados_turnos" on public.empleados_turnos for insert with check (true);
create policy "Allow anon update empleados_turnos" on public.empleados_turnos for update using (true);
create policy "Allow anon delete empleados_turnos" on public.empleados_turnos for delete using (true);
