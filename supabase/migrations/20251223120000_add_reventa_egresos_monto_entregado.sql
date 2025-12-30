-- Migration: monto entregado en egresos de reventa
-- Date: 2025-12-23

ALTER TABLE public.reventa_egresos
  ADD COLUMN IF NOT EXISTS monto_entregado NUMERIC(12, 2);

UPDATE public.reventa_egresos
SET monto_entregado = monto
WHERE monto_entregado IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'reventa_egresos'
      AND column_name = 'monto_entregado'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_egresos_monto_entregado_check'
      AND conrelid = 'public.reventa_egresos'::regclass
  ) THEN
    ALTER TABLE public.reventa_egresos
      ADD CONSTRAINT reventa_egresos_monto_entregado_check
      CHECK (monto_entregado IS NULL OR monto_entregado >= 0);
  END IF;
END $$;
