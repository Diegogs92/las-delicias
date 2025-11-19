-- Migration: add reventa_clientes table (reventa only names)
-- Date: 2025-02-11 (recreada)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.reventa_clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reventa_clientes_nombre ON public.reventa_clientes(nombre);

CREATE OR REPLACE FUNCTION public.reventa_clientes_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Crear trigger solo si no existe (idempotente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_clientes_updated_at'
  ) THEN
    CREATE TRIGGER reventa_clientes_updated_at
    BEFORE UPDATE ON public.reventa_clientes
    FOR EACH ROW EXECUTE FUNCTION public.reventa_clientes_set_updated_at();
  END IF;
END;$$;

INSERT INTO public.reventa_clientes (nombre) VALUES
  ('ABREGU'),
  ('ABRIL'),
  ('AGUILERA'),
  ('ALEJANDRA'),
  ('ANA'),
  ('AREVALO'),
  ('ARGAÑARAZ'),
  ('AURELIA'),
  ('BARRIONUEVO'),
  ('BELEN'),
  ('BERCOVICH'),
  ('BERTA'),
  ('BULNES'),
  ('CARLOS GONZALEZ'),
  ('CAROLINA'),
  ('CESPEDES'),
  ('CHEO'),
  ('CHUMBA'),
  ('CLAUDIO GONZALEZ'),
  ('COSMAN'),
  ('DAMIAN SUAREZ'),
  ('DIMANO'),
  ('ELIAS'),
  ('ELIO'),
  ('EMANUEL'),
  ('ESTELA'),
  ('FABIAN'),
  ('FATIMA'),
  ('FEDERICO'),
  ('FIDEL'),
  ('FIGUEROA'),
  ('FLOR'),
  ('FLORESTA'),
  ('FREDY'),
  ('FREDY COLEGIO'),
  ('GABRIEL'),
  ('GUERRERO'),
  ('HECTOR'),
  ('HERRERA'),
  ('IVANNA'),
  ('JOAQUIN'),
  ('JOSE'),
  ('KIKE'),
  ('KONGO'),
  ('LA NONA'),
  ('LA SANTA FE'),
  ('LAZO'),
  ('LUCAS'),
  ('LUIS GOMEZ'),
  ('LUIS JIMENEZ'),
  ('LUZ MONTENEGRO'),
  ('MARINO'),
  ('MARTIN'),
  ('MERLETI'),
  ('MIGUEL ASUNCION'),
  ('MIGUEL CRISOSTOMO'),
  ('MOLINA'),
  ('MONACO'),
  ('MONTENEGRO'),
  ('MORAN'),
  ('NAZUR'),
  ('NURI'),
  ('OESTE'),
  ('PATRICIA'),
  ('PAULA'),
  ('PICHY'),
  ('RIVERO'),
  ('ROJAS'),
  ('ROSA'),
  ('SABRA'),
  ('SANTIAGO'),
  ('SARLO'),
  ('SEBASTIAN'),
  ('VALERIA ORELLANA'),
  ('VERONICA'),
  ('VISA'),
  ('VISA HNO'),
  ('ZABALZA'),
  ('ZELAYA')
ON CONFLICT (nombre) DO NOTHING;