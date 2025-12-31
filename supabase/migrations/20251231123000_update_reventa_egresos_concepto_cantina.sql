-- Migration: usar Insumos Cantina en egresos
-- Date: 2025-12-31

ALTER TABLE public.reventa_egresos
  DROP CONSTRAINT IF EXISTS reventa_egresos_concepto_check;

UPDATE public.reventa_egresos
SET concepto = 'Insumos Cantina'
WHERE concepto = 'Insumos Reventa';

ALTER TABLE public.reventa_egresos
  ADD CONSTRAINT reventa_egresos_concepto_check
  CHECK (concepto IN ('Insumos Casa Central', 'Insumos Cantina', 'Otros egresos'));
