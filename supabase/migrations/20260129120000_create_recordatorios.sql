-- Recordatorios compartidos (sin RLS)
create table if not exists public.recordatorios (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  nota text null,
  fecha date not null,
  hora time without time zone not null default '00:00',
  created_by uuid null references public.empleados(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists recordatorios_fecha_hora_idx
  on public.recordatorios (fecha, hora, created_at);
