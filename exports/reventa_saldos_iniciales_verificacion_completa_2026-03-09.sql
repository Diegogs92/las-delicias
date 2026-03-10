-- Verificacion completa de saldos iniciales (TODOS los clientes)
-- Fuente esperada: exports/reventa_saldos_iniciales_import_db_2026-03-09.csv

drop table if exists tmp_reventa_expected;
drop table if exists tmp_reventa_actual_inicial;
drop table if exists tmp_reventa_comparacion;

create temporary table tmp_reventa_expected as
with expected_raw as (
  select * from (values
    ('7b481bea-e438-44eb-8d97-121dad4deee3', 0),
    ('268dd572-46b2-43fb-87aa-72f4626a3521', 0),
    ('46e31255-b4ef-41dc-8129-450bd23d86c9', -1440),
    ('801a10ca-d4b2-426e-a267-7c1c43c1f3c9', 0),
    ('10a89928-b2d3-4eab-b0f1-35683a82c349', 0),
    ('34ad03e0-e1c1-49bc-b5c5-d8c8481b8123', 0),
    ('edf06b2d-13f4-40f5-98d0-ad5afc4cd75b', 0),
    ('f59a3851-ecbc-47a7-a4dd-96fd2e11c8fa', 0),
    ('68c7125b-fb24-492f-97bf-a3ccdde4310b', 0),
    ('ee3743a4-eebc-4b1d-8a2d-b74215d93e13', 0),
    ('977c8571-4e8b-4587-a357-c76023a364a3', -159280),
    ('20085406-3c7b-416a-af71-67b6feba9e68', -26480),
    ('a6bf60a8-2415-4898-a566-4e0a59bab22b', 0),
    ('d6803d45-8016-4df3-b2ac-a270db695951', 0),
    ('2144eda1-15cf-4e4d-bcdf-9f823a9c3cf4', 0),
    ('98dae2fd-9447-422a-a318-4dc851e34421', 0),
    ('345c59b2-ba49-4460-b4e1-e29fedb8dec3', -31400),
    ('49dd92f1-356b-4d48-bfae-86f05422ee59', 0),
    ('499cc855-1182-4441-9343-f26d288376b5', -12320),
    ('87640c15-2f5a-402d-9c8a-b4c0429654fd', 0),
    ('871f1218-cc38-43b5-b308-4337a91343dd', 0),
    ('0253b86c-0ebc-4244-a822-191d01315781', -30400),
    ('65f5632c-6921-49fa-b1f5-211298c289f0', 0),
    ('5103dfd4-353d-4603-8b65-7560634ebcd8', 100),
    ('b43dafd5-ef23-47bf-8850-c99bd4137197', 0),
    ('b5e90a6e-a6b2-4e78-beb2-2fb386ea11bb', 0),
    ('9540db74-3733-43b5-bff5-81623ea7d505', -6200),
    ('4d31a890-fcba-4fc0-b296-4182227d23f2', 0),
    ('301f1b17-13b5-4d23-bb61-4ac37af52491', 0),
    ('f7239398-289f-458b-b0b9-376a5a6f3b21', 0),
    ('5ea62da8-2f6d-44f6-bb06-20dd05449727', -11660),
    ('5dd0b0be-672f-48cc-b9d9-44db28350dff', 0),
    ('b7ab5615-8eeb-48c0-8d58-b478fd092b70', -1200),
    ('7e4bac5b-c72a-448d-b393-652583a319be', 0),
    ('d8d86a04-6186-4fcd-8405-2aefa39dcb40', 0),
    ('e775376d-1038-434a-b9e4-f60b8ecee9ce', 0),
    ('d171256a-b9db-4a84-8dc1-4e3e5e2711a9', -314010),
    ('8bbd3ea2-06fb-4b96-b2b1-e3cf5f7f940e', 0),
    ('7f44e8b7-9a54-4b9a-82ef-10aaadf4dc62', 0),
    ('bf7f73f6-ba6d-4c5b-bcd1-bcd57592a7fd', 0),
    ('ec5d692a-bc52-4ccf-b124-7048c8a11d78', 0),
    ('05366ce9-2136-42a8-a9dc-510edea6f8e5', 0),
    ('08122c3e-b772-462c-8406-c5bcd16c74ad', -1840),
    ('445a4abe-04aa-49dd-873f-17c1ade774b2', -56160),
    ('e576e35c-7a79-4857-a444-2754aa6f064c', 0),
    ('35faef57-607d-4385-892e-37c47effc280', 0),
    ('dec899c4-2be3-40dd-9d0f-70b2e705459f', 0),
    ('e41e4f84-6bfd-44ba-8433-20a05456473b', 0),
    ('9b26975d-e40b-4cb9-9fe8-062819f7cb1b', -37900),
    ('3800b890-0f9f-4fbf-bfac-8957ede3b1a0', 0),
    ('2381ea18-13d5-4f29-89d4-d91b6b45ec94', -13080),
    ('67a98f78-83f7-4703-99ee-86bd13f50151', 0),
    ('bd58f9c2-a4a0-45d9-86f6-673ae10c96a7', 0),
    ('e379f6ed-6844-4164-99c6-d677d229f1e0', 0),
    ('bb29db82-80f0-40f1-8c2e-5b8033419f17', -18480),
    ('63bcbfa4-ea6c-410e-b956-14d913cc2934', -8240),
    ('e1182445-4d44-4712-9a34-49f53f278775', 0),
    ('639d5718-fb9e-4158-ab7c-4654cb3d02f4', 0),
    ('57b56172-f399-4d21-a7b5-d3d7c28acb7c', 0),
    ('7b44f03e-a642-465f-8863-43f4d6313531', -4700),
    ('1390d477-3614-4a40-ad6c-3b988754169d', 0),
    ('723caae0-fc17-4cb2-9212-f8e2e61a434b', 0),
    ('779237e0-1a78-43c5-8a3e-2521c4266f93', -160),
    ('c727735f-00c2-49dc-8160-29d1964a3f51', 0),
    ('08bc569e-50d0-4e41-a30e-86d81022ed6d', 0),
    ('2ecd716a-54a5-4c19-9bd2-4f9cc6e5ade9', 0),
    ('637a114b-4b98-462c-a4ba-5d288f63d160', -3120),
    ('71c87316-52b7-4731-8696-c8f0ecd9cde3', -826790),
    ('2f9f4944-7c81-48b0-95b4-7b6e0c3001cc', 0),
    ('e6f4bb66-c8e7-4c14-bc96-7384f154df5a', 0),
    ('3ace5f2a-bbb2-4134-bfc2-126b3b467b53', 0),
    ('bd77e880-5ccd-4541-91f0-5bbfc42adaec', -19740),
    ('3b5a8f23-9288-4ccb-998e-44812e587228', -24280),
    ('ac96ab83-37c7-45d8-8f00-62354db4d345', 0),
    ('b3f5e999-fc6e-4aa5-9e4a-eead20a86d0c', -4720),
    ('dfc23c6a-1ca6-4058-81dc-78b19befcb06', 0),
    ('302a4c6b-8627-44ae-8853-a551ad5afba0', -350),
    ('c3e2234f-5ef3-48ff-a767-3aefbd61fd0e', 0),
    ('0bb16460-8720-4108-b438-8061687a8059', -9240),
    ('f2612366-519a-472c-9822-47ece3629b73', 0),
    ('96122e1e-f9d0-4679-8348-1f790126fe6d', 0),
    ('4763e5a5-3a05-4017-ba57-60840d64c04c', 0)
  ) as t(cliente_id, monto_esperado)
)
select
  cliente_id::uuid as cliente_id,
  monto_esperado
