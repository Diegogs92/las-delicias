-- Add realizado flag for reventa egresos

ALTER TABLE public.reventa_egresos
  ADD COLUMN IF NOT EXISTS egreso_realizado BOOLEAN NOT NULL DEFAULT false;

UPDATE public.reventa_egresos
SET egreso_realizado = true
WHERE monto > 0;
