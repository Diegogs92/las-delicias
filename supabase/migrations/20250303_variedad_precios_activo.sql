-- Migration: flag de actividad para variedad_precios
-- Date: 2025-03-03

ALTER TABLE public.variedad_precios
ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_variedad_precios_activo ON public.variedad_precios(activo);

UPDATE public.variedad_precios
SET activo = true
WHERE activo IS NULL;
