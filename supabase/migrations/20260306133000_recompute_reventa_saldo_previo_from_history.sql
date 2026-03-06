-- Recalcula saldo_previo de pedidos de reventa ya pagados usando historial.
-- Regla: saldo_previo = (suma de ajustes de pedidos anteriores del cliente)
--                     + (suma de ajustes manuales anteriores del cliente).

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
    (
      COALESCE((
        SELECT SUM(p2.monto_pagado - p2.total_pedido)
        FROM pedido_totales p2
        WHERE p2.cliente_id = p.cliente_id
          AND (
            p2.fecha_entrega < p.fecha_entrega
            OR (
              p2.fecha_entrega = p.fecha_entrega
              AND (
                COALESCE(p2.created_at, 'epoch'::timestamptz) < COALESCE(p.created_at, 'epoch'::timestamptz)
                OR (
                  COALESCE(p2.created_at, 'epoch'::timestamptz) = COALESCE(p.created_at, 'epoch'::timestamptz)
                  AND p2.id < p.id
                )
              )
            )
          )
      ), 0)
      +
      COALESCE((
        SELECT SUM(pa.monto)
        FROM public.reventa_pagos_ajustes pa
        WHERE pa.cliente_id = p.cliente_id
          AND pa.pedido_id IS NULL
          AND (
            pa.pedido_fecha < p.fecha_entrega
            OR (
              pa.pedido_fecha = p.fecha_entrega
              AND COALESCE(pa.created_at, 'epoch'::timestamptz) < COALESCE(p.created_at, 'epoch'::timestamptz)
            )
          )
      ), 0)
    ) AS saldo_previo_recalculado
  FROM pedido_totales p
)
UPDATE public.reventa_pedidos_dia target
SET saldo_previo = source.saldo_previo_recalculado
FROM pedido_saldos source
WHERE target.id = source.id;
