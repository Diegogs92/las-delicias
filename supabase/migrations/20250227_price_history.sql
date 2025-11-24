-- Sistema de actualizacion e historial de precios
-- Date: 2025-02-27

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Precios vigentes de variedades (sandwiches)
CREATE TABLE IF NOT EXISTS public.variedad_precios (
  variedad TEXT PRIMARY KEY,
  precio INTEGER NOT NULL CHECK (precio > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Historial de cambios de precio por variedad
CREATE TABLE IF NOT EXISTS public.variedad_precios_historial (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variedad TEXT NOT NULL,
  precio INTEGER NOT NULL CHECK (precio > 0),
  cambiado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.variedad_precios_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.variedad_precios_log_historial()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.variedad_precios_historial (variedad, precio, cambiado_en)
    VALUES (NEW.variedad, NEW.precio, now());
  ELSIF NEW.precio IS DISTINCT FROM COALESCE(OLD.precio, -1) THEN
    INSERT INTO public.variedad_precios_historial (variedad, precio, cambiado_en)
    VALUES (NEW.variedad, NEW.precio, now());
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'variedad_precios_updated_at'
  ) THEN
    CREATE TRIGGER variedad_precios_updated_at
    BEFORE UPDATE ON public.variedad_precios
    FOR EACH ROW EXECUTE FUNCTION public.variedad_precios_set_updated_at();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'variedad_precios_log_historial'
  ) THEN
    CREATE TRIGGER variedad_precios_log_historial
    BEFORE INSERT OR UPDATE ON public.variedad_precios
    FOR EACH ROW EXECUTE FUNCTION public.variedad_precios_log_historial();
  END IF;
END; $$;

-- Semillas de precio base (picada mantiene precio especial)
INSERT INTO public.variedad_precios (variedad, precio) VALUES
  ('Ternera y queso', 1300),
  ('Ternera y verdura', 1300),
  ('Ternera, huevo y morrones', 1300),
  ('Jamon cocido y queso', 1300),
  ('Jamon cocido y roquefort', 1300),
  ('Jamon crudo y queso', 1300),
  ('Jamon crudo y anana', 1300),
  ('Jamon crudo y palmitos', 1300),
  ('Pollo y verdura', 1300),
  ('Pollo, huevo y morrones', 1300),
  ('Pollo, huevo y aceitunas', 1300),
  ('Roquefort y nueces', 1300),
  ('Queso, huevo y morrones', 1300),
  ('Queso, huevo y aceitunas', 1300),
  ('Queso y roquefort', 1300),
  ('Bocaditos', 1300),
  ('Picada', 17000),
  ('Surtidos', 1300),
  ('Surtidos sin verduras', 1300)
ON CONFLICT (variedad) DO UPDATE
SET precio = EXCLUDED.precio,
    updated_at = now();

-- Registrar precios vigentes en historial si no existe entrada igual
INSERT INTO public.variedad_precios_historial (variedad, precio, cambiado_en)
SELECT v.variedad, v.precio, v.updated_at
FROM public.variedad_precios v
WHERE NOT EXISTS (
  SELECT 1
  FROM public.variedad_precios_historial h
  WHERE h.variedad = v.variedad
    AND h.precio = v.precio
);

-- Historial de precios para productos de reventa
CREATE TABLE IF NOT EXISTS public.reventa_productos_historial (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id UUID NOT NULL REFERENCES public.reventa_productos(id) ON DELETE CASCADE,
  precio INTEGER NOT NULL CHECK (precio > 0),
  cambiado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.reventa_productos_log_historial()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.reventa_productos_historial (producto_id, precio, cambiado_en)
    VALUES (NEW.id, NEW.precio, now());
  ELSIF NEW.precio IS DISTINCT FROM COALESCE(OLD.precio, -1) THEN
    INSERT INTO public.reventa_productos_historial (producto_id, precio, cambiado_en)
    VALUES (NEW.id, NEW.precio, now());
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_productos_log_historial'
  ) THEN
    CREATE TRIGGER reventa_productos_log_historial
    BEFORE INSERT OR UPDATE ON public.reventa_productos
    FOR EACH ROW EXECUTE FUNCTION public.reventa_productos_log_historial();
  END IF;
END; $$;

-- Registrar precios actuales de reventa en historial si no hay entrada igual
INSERT INTO public.reventa_productos_historial (producto_id, precio, cambiado_en)
SELECT rp.id, rp.precio, rp.updated_at
FROM public.reventa_productos rp
WHERE NOT EXISTS (
  SELECT 1
  FROM public.reventa_productos_historial h
  WHERE h.producto_id = rp.id
    AND h.precio = rp.precio
);
