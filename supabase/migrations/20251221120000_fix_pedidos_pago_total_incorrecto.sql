-- Fix: revert pedidos marcados como pagados totalmente cuando la sena no cubre el total

begin;

-- Vista previa: pedidos a corregir
select count(*) as pedidos_a_corregir
from pedidos
where coalesce(sena, 0) < coalesce(precio_total, 0)
  and estado_pago = 'Pagado totalmente';

-- Revertir estado y limpiar datos de pago de saldo
update pedidos
set estado_pago = 'Señado',
    saldo_restante_pagado = false,
    fecha_pago_saldo = null,
    medio_pago_saldo = null
where coalesce(sena, 0) < coalesce(precio_total, 0)
  and estado_pago = 'Pagado totalmente';

commit;
