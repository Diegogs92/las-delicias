-- Migration: cadetes de reventa + tracking en entregas/egresos
-- Date: 2025-12-22

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.reventa_cadetes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (nombre)
);

CREATE OR REPLACE FUNCTION public.reventa_cadetes_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_cadetes_updated_at'
  ) THEN
    CREATE TRIGGER reventa_cadetes_updated_at
    BEFORE UPDATE ON public.reventa_cadetes
    FOR EACH ROW EXECUTE FUNCTION public.reventa_cadetes_set_updated_at();
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_cadetes_nombre ON public.reventa_cadetes(nombre);

ALTER TABLE public.reventa_cadetes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reventa_cadetes' AND policyname = 'Allow anon all reventa_cadetes'
  ) THEN
    CREATE POLICY "Allow anon all reventa_cadetes" ON public.reventa_cadetes
    FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

ALTER TABLE public.reventa_pedidos_dia
  ADD COLUMN IF NOT EXISTS cadete_id UUID REFERENCES public.reventa_cadetes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_cadete ON public.reventa_pedidos_dia(cadete_id);

ALTER TABLE public.reventa_egresos
  ADD COLUMN IF NOT EXISTS cadete_id UUID REFERENCES public.reventa_cadetes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reventa_egresos_cadete ON public.reventa_egresos(cadete_id);

ALTER TABLE public.reventa_egresos
  DROP CONSTRAINT IF EXISTS reventa_egresos_concepto_check;

-- Normalizar concepto de egresos
UPDATE public.reventa_egresos
SET concepto = 'Insumos Reventa'
WHERE concepto = 'Insumos Cantina';

ALTER TABLE public.reventa_egresos
  ADD CONSTRAINT reventa_egresos_concepto_check
  CHECK (concepto IN ('Insumos Casa Central', 'Insumos Reventa', 'Otros egresos'));
