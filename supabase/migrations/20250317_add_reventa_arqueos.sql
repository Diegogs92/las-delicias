-- Crea tabla para guardar arqueos de caja de reventa
create table if not exists public.reventa_arqueos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null unique,
  conteos jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create trigger reventa_arqueos_set_updated_at
before update on public.reventa_arqueos
for each row
execute function public.set_updated_at();
