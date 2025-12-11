-- Agrega categoria a las variedades para poder agruparlas en formularios
-- Date: 2025-03-11

ALTER TABLE public.variedad_precios
ADD COLUMN IF NOT EXISTS categoria TEXT;

UPDATE public.variedad_precios
SET categoria = CASE
  WHEN variedad = 'Bocaditos' THEN 'Bocaditos'
  WHEN variedad = 'Picada' THEN 'Picadas'
  ELSE 'Sandwiches'
END
WHERE categoria IS NULL;

ALTER TABLE public.variedad_precios
ALTER COLUMN categoria SET NOT NULL,
ALTER COLUMN categoria SET DEFAULT 'Sandwiches';

CREATE INDEX IF NOT EXISTS idx_variedad_precios_categoria ON public.variedad_precios(categoria);
