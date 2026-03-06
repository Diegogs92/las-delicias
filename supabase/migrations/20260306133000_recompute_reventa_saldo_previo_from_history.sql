-- Recalcula saldo_previo de pedidos de reventa ya pagados usando historial.
-- Regla correcta:
-- saldo_previo del pedido actual = resultado neto del pedido inmediatamente anterior
-- resultado neto anterior = monto_pagado_anterior - (total_pedido_anterior - saldo_previo_anterior)
-- Ejemplo R2885: 8000 - (8320 - 600) = 280 => saldo_previo de R2970 debe ser 280.
-- Importante: NO considera la tabla reventa_pagos_ajustes.

WITH pedido_totales AS (
  SELECT
    p.id,
    p.cliente_id,
    p.fecha_entrega,
    p.created_at,
    p.monto_pagado,
    COALESCE(items.total_items, 0) + COALESCE(promos.total_promos, 0) AS total_pedido
  FROM public.reventa_pedidos_dia p
  LEFT JOIN (
    SELECT
      i.pedido_id,
      SUM(COALESCE(i.cantidad, 0) * COALESCE(rp.precio, 0)) AS total_items
    FROM public.reventa_pedido_items i
    LEFT JOIN public.reventa_productos rp ON rp.id = i.producto_id
    GROUP BY i.pedido_id
  ) items ON items.pedido_id = p.id
  LEFT JOIN (
    SELECT
      pp.pedido_id,
      SUM(COALESCE(pp.cantidad, 0) * COALESCE(pr.precio, 0)) AS total_promos
    FROM public.reventa_pedido_promociones pp
    LEFT JOIN public.promociones pr ON pr.id = pp.promocion_id
    GROUP BY pp.pedido_id
  ) promos ON promos.pedido_id = p.id
  WHERE p.monto_pagado IS NOT NULL
),
pedido_saldos AS (
  SELECT
    p.id,
    p.cliente_id,
    p.fecha_entrega,
    p.created_at,
    COALESCE(
      LAG(
        p.monto_pagado - (p.total_pedido - COALESCE(previo.saldo_previo, 0))
      ) OVER (
        PARTITION BY p.cliente_id
        ORDER BY
          p.fecha_entrega,
          COALESCE(p.created_at, 'epoch'::timestamptz),
          p.id
      ),
      0
    ) AS saldo_previo_recalculado
  FROM pedido_totales p
  LEFT JOIN public.reventa_pedidos_dia previo ON previo.id = p.id
)
UPDATE public.reventa_pedidos_dia target
SET saldo_previo = source.saldo_previo_recalculado
FROM pedido_saldos source
WHERE target.id = source.id;
