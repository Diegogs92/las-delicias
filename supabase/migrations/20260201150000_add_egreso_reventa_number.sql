-- Add sequential number for reventa egresos

CREATE SEQUENCE IF NOT EXISTS public.reventa_egreso_reventa_seq;

ALTER TABLE public.reventa_egresos
  ADD COLUMN IF NOT EXISTS egreso_reventa BIGINT;

UPDATE public.reventa_egresos
SET egreso_reventa = nextval('public.reventa_egreso_reventa_seq')
WHERE egreso_reventa IS NULL;

ALTER TABLE public.reventa_egresos
  ALTER COLUMN egreso_reventa SET DEFAULT nextval('public.reventa_egreso_reventa_seq'),
  ALTER COLUMN egreso_reventa SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reventa_egresos_egreso_reventa
  ON public.reventa_egresos(egreso_reventa);
