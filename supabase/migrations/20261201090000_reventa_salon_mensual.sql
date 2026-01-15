create table if not exists public.reventa_clientes_salon (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.reventa_clientes(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (cliente_id)
);

create table if not exists public.reventa_pedidos_salon (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.reventa_clientes(id) on delete cascade,
  mes date not null,
  created_at timestamptz not null default now(),
  unique (cliente_id, mes)
);

create table if not exists public.reventa_pedido_salon_items (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.reventa_pedidos_salon(id) on delete cascade,
  variedad text not null,
  cantidad numeric not null,
  precio numeric not null
);

create table if not exists public.reventa_pagos_salon (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.reventa_clientes(id) on delete cascade,
  mes date not null,
  monto_pagado numeric not null,
  created_at timestamptz not null default now(),
  unique (cliente_id, mes)
);

create index if not exists reventa_pedidos_salon_mes_idx on public.reventa_pedidos_salon (mes);
create index if not exists reventa_pagos_salon_mes_idx on public.reventa_pagos_salon (mes);
