BEGIN;

-- Tabla principal de productos de la tienda virtual
-- Reemplaza el uso de reventa_productos_salon para la tienda
CREATE TABLE IF NOT EXISTS public.tienda_virtual_productos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seccion         TEXT NOT NULL,           -- PANADERIA, PASTELERIA, SANGUCHERIA, PRODUCTOS SIN TACC
  categoria       TEXT NOT NULL,           -- PAN, TORTILLAS, FACTURAS, etc.
  nombre          TEXT NOT NULL,           -- Nombre del subproducto/variante
  unidad_de_venta TEXT,                    -- MEDIO KILO, UNIDAD, PAQUETE X 4 UNIDADES, etc.
  precio          INTEGER,                 -- en centavos o pesos enteros, NULL hasta cargar
  foto_url        TEXT,                    -- URL pública en Supabase Storage
  activo          BOOLEAN NOT NULL DEFAULT true,
  orden           INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tvp_seccion   ON public.tienda_virtual_productos (seccion);
CREATE INDEX IF NOT EXISTS idx_tvp_categoria ON public.tienda_virtual_productos (categoria);
CREATE INDEX IF NOT EXISTS idx_tvp_activo    ON public.tienda_virtual_productos (activo);

ALTER TABLE public.tienda_virtual_productos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tvp_select" ON public.tienda_virtual_productos FOR SELECT USING (true);
CREATE POLICY "tvp_insert" ON public.tienda_virtual_productos FOR INSERT WITH CHECK (true);
CREATE POLICY "tvp_update" ON public.tienda_virtual_productos FOR UPDATE USING (true);
CREATE POLICY "tvp_delete" ON public.tienda_virtual_productos FOR DELETE USING (true);

CREATE OR REPLACE FUNCTION public.tienda_virtual_productos_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER tvp_updated_at
  BEFORE UPDATE ON public.tienda_virtual_productos
  FOR EACH ROW EXECUTE FUNCTION public.tienda_virtual_productos_set_updated_at();

-- Actualizar tienda_virtual_presentaciones para apuntar a la nueva tabla
ALTER TABLE public.tienda_virtual_presentaciones
  DROP CONSTRAINT IF EXISTS tienda_virtual_presentaciones_producto_id_fkey;

ALTER TABLE public.tienda_virtual_presentaciones
  ADD CONSTRAINT tienda_virtual_presentaciones_producto_id_fkey
  FOREIGN KEY (producto_id) REFERENCES public.tienda_virtual_productos(id) ON DELETE CASCADE;

