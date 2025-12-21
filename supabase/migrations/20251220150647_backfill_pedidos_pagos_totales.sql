-- Backfill: marcar pedidos como pagados totalmente cuando la sena cubre el total

-- Vista previa: cuantos pedidos se actualizaran
select count(*) as pedidos_a_actualizar
from pedidos
where coalesce(sena, 0) >= coalesce(precio_total, 0)
  and estado_pago <> 'Pagado totalmente';

-- Actualizar estado de pago y flag de saldo
update pedidos
set estado_pago = 'Pagado totalmente',
    saldo_restante_pagado = true
where coalesce(sena, 0) >= coalesce(precio_total, 0)
  and estado_pago <> 'Pagado totalmente';

-- Completar datos de pago de saldo usando datos de sena si estan vacios
update pedidos
set fecha_pago_saldo = coalesce(fecha_pago_saldo, fecha_pago_sena),
    medio_pago_saldo = coalesce(medio_pago_saldo, medio_pago_sena)
where coalesce(sena, 0) >= coalesce(precio_total, 0)
  and estado_pago = 'Pagado totalmente';
