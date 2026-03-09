begin;
-- Script AUTONOMO: no depende de tablas temporales.
-- Completa con saldo inicial 0 solo a clientes que:
-- 1) no tienen ninguna fila inicial cargada
-- 2) no estan en la lista de clientes con saldo inicial no-cero esperado
with nonzero_expected as (
  select * from (values
    ('46e31255-b4ef-41dc-8129-450bd23d86c9'::uuid),
    ('977c8571-4e8b-4587-a357-c76023a364a3'::uuid),
    ('20085406-3c7b-416a-af71-67b6feba9e68'::uuid),
    ('345c59b2-ba49-4460-b4e1-e29fedb8dec3'::uuid),
    ('499cc855-1182-4441-9343-f26d288376b5'::uuid),
    ('0253b86c-0ebc-4244-a822-191d01315781'::uuid),
    ('5103dfd4-353d-4603-8b65-7560634ebcd8'::uuid),
    ('9540db74-3733-43b5-bff5-81623ea7d505'::uuid),
    ('5ea62da8-2f6d-44f6-bb06-20dd05449727'::uuid),
    ('b7ab5615-8eeb-48c0-8d58-b478fd092b70'::uuid),
    ('d171256a-b9db-4a84-8dc1-4e3e5e2711a9'::uuid),
    ('08122c3e-b772-462c-8406-c5bcd16c74ad'::uuid),
    ('445a4abe-04aa-49dd-873f-17c1ade774b2'::uuid),
    ('9b26975d-e40b-4cb9-9fe8-062819f7cb1b'::uuid),
    ('2381ea18-13d5-4f29-89d4-d91b6b45ec94'::uuid),
    ('bb29db82-80f0-40f1-8c2e-5b8033419f17'::uuid),
    ('63bcbfa4-ea6c-410e-b956-14d913cc2934'::uuid),
    ('7b44f03e-a642-465f-8863-43f4d6313531'::uuid),
    ('779237e0-1a78-43c5-8a3e-2521c4266f93'::uuid),
    ('637a114b-4b98-462c-a4ba-5d288f63d160'::uuid),
    ('71c87316-52b7-4731-8696-c8f0ecd9cde3'::uuid),
    ('bd77e880-5ccd-4541-91f0-5bbfc42adaec'::uuid),
    ('3b5a8f23-9288-4ccb-998e-44812e587228'::uuid),
    ('b3f5e999-fc6e-4aa5-9e4a-eead20a86d0c'::uuid),
    ('302a4c6b-8627-44ae-8853-a551ad5afba0'::uuid),
    ('0bb16460-8720-4108-b438-8061687a8059'::uuid)
  ) as t(cliente_id)
),
iniciales_existentes as (
  select distinct p.cliente_id
  from public.reventa_pagos_ajustes p
  where
    lower(coalesce(p.nota, '')) like 'carga_inicial_reventa_%'
    or lower(coalesce(p.nota, '')) like 'corte inicial reventa%'
),
clientes_sin_inicial as (
  select c.id as cliente_id
  from public.reventa_clientes c
  left join iniciales_existentes i on i.cliente_id = c.id
  where i.cliente_id is null
),
faltantes_cero as (
  select csi.cliente_id
  from clientes_sin_inicial csi
  left join nonzero_expected nz on nz.cliente_id = csi.cliente_id
  where nz.cliente_id is null
),
insertados as (
  insert into public.reventa_pagos_ajustes (
    cliente_id,
    pedido_fecha,
    alertar_en_fecha,
    monto,
    nota
  )
  select
    fc.cliente_id,
    date '2026-03-09' as pedido_fecha,
    date '2026-03-09' as alertar_en_fecha,
    0 as monto,
    'CARGA_INICIAL_REVENTA_2026-03-09' as nota
  from faltantes_cero fc
  returning cliente_id
)
select count(*) as filas_insertadas
from insertados;
-- Control: clientes sin inicial que NO se insertaron por ser no-cero esperados
with nonzero_expected as (
  select * from (values
    ('46e31255-b4ef-41dc-8129-450bd23d86c9'::uuid),
    ('977c8571-4e8b-4587-a357-c76023a364a3'::uuid),
    ('20085406-3c7b-416a-af71-67b6feba9e68'::uuid),
    ('345c59b2-ba49-4460-b4e1-e29fedb8dec3'::uuid),
    ('499cc855-1182-4441-9343-f26d288376b5'::uuid),
    ('0253b86c-0ebc-4244-a822-191d01315781'::uuid),
    ('5103dfd4-353d-4603-8b65-7560634ebcd8'::uuid),
    ('9540db74-3733-43b5-bff5-81623ea7d505'::uuid),
    ('5ea62da8-2f6d-44f6-bb06-20dd05449727'::uuid),
    ('b7ab5615-8eeb-48c0-8d58-b478fd092b70'::uuid),
    ('d171256a-b9db-4a84-8dc1-4e3e5e2711a9'::uuid),
    ('08122c3e-b772-462c-8406-c5bcd16c74ad'::uuid),
    ('445a4abe-04aa-49dd-873f-17c1ade774b2'::uuid),
    ('9b26975d-e40b-4cb9-9fe8-062819f7cb1b'::uuid),
    ('2381ea18-13d5-4f29-89d4-d91b6b45ec94'::uuid),
    ('bb29db82-80f0-40f1-8c2e-5b8033419f17'::uuid),
    ('63bcbfa4-ea6c-410e-b956-14d913cc2934'::uuid),
    ('7b44f03e-a642-465f-8863-43f4d6313531'::uuid),
    ('779237e0-1a78-43c5-8a3e-2521c4266f93'::uuid),
    ('637a114b-4b98-462c-a4ba-5d288f63d160'::uuid),
    ('71c87316-52b7-4731-8696-c8f0ecd9cde3'::uuid),
    ('bd77e880-5ccd-4541-91f0-5bbfc42adaec'::uuid),
    ('3b5a8f23-9288-4ccb-998e-44812e587228'::uuid),
    ('b3f5e999-fc6e-4aa5-9e4a-eead20a86d0c'::uuid),
    ('302a4c6b-8627-44ae-8853-a551ad5afba0'::uuid),
    ('0bb16460-8720-4108-b438-8061687a8059'::uuid)
  ) as t(cliente_id)
),
iniciales_existentes as (
  select distinct p.cliente_id
  from public.reventa_pagos_ajustes p
  where
    lower(coalesce(p.nota, '')) like 'carga_inicial_reventa_%'
    or lower(coalesce(p.nota, '')) like 'corte inicial reventa%'
),
clientes_sin_inicial as (
  select c.id as cliente_id
  from public.reventa_clientes c
  left join iniciales_existentes i on i.cliente_id = c.id
  where i.cliente_id is null
)
select
  c.nombre,
  csi.cliente_id
from clientes_sin_inicial csi
join nonzero_expected nz on nz.cliente_id = csi.cliente_id
left join public.reventa_clientes c on c.id = csi.cliente_id
order by c.nombre nulls last, csi.cliente_id;
commit;
