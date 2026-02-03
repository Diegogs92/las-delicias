-- Detalle diario de planilla
create table if not exists public.empleados_planilla_dias (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  periodo_id uuid not null references public.empleados_periodos(id) on delete cascade,
  fecha date not null,
  tipo text not null,
  observaciones text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_planilla_dias_empleado_periodo
  on public.empleados_planilla_dias(empleado_id, periodo_id, fecha);

alter table public.empleados_planilla_dias enable row level security;

create policy "Allow anon select empleados_planilla_dias" on public.empleados_planilla_dias for select using (true);
create policy "Allow anon insert empleados_planilla_dias" on public.empleados_planilla_dias for insert with check (true);
create policy "Allow anon update empleados_planilla_dias" on public.empleados_planilla_dias for update using (true);
create policy "Allow anon delete empleados_planilla_dias" on public.empleados_planilla_dias for delete using (true);
