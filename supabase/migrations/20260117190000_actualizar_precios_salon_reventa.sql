-- Actualizar catalogos de Reventa (mayorista) y Salon (publico) desde public/Precios.csv.
-- Nota: se desactivan registros existentes para evitar romper historicos con FK.

BEGIN;

CREATE TABLE IF NOT EXISTS public.reventa_productos_salon (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  precio INTEGER NOT NULL CHECK (precio > 0),
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reventa_productos_salon_nombre
  ON public.reventa_productos_salon(nombre);

ALTER TABLE public.reventa_productos_salon ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_productos_salon'
  ) THEN
    DROP POLICY "Allow anon select reventa_productos_salon" ON public.reventa_productos_salon;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_productos_salon'
  ) THEN
    DROP POLICY "Allow anon insert reventa_productos_salon" ON public.reventa_productos_salon;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_productos_salon'
  ) THEN
    DROP POLICY "Allow anon update reventa_productos_salon" ON public.reventa_productos_salon;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_productos_salon'
  ) THEN
    DROP POLICY "Allow anon delete reventa_productos_salon" ON public.reventa_productos_salon;
  END IF;
END; $$;

CREATE POLICY "Allow anon select reventa_productos_salon" ON public.reventa_productos_salon
  FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_productos_salon" ON public.reventa_productos_salon
  FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_productos_salon" ON public.reventa_productos_salon
  FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_productos_salon" ON public.reventa_productos_salon
  FOR DELETE USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_productos_salon_updated_at'
  ) THEN
    CREATE TRIGGER reventa_productos_salon_updated_at
    BEFORE UPDATE ON public.reventa_productos_salon
    FOR EACH ROW EXECUTE FUNCTION public.reventa_productos_set_updated_at();
  END IF;
END; $$;

UPDATE public.reventa_productos
SET activo = false
WHERE activo = true;

INSERT INTO public.reventa_productos (nombre, precio, activo) VALUES
  ('Pan francés y otros panes', 1850, true),
  ('Tortillas (finas, gruesas, bollitos)', 200, true),
  ('Factura/medialuna', 340, true),
  ('Bagels integrales x4', 1200, true),
  ('Biscochitos salados surtidos', 5600, true),
  ('Biscochos negros', 650, true),
  ('Biscochuelo', 8500, true),
  ('Bocaditos surtidos (salados) x1', 1500, true),
  ('Budin de pan', 10000, true),
  ('Budin en plancha', 6400, true),
  ('Budín individual', 2200, true),
  ('Bombitas/cañoncitos/tarteletas', 400, true),
  ('Chips', 4000, true),
  ('Chipa', 2000, true),
  ('Chips saborizados', 5500, true),
  ('Dona', 640, true),
  ('Facturas c/dulce de leche', 400, true),
  ('Galletas secas', 6400, true),
  ('Galletas sin sal', 1600, true),
  ('Galletas de avena', 1200, true),
  ('Grisines integrales c/semillas', 1600, true),
  ('Hojaldre', 7800, true),
  ('Jesuitas x12', 5000, true),
  ('Masas grandes', 1850, true),
  ('Mantecado', 800, true),
  ('Maria luisa', 7800, true),
  ('Medialunas jamon y queso x2', 2000, true),
  ('Plancha de merengue', 8000, true),
  ('Masas finas x kg', 28000, true),
  ('Molde (p/sandwichs)', 20000, true),
  ('Muffins', 1000, true),
  ('Pan arabe', 1200, true),
  ('Pan arabe integral x4', 1200, true),
  ('Pan de viena x6', 1050, true),
  ('Pan dulce (plancha)', 5600, true),
  ('Pan integral c/semillas', 2400, true),
  ('Pan lactal blanco y negro', 2250, true),
  ('Pan para hamburguesas x4', 1050, true),
  ('Pan para sandwichs x kg', 4000, true),
  ('Pan rallado x500 gr', 1200, true),
  ('Picada', 17000, true),
  ('Piononos', 7500, true),
  ('Pizza común', 7800, true),
  ('Pizza especial', 8300, true),
  ('Pizza ternera', 8300, true),
  ('Pizza individual x4 porciones', 4000, true),
  ('Pizzeta c/cebolla x2', 1500, true),
  ('Pizzetas integrales x2', 1200, true),
  ('Pizzetas x10', 1200, true),
  ('Prepizzas x2', 1200, true),
  ('Rescoldos/hojaldrada', 1850, true),
  ('Rosca de pascua', 3200, true),
  ('Rosquetes', 560, true),
  ('Rosquillas', 1600, true),
  ('Sandwichs arabe ternera', 4000, true),
  ('Sandwichs minipebetes jamón y queso', 9000, true),
  ('Sandwichs minipebetes ternera y queso', 9000, true),
  ('Sandwichs pebete jamón y queso', 3500, true),
  ('Sandwichs pebete salame y queso', 3500, true),
  ('Sandwichs pebete ternera y queso', 4000, true),
  ('Sandwichs triples surtidos y/o elegidos', 1500, true),
  ('Sandwichs triples x6 ternera', 9000, true),
  ('Sandwichs triples x6 j y queso', 9000, true),
  ('Semoladas integrales c/semilla', 1600, true),
  ('Semoladas/grisines', 1600, true),
  ('Tartas (varias)', 18500, true),
  ('Torta o imperial x gr', 18000, true),
  ('Tostadas', 1200, true),
  ('Vainillas', 480, true)
