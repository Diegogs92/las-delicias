-- Crear catÃ¡logo de precios para empleados (mercaderÃ­a) con historial

BEGIN;

CREATE TABLE IF NOT EXISTS public.reventa_productos_empleados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  precio INTEGER NOT NULL CHECK (precio > 0),
  categoria TEXT,
  permite_gr BOOLEAN NOT NULL DEFAULT false,
  permite_kg BOOLEAN NOT NULL DEFAULT false,
  permite_un BOOLEAN NOT NULL DEFAULT false,
  permite_paq BOOLEAN NOT NULL DEFAULT false,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_empleados_nombre
  ON public.reventa_productos_empleados(nombre);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_empleados_categoria
  ON public.reventa_productos_empleados(categoria);

ALTER TABLE public.reventa_productos_empleados ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_productos_empleados'
  ) THEN
    DROP POLICY "Allow anon select reventa_productos_empleados" ON public.reventa_productos_empleados;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_productos_empleados'
  ) THEN
    DROP POLICY "Allow anon insert reventa_productos_empleados" ON public.reventa_productos_empleados;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_productos_empleados'
  ) THEN
    DROP POLICY "Allow anon update reventa_productos_empleados" ON public.reventa_productos_empleados;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_productos_empleados'
  ) THEN
    DROP POLICY "Allow anon delete reventa_productos_empleados" ON public.reventa_productos_empleados;
  END IF;
END; $$;

CREATE POLICY "Allow anon select reventa_productos_empleados" ON public.reventa_productos_empleados
  FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_productos_empleados" ON public.reventa_productos_empleados
  FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_productos_empleados" ON public.reventa_productos_empleados
  FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_productos_empleados" ON public.reventa_productos_empleados
  FOR DELETE USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_productos_empleados_updated_at'
  ) THEN
    CREATE TRIGGER reventa_productos_empleados_updated_at
    BEFORE UPDATE ON public.reventa_productos_empleados
    FOR EACH ROW EXECUTE FUNCTION public.reventa_productos_set_updated_at();
  END IF;
END; $$;

CREATE TABLE IF NOT EXISTS public.reventa_productos_empleados_historial (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id UUID NOT NULL REFERENCES public.reventa_productos_empleados(id) ON DELETE CASCADE,
  precio INTEGER NOT NULL CHECK (precio > 0),
  cambiado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_empleados_historial_producto
  ON public.reventa_productos_empleados_historial(producto_id);

CREATE OR REPLACE FUNCTION public.reventa_productos_empleados_log_historial()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.reventa_productos_empleados_historial (producto_id, precio, cambiado_en)
  VALUES (NEW.id, NEW.precio, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_productos_empleados_log_historial'
  ) THEN
    DROP TRIGGER reventa_productos_empleados_log_historial ON public.reventa_productos_empleados;
  END IF;
END; $$;

CREATE TRIGGER reventa_productos_empleados_log_historial
AFTER INSERT OR UPDATE ON public.reventa_productos_empleados
FOR EACH ROW EXECUTE FUNCTION public.reventa_productos_empleados_log_historial();

ALTER TABLE public.reventa_productos_empleados_historial ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_productos_empleados_historial'
  ) THEN
    DROP POLICY "Allow anon select reventa_productos_empleados_historial" ON public.reventa_productos_empleados_historial;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_productos_empleados_historial'
  ) THEN
    DROP POLICY "Allow anon insert reventa_productos_empleados_historial" ON public.reventa_productos_empleados_historial;
  END IF;
END; $$;

CREATE POLICY "Allow anon select reventa_productos_empleados_historial" ON public.reventa_productos_empleados_historial
  FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_productos_empleados_historial" ON public.reventa_productos_empleados_historial
  FOR INSERT WITH CHECK (true);

COMMIT;
