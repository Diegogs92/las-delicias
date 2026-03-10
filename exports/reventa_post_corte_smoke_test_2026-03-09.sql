-- SMOKE TEST Reventa post-corte
-- Fecha de corte: 2026-03-09
-- Objetivo: validar que los saldos iniciales quedaron como base
-- y que los movimientos posteriores se calculan correctamente.

-- 1) Resumen de filas de carga inicial por nota
select
  nota,
  count(*) as filas,
  coalesce(sum(monto), 0) as saldo_neto
from public.reventa_pagos_ajustes
where
  nota like 'CARGA_INICIAL_REVENTA_2026-03-09%'
  or lower(coalesce(nota, '')) like 'corte inicial reventa%'
group by nota
order by nota;

-- 2) Duplicados de carga inicial por cliente (deberia dar 0 filas)
select
  cliente_id,
  count(*) as cantidad_iniciales
from public.reventa_pagos_ajustes
where
  nota like 'CARGA_INICIAL_REVENTA_2026-03-09%'
  or lower(coalesce(nota, '')) like 'corte inicial reventa%'
group by cliente_id
having count(*) > 1
order by cantidad_iniciales desc, cliente_id;

-- 3) Clientes sin saldo inicial (deberia dar 0 filas o solo casos especiales)
with iniciales as (
  select distinct cliente_id
  from public.reventa_pagos_ajustes
  where
    nota like 'CARGA_INICIAL_REVENTA_2026-03-09%'
    or lower(coalesce(nota, '')) like 'corte inicial reventa%'
)
select c.id, c.nombre
from public.reventa_clientes c
left join iniciales i on i.cliente_id = c.id
where i.cliente_id is null
order by c.nombre;

-- 4) Recalculo de saldo actual con la misma idea que la app:
--    saldo_actual = saldo_inicial + suma(movimientos posteriores al corte)
with ajustes as (
  select
    p.*,
    coalesce(
      p.created_at,
      p.pedido_fecha::timestamptz,
      p.alertar_en_fecha::timestamptz
    ) as sort_ts
  from public.reventa_pagos_ajustes p
),
iniciales as (
  select *
  from ajustes
  where lower(coalesce(nota, '')) like 'carga_inicial_reventa_%'
),
global_cutoff as (
  select max(sort_ts) as ts
  from iniciales
),
inicial_por_cliente as (
  select distinct on (cliente_id)
    cliente_id,
    monto as saldo_inicial,
    sort_ts as cutoff_cliente,
    id as ajuste_inicial_id
  from iniciales
  order by cliente_id, sort_ts desc, id desc
),
movimientos_posteriores as (
  select
    a.cliente_id,
    coalesce(sum(a.monto), 0) as delta
  from ajustes a
  left join inicial_por_cliente ic on ic.cliente_id = a.cliente_id
  cross join global_cutoff g
  where
    lower(coalesce(a.nota, '')) not like 'carga_inicial_reventa_%'
    and a.sort_ts > greatest(
      coalesce(g.ts, '-infinity'::timestamptz),
      coalesce(ic.cutoff_cliente, '-infinity'::timestamptz)
    )
  group by a.cliente_id
),
saldos_actuales as (
  select
    c.id as cliente_id,
    c.nombre,
    coalesce(ic.saldo_inicial, 0) + coalesce(mp.delta, 0) as saldo_actual
  from public.reventa_clientes c
  left join inicial_por_cliente ic on ic.cliente_id = c.id
  left join movimientos_posteriores mp on mp.cliente_id = c.id
)
select
  nombre,
  saldo_actual,
  case
    when abs(saldo_actual) < 0.01 then 'AL_DIA'
    when saldo_actual > 0 then 'A_FAVOR'
    else 'DEUDA'
  end as estado
from saldos_actuales
order by nombre;

-- 5) Control puntual MARTA y MARTIN
with ajustes as (
  select
    p.*,
    coalesce(
      p.created_at,
      p.pedido_fecha::timestamptz,
      p.alertar_en_fecha::timestamptz
    ) as sort_ts
  from public.reventa_pagos_ajustes p
),
iniciales as (
  select *
  from ajustes
  where lower(coalesce(nota, '')) like 'carga_inicial_reventa_%'
),
global_cutoff as (
  select max(sort_ts) as ts
  from iniciales
),
inicial_por_cliente as (
  select distinct on (cliente_id)
    cliente_id,
    monto as saldo_inicial,
    sort_ts as cutoff_cliente
  from iniciales
  order by cliente_id, sort_ts desc, id desc
),
movimientos_posteriores as (
  select
    a.cliente_id,
    coalesce(sum(a.monto), 0) as delta
  from ajustes a
  left join inicial_por_cliente ic on ic.cliente_id = a.cliente_id
  cross join global_cutoff g
  where
    lower(coalesce(a.nota, '')) not like 'carga_inicial_reventa_%'
    and a.sort_ts > greatest(
      coalesce(g.ts, '-infinity'::timestamptz),
      coalesce(ic.cutoff_cliente, '-infinity'::timestamptz)
    )
  group by a.cliente_id
)
select
  c.nombre,
  coalesce(ic.saldo_inicial, 0) + coalesce(mp.delta, 0) as saldo_actual
from public.reventa_clientes c
left join inicial_por_cliente ic on ic.cliente_id = c.id
left join movimientos_posteriores mp on mp.cliente_id = c.id
where c.id in (
  'e379f6ed-6844-4164-99c6-d677d229f1e0', -- MARTA (esperado: 0)
  'bb29db82-80f0-40f1-8c2e-5b8033419f17'  -- MARTIN (esperado: -18480)
)
order by c.nombre;
