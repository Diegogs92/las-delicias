-- Allow daily salon orders while keeping monthly payments.

ALTER TABLE public.reventa_pedidos_salon
  ADD COLUMN IF NOT EXISTS fecha date;

UPDATE public.reventa_pedidos_salon
SET fecha = mes
WHERE fecha IS NULL;

ALTER TABLE public.reventa_pedidos_salon
  ALTER COLUMN fecha SET NOT NULL;

ALTER TABLE public.reventa_pedidos_salon
  DROP CONSTRAINT IF EXISTS reventa_pedidos_salon_salon_cliente_id_mes_key;

ALTER TABLE public.reventa_pedidos_salon
  ADD CONSTRAINT reventa_pedidos_salon_salon_cliente_id_fecha_key UNIQUE (salon_cliente_id, fecha);

CREATE INDEX IF NOT EXISTS reventa_pedidos_salon_fecha_idx
  ON public.reventa_pedidos_salon (fecha);
