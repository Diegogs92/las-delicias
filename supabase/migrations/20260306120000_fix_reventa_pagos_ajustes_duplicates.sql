-- Evita duplicados de ajustes automaticos por pedido en reventa.
-- Si existen duplicados historicos, conserva el mas reciente por pedido_id.

WITH ranked AS (
  SELECT
    id,
    pedido_id,
    ROW_NUMBER() OVER (
      PARTITION BY pedido_id
      ORDER BY created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.reventa_pagos_ajustes
  WHERE pedido_id IS NOT NULL
)
DELETE FROM public.reventa_pagos_ajustes pa
USING ranked r
WHERE pa.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reventa_pagos_ajustes_pedido_unique
  ON public.reventa_pagos_ajustes (pedido_id)
  WHERE pedido_id IS NOT NULL;