ON CONFLICT (nombre) DO UPDATE
SET precio = EXCLUDED.precio,
    activo = true,
    updated_at = now();

UPDATE public.reventa_productos_salon
SET activo = false
WHERE activo = true;

INSERT INTO public.reventa_productos_salon (nombre, precio, activo) VALUES
  ('Pan francés y otros panes', 2300, true),
  ('Tortillas (finas, gruesas, bollitos)', 250, true),
  ('Factura/medialuna', 420, true),
  ('Bagels integrales x4', 1500, true),
  ('Biscochitos salados surtidos', 7000, true),
  ('Biscochos negros', 800, true),
  ('Biscochuelo', 8500, true),
  ('Bocaditos surtidos (salados) x1', 1500, true),
  ('Budin de pan', 12000, true),
  ('Budin en plancha', 8000, true),
  ('Budín individual', 2800, true),
  ('Bombitas/cañoncitos/tarteletas', 400, true),
  ('Chips', 5000, true),
  ('Chipa', 2000, true),
  ('Chips saborizados', 5500, true),
  ('Dona', 800, true),
  ('Facturas c/dulce de leche', 500, true),
  ('Galletas secas', 8000, true),
  ('Galletas sin sal', 2000, true),
  ('Galletas de avena', 1500, true),
  ('Grisines integrales c/semillas', 2000, true),
  ('Hojaldre', 7800, true),
  ('Jesuitas x12', 5000, true),
  ('Masas grandes', 2300, true),
  ('Mantecado', 1000, true),
  ('Maria luisa', 7800, true),
  ('Medialunas jamon y queso x2', 2000, true),
  ('Plancha de merengue', 8000, true),
  ('Masas finas x kg', 28000, true),
  ('Molde (p/sandwichs)', 20000, true),
  ('Muffins', 1000, true),
  ('Pan arabe', 1500, true),
  ('Pan arabe integral x4', 1500, true),
  ('Pan de viena x6', 1300, true),
  ('Pan dulce (plancha)', 7000, true),
  ('Pan integral c/semillas', 3000, true),
  ('Pan lactal blanco y negro', 2800, true),
  ('Pan para hamburguesas x4', 1300, true),
  ('Pan para sandwichs x kg', 5000, true),
  ('Pan rallado x500 gr', 1200, true),
  ('Picada', 17000, true),
  ('Piononos', 7500, true),
  ('Pizza común', 7800, true),
  ('Pizza especial', 8300, true),
  ('Pizza ternera', 8300, true),
  ('Pizza individual x4 porciones', 4000, true),
  ('Pizzeta c/cebolla x2', 1500, true),
  ('Pizzetas integrales x2', 1200, true),
  ('Pizzetas x10', 1500, true),
  ('Prepizzas x2', 1500, true),
  ('Rescoldos/hojaldrada', 2300, true),
  ('Rosca de pascua', 4000, true),
  ('Rosquetes', 700, true),
  ('Rosquillas', 2000, true),
  ('Sandwichs arabe ternera', 4000, true),
  ('Sandwichs minipebetes jamón y queso', 9000, true),
  ('Sandwichs minipebetes ternera y queso', 9000, true),
  ('Sandwichs pebete jamón y queso', 3500, true),
  ('Sandwichs pebete salame y queso', 3500, true),
  ('Sandwichs pebete ternera y queso', 4000, true),
  ('Sandwichs triples surtidos y/o elegidos', 1500, true),
  ('Sandwichs triples x6 ternera', 9000, true),
  ('Sandwichs triples x6 j y queso', 9000, true),
  ('Semoladas integrales c/semilla', 2000, true),
  ('Semoladas/grisines', 2000, true),
  ('Tartas (varias)', 18500, true),
  ('Torta o imperial x gr', 18000, true),
  ('Tostadas', 1500, true),
  ('Vainillas', 600, true)
ON CONFLICT (nombre) DO UPDATE
SET precio = EXCLUDED.precio,
    activo = true,
    updated_at = now();

COMMIT;
