begin;

-- MARTA: debe quedar al dia (0)
update public.reventa_pagos_ajustes
set monto = 0
where cliente_id = 'e379f6ed-6844-4164-99c6-d677d229f1e0'
  and (
    nota like 'CARGA_INICIAL_REVENTA_2026-03-09%'
    or lower(coalesce(nota, '')) like 'corte inicial reventa%'
  );

-- MARTIN: debe quedar con deuda de 18480
with martin_update as (
  update public.reventa_pagos_ajustes
  set monto = -18480
  where cliente_id = 'bb29db82-80f0-40f1-8c2e-5b8033419f17'
    and (
      nota like 'CARGA_INICIAL_REVENTA_2026-03-09%'
      or lower(coalesce(nota, '')) like 'corte inicial reventa%'
    )
  returning id
)
insert into public.reventa_pagos_ajustes (
  cliente_id,
  pedido_fecha,
  alertar_en_fecha,
  monto,
  nota
)
select
  'bb29db82-80f0-40f1-8c2e-5b8033419f17',
  date '2026-03-09',
  date '2026-03-09',
  -18480,
  'CARGA_INICIAL_REVENTA_2026-03-09'
where not exists (select 1 from martin_update);

commit;
