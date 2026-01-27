-- Add detalle JSONB for promociones (surtidas vs detalle por tipo)
ALTER TABLE public.promociones
  ADD COLUMN IF NOT EXISTS detalle jsonb;
