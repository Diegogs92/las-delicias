-- Tabla de arqueos de caja para la sucursal Fanzolato
-- Se realizan dos veces por día: al cierre del turno Mañana y del turno Tarde
create table if not exists public.fanzolato_arqueos (
  id         uuid primary key default gen_random_uuid(),
  fecha      date not null,
  turno      text not null check (turno in ('Mañana', 'Tarde')),
  conteos    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fanzolato_arqueos_fecha_turno_unique unique (fecha, turno)
);

-- Trigger para actualizar updated_at automáticamente
drop trigger if exists fanzolato_arqueos_set_updated_at on public.fanzolato_arqueos;
create trigger fanzolato_arqueos_set_updated_at
  before update on public.fanzolato_arqueos
  for each row execute function public.set_updated_at();

-- RLS
alter table public.fanzolato_arqueos enable row level security;
create policy "fanzolato_arqueos_all" on public.fanzolato_arqueos
  for all using (true) with check (true);

-- Índices
create index if not exists idx_fanzolato_arqueos_fecha     on public.fanzolato_arqueos (fecha desc);
create index if not exists idx_fanzolato_arqueos_created_at on public.fanzolato_arqueos (created_at desc);
