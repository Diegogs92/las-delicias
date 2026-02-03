-- Tabla de asistencia de empleados
create table if not exists public.empleados_asistencias (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  fecha date not null,
  estado text not null,
  horas numeric(5,2),
  observaciones text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_asistencias_empleado_fecha
  on public.empleados_asistencias(empleado_id, fecha);

-- Tabla de adelantos
create table if not exists public.empleados_adelantos (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  fecha date not null default current_date,
  monto numeric(12,2) not null,
  motivo text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_adelantos_empleado_fecha
  on public.empleados_adelantos(empleado_id, fecha);

-- Tabla de sueldos
create table if not exists public.empleados_sueldos (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  periodo_inicio date not null,
  periodo_fin date not null,
  sueldo_base numeric(12,2) not null,
  horas_extra numeric(12,2) not null default 0,
  bonificaciones numeric(12,2) not null default 0,
  descuentos numeric(12,2) not null default 0,
  total numeric(12,2),
  pagado_at timestamptz,
  notas text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_sueldos_empleado_periodo
  on public.empleados_sueldos(empleado_id, periodo_inicio, periodo_fin);

-- Tabla de aguinaldos
create table if not exists public.empleados_aguinaldos (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  anio int not null,
  semestre smallint not null,
  monto numeric(12,2) not null,
  pagado_at timestamptz,
  notas text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_aguinaldos_empleado_periodo
  on public.empleados_aguinaldos(empleado_id, anio, semestre);

alter table public.empleados_asistencias enable row level security;
alter table public.empleados_adelantos enable row level security;
alter table public.empleados_sueldos enable row level security;
alter table public.empleados_aguinaldos enable row level security;

create policy "Allow anon select empleados_asistencias" on public.empleados_asistencias for select using (true);
create policy "Allow anon insert empleados_asistencias" on public.empleados_asistencias for insert with check (true);
create policy "Allow anon update empleados_asistencias" on public.empleados_asistencias for update using (true);
create policy "Allow anon delete empleados_asistencias" on public.empleados_asistencias for delete using (true);

create policy "Allow anon select empleados_adelantos" on public.empleados_adelantos for select using (true);
create policy "Allow anon insert empleados_adelantos" on public.empleados_adelantos for insert with check (true);
create policy "Allow anon update empleados_adelantos" on public.empleados_adelantos for update using (true);
create policy "Allow anon delete empleados_adelantos" on public.empleados_adelantos for delete using (true);

create policy "Allow anon select empleados_sueldos" on public.empleados_sueldos for select using (true);
create policy "Allow anon insert empleados_sueldos" on public.empleados_sueldos for insert with check (true);
create policy "Allow anon update empleados_sueldos" on public.empleados_sueldos for update using (true);
create policy "Allow anon delete empleados_sueldos" on public.empleados_sueldos for delete using (true);

create policy "Allow anon select empleados_aguinaldos" on public.empleados_aguinaldos for select using (true);
create policy "Allow anon insert empleados_aguinaldos" on public.empleados_aguinaldos for insert with check (true);
create policy "Allow anon update empleados_aguinaldos" on public.empleados_aguinaldos for update using (true);
create policy "Allow anon delete empleados_aguinaldos" on public.empleados_aguinaldos for delete using (true);