from expected_raw;

create temporary table tmp_reventa_actual_inicial as
select
  p.cliente_id,
  count(*) as filas_iniciales,
  (array_agg(p.monto order by p.created_at desc nulls last, p.id desc))[1] as monto_actual,
  string_agg(distinct coalesce(p.nota, ''), ' | ') as notas
from public.reventa_pagos_ajustes p
where
  lower(coalesce(p.nota, '')) like 'carga_inicial_reventa_%'
  or lower(coalesce(p.nota, '')) like 'corte inicial reventa%'
group by p.cliente_id;

create temporary table tmp_reventa_comparacion as
select
  e.cliente_id,
  e.monto_esperado,
  a.monto_actual,
  coalesce(a.filas_iniciales, 0) as filas_iniciales,
  a.notas,
  case
    when a.cliente_id is null then 'FALTA_INICIAL'
    when a.filas_iniciales > 1 then 'DUPLICADO_INICIAL'
    when coalesce(a.monto_actual, 0) <> e.monto_esperado then 'MONTO_DISTINTO'
    else 'OK'
  end as estado
from tmp_reventa_expected e
left join tmp_reventa_actual_inicial a on a.cliente_id = e.cliente_id;

-- 1) Resumen general
select
  estado,
  count(*) as cantidad_clientes
from tmp_reventa_comparacion
group by estado
order by estado;

-- 2) Detalle de clientes con problema (si devuelve 0 filas, esta todo bien)
select
  c.nombre,
  cmp.cliente_id,
  cmp.estado,
  cmp.monto_esperado,
  cmp.monto_actual,
  cmp.filas_iniciales,
  cmp.notas
from tmp_reventa_comparacion cmp
left join public.reventa_clientes c on c.id = cmp.cliente_id
where cmp.estado <> 'OK'
order by c.nombre nulls last, cmp.cliente_id;

-- 3) Lista completa (todos los clientes)
select
  c.nombre,
  cmp.cliente_id,
  cmp.estado,
  cmp.monto_esperado,
  cmp.monto_actual,
  cmp.filas_iniciales
from tmp_reventa_comparacion cmp
left join public.reventa_clientes c on c.id = cmp.cliente_id
order by c.nombre nulls last, cmp.cliente_id;

-- 4) Filas iniciales "extra" en DB que no existen en el CSV esperado
select
  c.nombre,
  a.cliente_id,
  a.filas_iniciales,
  a.monto_actual,
  a.notas
from tmp_reventa_actual_inicial a
left join tmp_reventa_expected e on e.cliente_id = a.cliente_id
left join public.reventa_clientes c on c.id = a.cliente_id
where e.cliente_id is null
order by c.nombre nulls last, a.cliente_id;
