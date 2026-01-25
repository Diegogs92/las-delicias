-- Create promociones table for precios
create table if not exists public.promociones (
  id uuid primary key default gen_random_uuid(),
  producto text not null,
  cantidad numeric(10, 2) not null,
  precio integer not null,
  destino text not null check (destino in ('pedidos', 'salon', 'reventa')),
  activo boolean not null default true,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_promociones_destino on public.promociones(destino);

drop trigger if exists promociones_set_updated_at on public.promociones;

create trigger promociones_set_updated_at
before update on public.promociones
for each row
execute function public.set_updated_at();
