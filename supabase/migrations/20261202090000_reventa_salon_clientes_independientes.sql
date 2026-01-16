alter table if exists public.reventa_clientes_salon
  add column if not exists nombre text;

update public.reventa_clientes_salon as cs
set nombre = c.nombre
from public.reventa_clientes as c
where cs.nombre is null and cs.cliente_id = c.id;

update public.reventa_clientes_salon
set nombre = 'Cliente'
where nombre is null;

alter table if exists public.reventa_clientes_salon
  alter column nombre set not null;

alter table if exists public.reventa_clientes_salon
  drop constraint if exists reventa_clientes_salon_cliente_id_key;

alter table if exists public.reventa_clientes_salon
  drop constraint if exists reventa_clientes_salon_cliente_id_fkey;

alter table if exists public.reventa_clientes_salon
  drop column if exists cliente_id;

alter table public.reventa_pedidos_salon
  rename column cliente_id to salon_cliente_id;

alter table if exists public.reventa_pedidos_salon
  drop constraint if exists reventa_pedidos_salon_cliente_id_fkey;

alter table if exists public.reventa_pedidos_salon
  drop constraint if exists reventa_pedidos_salon_cliente_id_mes_key;

alter table if exists public.reventa_pedidos_salon
  drop constraint if exists reventa_pedidos_salon_salon_cliente_id_mes_key;

alter table if exists public.reventa_pedidos_salon
  add constraint reventa_pedidos_salon_salon_cliente_id_fkey
  foreign key (salon_cliente_id) references public.reventa_clientes_salon(id) on delete cascade;

alter table if exists public.reventa_pedidos_salon
  add constraint reventa_pedidos_salon_salon_cliente_id_mes_key unique (salon_cliente_id, mes);

alter table public.reventa_pagos_salon
  rename column cliente_id to salon_cliente_id;

alter table if exists public.reventa_pagos_salon
  drop constraint if exists reventa_pagos_salon_cliente_id_fkey;

alter table if exists public.reventa_pagos_salon
  drop constraint if exists reventa_pagos_salon_cliente_id_mes_key;

alter table if exists public.reventa_pagos_salon
  drop constraint if exists reventa_pagos_salon_salon_cliente_id_mes_key;

alter table if exists public.reventa_pagos_salon
  add constraint reventa_pagos_salon_salon_cliente_id_fkey
  foreign key (salon_cliente_id) references public.reventa_clientes_salon(id) on delete cascade;

alter table if exists public.reventa_pagos_salon
  add constraint reventa_pagos_salon_salon_cliente_id_mes_key unique (salon_cliente_id, mes);
