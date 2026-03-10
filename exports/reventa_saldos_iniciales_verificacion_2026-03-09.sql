-- Verificacion post-carga de saldos iniciales reventa
-- Marca de carga: CARGA_INICIAL_REVENTA_2026-03-09

select count(*) as ajustes_cargados,
       coalesce(sum(monto),0) as saldo_neto_total,
       count(*) filter (where monto < 0) as clientes_con_deuda,
       count(*) filter (where monto > 0) as clientes_a_favor,
       count(*) filter (where monto = 0) as clientes_al_dia
from public.reventa_pagos_ajustes
where nota = 'CARGA_INICIAL_REVENTA_2026-03-09';

select c.nombre, p.monto, p.pedido_fecha, p.alertar_en_fecha
from public.reventa_pagos_ajustes p
join public.reventa_clientes c on c.id = p.cliente_id
where p.nota = 'CARGA_INICIAL_REVENTA_2026-03-09'
order by c.nombre;
