-- Allow reventa templates per day of week.

ALTER TABLE public.reventa_plantillas
  ADD COLUMN IF NOT EXISTS day_of_week smallint NOT NULL DEFAULT 0;

ALTER TABLE public.reventa_plantillas
  DROP CONSTRAINT IF EXISTS reventa_plantillas_cliente_id_key;

ALTER TABLE public.reventa_plantillas
  ADD CONSTRAINT reventa_plantillas_cliente_id_day_key UNIQUE (cliente_id, day_of_week);

CREATE INDEX IF NOT EXISTS idx_reventa_plantillas_cliente_day
  ON public.reventa_plantillas (cliente_id, day_of_week);
