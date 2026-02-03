-- Campos extra de empleados
alter table public.empleados
  add column if not exists dni text,
  add column if not exists legajo text,
  add column if not exists lugar_trabajo text;

-- Periodos de liquidacion
create table if not exists public.empleados_periodos (
  id uuid primary key default gen_random_uuid(),
  fecha_inicio date not null,
  fecha_fin date not null,
  abierto boolean not null default true,
  creado_at timestamptz not null default timezone('utc', now()),
  cerrado_at timestamptz
);

create unique index if not exists idx_empleados_periodo_unico_abierto
  on public.empleados_periodos (abierto)
  where abierto;

-- Planillas por empleado y periodo
create table if not exists public.empleados_planillas (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  periodo_id uuid not null references public.empleados_periodos(id) on delete cascade,
  llegadas_tarde int not null default 0,
  faltas_con_cert int not null default 0,
  faltas_sin_cert int not null default 0,
  vacaciones int not null default 0,
  feriados int not null default 0,
  anticipos_vales numeric(12,2) not null default 0,
  observaciones text,
  deuda_final numeric(12,2),
  bloqueado boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_planillas_empleado_periodo
  on public.empleados_planillas(empleado_id, periodo_id);

-- Consumos del periodo
create table if not exists public.empleados_consumos (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  periodo_id uuid not null references public.empleados_periodos(id) on delete cascade,
  fecha date not null,
  monto numeric(12,2) not null,
  descripcion text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_consumos_empleado_periodo
  on public.empleados_consumos(empleado_id, periodo_id);

-- Anticipos / vales
create table if not exists public.empleados_vales (
  id uuid primary key default gen_random_uuid(),
  empleado_id uuid not null references public.empleados(id) on delete cascade,
  periodo_id uuid not null references public.empleados_periodos(id) on delete cascade,
  fecha date not null,
  monto numeric(12,2) not null,
  descripcion text,
  tipo text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_empleados_vales_empleado_periodo
  on public.empleados_vales(empleado_id, periodo_id);

alter table public.empleados_periodos enable row level security;
alter table public.empleados_planillas enable row level security;
alter table public.empleados_consumos enable row level security;
alter table public.empleados_vales enable row level security;

create policy "Allow anon select empleados_periodos" on public.empleados_periodos for select using (true);
create policy "Allow anon insert empleados_periodos" on public.empleados_periodos for insert with check (true);
create policy "Allow anon update empleados_periodos" on public.empleados_periodos for update using (true);
create policy "Allow anon delete empleados_periodos" on public.empleados_periodos for delete using (true);

create policy "Allow anon select empleados_planillas" on public.empleados_planillas for select using (true);
create policy "Allow anon insert empleados_planillas" on public.empleados_planillas for insert with check (true);
create policy "Allow anon update empleados_planillas" on public.empleados_planillas for update using (true);
create policy "Allow anon delete empleados_planillas" on public.empleados_planillas for delete using (true);

create policy "Allow anon select empleados_consumos" on public.empleados_consumos for select using (true);
create policy "Allow anon insert empleados_consumos" on public.empleados_consumos for insert with check (true);
create policy "Allow anon update empleados_consumos" on public.empleados_consumos for update using (true);
create policy "Allow anon delete empleados_consumos" on public.empleados_consumos for delete using (true);

create policy "Allow anon select empleados_vales" on public.empleados_vales for select using (true);
create policy "Allow anon insert empleados_vales" on public.empleados_vales for insert with check (true);
create policy "Allow anon update empleados_vales" on public.empleados_vales for update using (true);
create policy "Allow anon delete empleados_vales" on public.empleados_vales for delete using (true);
