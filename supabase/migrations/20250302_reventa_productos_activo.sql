-- Migration: flag de actividad para reventa_productos
-- Date: 2025-03-02

ALTER TABLE public.reventa_productos
ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_reventa_productos_activo ON public.reventa_productos(activo);

UPDATE public.reventa_productos
SET activo = true
WHERE activo IS NULL;
