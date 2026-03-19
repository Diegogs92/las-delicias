BEGIN;

CREATE TABLE IF NOT EXISTS public.tienda_virtual_presentaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id UUID NOT NULL REFERENCES public.reventa_productos_salon(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  cantidad NUMERIC(10,3),
  unidad_medida TEXT,
  precio INTEGER NOT NULL CHECK (precio >= 0),
  activo BOOLEAN NOT NULL DEFAULT true,
  orden INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tienda_virtual_presentaciones_producto_id
  ON public.tienda_virtual_presentaciones (producto_id);

CREATE INDEX IF NOT EXISTS idx_tienda_virtual_presentaciones_activo
  ON public.tienda_virtual_presentaciones (activo);

ALTER TABLE public.tienda_virtual_presentaciones ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon select tienda_virtual_presentaciones"
  ON public.tienda_virtual_presentaciones FOR SELECT USING (true);

CREATE POLICY "Allow anon insert tienda_virtual_presentaciones"
  ON public.tienda_virtual_presentaciones FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow anon update tienda_virtual_presentaciones"
  ON public.tienda_virtual_presentaciones FOR UPDATE USING (true);

CREATE POLICY "Allow anon delete tienda_virtual_presentaciones"
  ON public.tienda_virtual_presentaciones FOR DELETE USING (true);

CREATE OR REPLACE FUNCTION public.tienda_virtual_presentaciones_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER tienda_virtual_presentaciones_updated_at
  BEFORE UPDATE ON public.tienda_virtual_presentaciones
  FOR EACH ROW EXECUTE FUNCTION public.tienda_virtual_presentaciones_set_updated_at();

COMMIT;
