-- Add unidad for promociones
ALTER TABLE public.promociones
  ADD COLUMN IF NOT EXISTS unidad text NOT NULL DEFAULT 'un';
