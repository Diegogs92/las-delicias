-- Add destino to variedad_precios to classify Pedidos/Reventa/Salon.

ALTER TABLE public.variedad_precios
  ADD COLUMN IF NOT EXISTS destino TEXT;

UPDATE public.variedad_precios
SET destino = 'pedidos'
WHERE destino IS NULL;

ALTER TABLE public.variedad_precios
  ALTER COLUMN destino SET NOT NULL,
  ALTER COLUMN destino SET DEFAULT 'pedidos';

CREATE INDEX IF NOT EXISTS idx_variedad_precios_destino ON public.variedad_precios(destino);
