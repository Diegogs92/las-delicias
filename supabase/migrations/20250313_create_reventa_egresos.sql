-- Migration: egresos diarios de reventa
-- Date: 2025-03-13

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.reventa_egresos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  concepto TEXT NOT NULL,
  monto NUMERIC(12, 2) NOT NULL CHECK (monto >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (concepto IN ('Insumos Casa Central', 'Insumos Cantina', 'Otros egresos'))
);

CREATE INDEX IF NOT EXISTS idx_reventa_egresos_fecha ON public.reventa_egresos(fecha);

ALTER TABLE public.reventa_egresos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reventa_egresos' AND policyname = 'Allow anon all reventa_egresos'
  ) THEN
    CREATE POLICY "Allow anon all reventa_egresos" ON public.reventa_egresos
    FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