-- Seed: todos los productos del CSV Parámetros - Tienda virtual.csv
INSERT INTO public.tienda_virtual_productos (seccion, categoria, nombre, unidad_de_venta, orden) VALUES
  -- PANADERIA - PAN
  ('PANADERIA', 'PAN', 'Pan sanguchero',  'Medio kilo',  10),
  ('PANADERIA', 'PAN', 'Pan negro',       'Medio kilo',  20),
  ('PANADERIA', 'PAN', 'Pan alemán',      'Medio kilo',  30),
  ('PANADERIA', 'PAN', 'Pan porteño',     'Medio kilo',  40),
  -- PANADERIA - TORTILLAS
  ('PANADERIA', 'TORTILLAS', 'Finas',    'Unidad',  50),
  ('PANADERIA', 'TORTILLAS', 'Gruesas',  'Unidad',  60),
  ('PANADERIA', 'TORTILLAS', 'Bollitos', 'Unidad',  70),
  -- PANADERIA - FACTURAS
  ('PANADERIA', 'FACTURAS', 'Facturas con crema',                    'Unidad',  80),
  ('PANADERIA', 'FACTURAS', 'Medialunas',                            'Unidad',  90),
  ('PANADERIA', 'FACTURAS', 'Sacramentos',                           'Unidad', 100),
  ('PANADERIA', 'FACTURAS', 'Facturas con dulce de leche',           'Unidad', 110),
  ('PANADERIA', 'FACTURAS', 'Facturas saladas',                      'Unidad', 120),
  ('PANADERIA', 'FACTURAS', 'Facturas con crema y chocolate',        'Unidad', 130),
  ('PANADERIA', 'FACTURAS', 'Facturas con crema y membrillo',        'Unidad', 140),
  -- PANADERIA - BIZCOCHITOS
  ('PANADERIA', 'BIZCOCHITOS', 'Bizcochitos', '250 gramos', 150),
  -- PANADERIA - PAN DE HAMBURGUESA
  ('PANADERIA', 'PAN DE HAMBURGUESA', 'Pan de hamburguesa', 'Paquete x 4 unidades', 160),
  -- PANADERIA - PAN DE VIENA
  ('PANADERIA', 'PAN DE VIENA', 'Pan de viena', 'Paquete x 6 unidades', 170),
  -- PANADERIA - PREPIZZAS
  ('PANADERIA', 'PREPIZZAS', 'Prepizzas', 'Paquete x 2 unidades', 180),
  -- PANADERIA - PIZZETAS
  ('PANADERIA', 'PIZZETAS', 'Pizzetas', 'Paquete x 10 unidades', 190),
  -- PANADERIA - PAN ARABE
  ('PANADERIA', 'PAN ÁRABE', 'Pan árabe', 'Paquete x 4 unidades', 200),
  -- PANADERIA - SEMOLADAS
  ('PANADERIA', 'SEMOLADAS', 'Comunes',       'Paquete x 250 gramos', 210),
  ('PANADERIA', 'SEMOLADAS', 'Integrales',    'Paquete x 250 gramos', 220),
  ('PANADERIA', 'SEMOLADAS', 'Con semillas',  'Paquete x 250 gramos', 230),
  ('PANADERIA', 'SEMOLADAS', 'Sin sal',       'Paquete x 250 gramos', 240),
  -- PANADERIA - GRISINES
  ('PANADERIA', 'GRISINES', 'Comunes',    'Paquete x 250 gramos',  250),
  ('PANADERIA', 'GRISINES', 'Integrales', 'Paquete x 10 unidades', 260),
  -- PANADERIA - TOSTADAS
  ('PANADERIA', 'TOSTADAS', 'Tostadas', 'Paquete x 10 unidades', 270),
  -- PANADERIA - PAN LACTAL
  ('PANADERIA', 'PAN LACTAL', 'Blanco', 'Paquete', 280),
  ('PANADERIA', 'PAN LACTAL', 'Negro',  'Paquete', 290),
  -- PANADERIA - PAN LACTAL INTEGRAL
  ('PANADERIA', 'PAN LACTAL INTEGRAL', 'Integral', 'Paquete x fetas', 300),
  -- PANADERIA - CHIPS
  ('PANADERIA', 'CHIPS', 'Chips', 'Paquete x medio kilo', 310),
  -- PANADERIA - PAN DE MIGA
  ('PANADERIA', 'PAN DE MIGA', 'Blanco', 'Paquete x 12 fetas', 320),
  ('PANADERIA', 'PAN DE MIGA', 'Negro',  'Paquete x 12 fetas', 330),
  -- PASTELERIA - MASAS GRANDES
  ('PASTELERIA', 'MASAS GRANDES', 'Tarta cabsha',                          'Unidad', 340),
  ('PASTELERIA', 'MASAS GRANDES', 'Tarta pastafrola',                      'Unidad', 350),
  ('PASTELERIA', 'MASAS GRANDES', 'Tarta de coco',                         'Unidad', 360),
  ('PASTELERIA', 'MASAS GRANDES', 'Tarta de milhoja',                      'Unidad', 370),
  ('PASTELERIA', 'MASAS GRANDES', 'Lengua de suegra',                      'Unidad', 380),
  ('PASTELERIA', 'MASAS GRANDES', 'Palmera',                               'Unidad', 390),
  ('PASTELERIA', 'MASAS GRANDES', 'Alfajor de maicena',                    'Unidad', 400),
  ('PASTELERIA', 'MASAS GRANDES', 'Alfajor de maicena con chocolate',      'Unidad', 410),
  ('PASTELERIA', 'MASAS GRANDES', 'Alfajor bañado en chocolate blanco',    'Unidad', 420),
  ('PASTELERIA', 'MASAS GRANDES', 'Alfajor bañado en chocolate negro',     'Unidad', 430),
  ('PASTELERIA', 'MASAS GRANDES', 'Pañuelo de hojaldre con crema pastelera',      'Unidad', 440),
  ('PASTELERIA', 'MASAS GRANDES', 'Pañuelo de hojaldre con dulce de leche',       'Unidad', 450),
  ('PASTELERIA', 'MASAS GRANDES', 'Tarta de cayote',                       'Unidad', 460),
  -- PASTELERIA - MASAS FINAS SURTIDAS
  ('PASTELERIA', 'MASAS FINAS SURTIDAS', 'Masas finas surtidas', '1 kilo',     470),
  ('PASTELERIA', 'MASAS FINAS SURTIDAS', 'Masas finas surtidas', 'Medio kilo', 480),
  -- PASTELERIA - TARTAS DULCES GRANDES
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Mousse de dulce de leche',                        'Unidad', 490),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Cabsha negra',                                    'Unidad', 500),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Cabsha blanca',                                   'Unidad', 510),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'De coco',                                         'Unidad', 520),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'De coco rellena con dulce de leche',              'Unidad', 530),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Oreo',                                            'Unidad', 540),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Lemon pie',                                       'Unidad', 550),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Frutal con crema pastelera',                      'Unidad', 560),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Pastafrola',                                      'Unidad', 570),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'Bombas rellenas con dulce de leche y chantilly',  'Unidad', 580),
  ('PASTELERIA', 'TARTAS DULCES GRANDES', 'De 4 sabores (sin elección)',                     'Unidad', 590),
  -- PASTELERIA - PIONONO
  ('PASTELERIA', 'PIONONO', 'Pionono tamaño 40 x 60',  'Unidad',              600),
  ('PASTELERIA', 'PIONONO', 'Pionono tamaño 40 x 60',  'Bandeja x 12 unidades', 610),
  -- PASTELERIA - TORTAS
  ('PASTELERIA', 'TORTAS', 'Selva negra (bizcochuelo de chocolate con chantilly y cereza)',                                               '1,5 kg (aprox.)', 620),
  ('PASTELERIA', 'TORTAS', 'María luisa (capitas con dulce de leche)',                                                                    '1,5 kg (aprox.)', 630),
  ('PASTELERIA', 'TORTAS', 'Mousse de dulce de leche (bizcochuelo de vainilla, mousse, dulce de leche y chips)',                          '1,5 kg (aprox.)', 640),
  ('PASTELERIA', 'TORTAS', 'Tres leches tradicional (bizcochuelo de vainilla súper húmedo con chantilly)',                                '1,5 kg (aprox.)', 650),
  ('PASTELERIA', 'TORTAS', 'Tres leches con dulce de leche (bizcochuelo de vainilla súper húmedo con chantilly y dulce de leche)',        '1,5 kg (aprox.)', 660),
  ('PASTELERIA', 'TORTAS', 'Torta frutal (crema chantilly con dulce de leche, frutas y merenguito)',                                     '1,5 kg (aprox.)', 670),
  -- PASTELERIA - ROSQUILLAS
  ('PASTELERIA', 'ROSQUILLAS', 'Rosquillas', 'Paquete x 150 gramos', 680),
  -- PASTELERIA - MANTECADOS
  ('PASTELERIA', 'MANTECADOS', 'Mantecados', 'Unidad', 690),
  -- PASTELERIA - BIZCOCHO NEGRO
  ('PASTELERIA', 'BIZCOCHO NEGRO', 'Bizcocho negro', 'Unidad', 700),
  -- PASTELERIA - BUDINES
  ('PASTELERIA', 'BUDINES', 'Limón',     'Unidad', 710),
  ('PASTELERIA', 'BUDINES', 'Naranja',   'Unidad', 720),
  ('PASTELERIA', 'BUDINES', 'Vainilla',  'Unidad', 730),
  ('PASTELERIA', 'BUDINES', 'Marmolado', 'Unidad', 740),
  -- PASTELERIA - TORTA MATERA
  ('PASTELERIA', 'TORTA MATERA', 'Vainilla', 'Unidad', 750),
  -- PASTELERIA - GALLETAS DE AVENA
  ('PASTELERIA', 'GALLETAS DE AVENA', 'Avena', 'Unidad', 760),
  -- SANGUCHERIA - SANDWICHS TRIPLES
  ('SANGUCHERIA', 'SANDWICHS TRIPLES', '1 sabor a elección',   'x 8 unidades',  770),
  ('SANGUCHERIA', 'SANDWICHS TRIPLES', '3 sabores a elección', 'x 24 unidades', 780),
  ('SANGUCHERIA', 'SANDWICHS TRIPLES', '4 sabores a elección', 'x 32 unidades', 790),
  ('SANGUCHERIA', 'SANDWICHS TRIPLES', '5 sabores a elección', 'x 40 unidades', 800),
  ('SANGUCHERIA', 'SANDWICHS TRIPLES', '6 sabores a elección', 'x 48 unidades', 810),
  -- SANGUCHERIA - BANDEJA DE TRIPLES
  ('SANGUCHERIA', 'BANDEJA DE TRIPLES', 'Jamón y queso (pan blanco o pan negro)',  'x 6 unidades', 820),
  ('SANGUCHERIA', 'BANDEJA DE TRIPLES', 'Ternera y queso (pan blanco y pan negro)', 'x 6 unidades', 830),
  -- SANGUCHERIA - MINI PEBETES
  ('SANGUCHERIA', 'MINI PEBETES', 'Jamón y queso',  'Bandeja x 6 unidades', 840),
  ('SANGUCHERIA', 'MINI PEBETES', 'Ternera y queso', 'Bandeja x 6 unidades', 850),
  ('SANGUCHERIA', 'MINI PEBETES', 'Queso y tomate',  'Bandeja x 6 unidades', 860),
  -- SANGUCHERIA - PIZZA
  ('SANGUCHERIA', 'PIZZA', 'Especial con jamón',          'Unidad', 870),
  ('SANGUCHERIA', 'PIZZA', 'Común',                       'Unidad', 880),
  ('SANGUCHERIA', 'PIZZA', 'Mitad común y mitad matera',  'Unidad', 890),
  -- SANGUCHERIA - PICADA
  ('SANGUCHERIA', 'PICADA', 'Picada', '1 kg', 900),
  -- PRODUCTOS SIN TACC
  ('PRODUCTOS SIN TACC', 'PAN LACTAL',           'Pan lactal marca Celibre',           'Unidad',    910),
  ('PRODUCTOS SIN TACC', 'PAN SANGUCHERO',        'Pan sanguchero marca Celibre',       'Unidad',    920),
  ('PRODUCTOS SIN TACC', 'PAN DE HAMBURGUESA',    'Pan de hamburguesa marca Celibre',   '2 unidades', 930),
  ('PRODUCTOS SIN TACC', 'PIZZETAS',              'Pizzetas marca Celibre',             'Unidad',    940),
  ('PRODUCTOS SIN TACC', 'ALFAJOR DE MAICENA',    'Alfajor de maicena marca Celibre',   'Unidad',    950),
  ('PRODUCTOS SIN TACC', 'ALFAJOR DE NUEZ',       'Alfajor de nuez marca Celibre',      'Unidad',    960),
  ('PRODUCTOS SIN TACC', 'CUADRADO DE COCO',      'Cuadrado de coco con dulce de leche marca Celibre', 'Unidad', 970),
  ('PRODUCTOS SIN TACC', 'BROWNIE',               'Brownie marca Celibre',              'Unidad',    980)
ON CONFLICT DO NOTHING;

COMMIT;
