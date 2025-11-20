-- Migration: add reventa_productos table (catalogo para revendedores)
-- Date: 2025-02-21

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.reventa_productos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  precio INTEGER NOT NULL CHECK (precio > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_nombre ON public.reventa_productos(nombre);

CREATE OR REPLACE FUNCTION public.reventa_productos_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_productos_updated_at'
  ) THEN
    CREATE TRIGGER reventa_productos_updated_at
    BEFORE UPDATE ON public.reventa_productos
    FOR EACH ROW EXECUTE FUNCTION public.reventa_productos_set_updated_at();
  END IF;
END; $$;

INSERT INTO public.reventa_productos (nombre, precio) VALUES
  ('FRANCES', 1850),
  ('SANGUCHERO', 1850),
  ('PAN NEGRO', 1850),
  ('ALEMAN', 1850),
  ('MIGNON', 1850),
  ('TORTILLAS', 200),
  ('FACTURAS', 340),
  ('PROMO FACTURAS', 3400),
  ('VIENA / HAMBURGUESA', 1050),
  ('PROMO VIENA / HAMBURGUESA', 10500),
  ('PROMO LACTAL', 8200),
  ('PROMO MASAS', 8200),
  ('PROMO SEMOLADAS/GRISINES', 5500),
  ('RESCOLDOS', 1850),
  ('FACTURAS CON DULCE DE LECHE', 400),
  ('PORTEÑO', 1850),
  ('INTEGRAL', 2400),
  ('LACTAL', 2250),
  ('PREPIZZAS', 1200),
  ('PIZZETAS', 1200),
  ('HOJALDRADA', 1850),
  ('MASA GRANDE', 1850),
  ('ARABE', 1200),
  ('PAN DULCE X KG', 5600),
  ('DONA', 640),
  ('ROSQUETES', 560),
  ('TOSTADAS', 1200),
  ('MIGA', 4000),
  ('PAN RALLADO X KG', 1850)
ON CONFLICT (nombre) DO UPDATE
SET precio = EXCLUDED.precio,
    updated_at = now();
