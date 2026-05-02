-- Catálogo de productos propio para la sucursal Fanzolato.
-- Desacoplado de reventa_productos_salon para que los precios se gestionen
-- de forma independiente desde la sección Precios o directo en BD.

CREATE TABLE IF NOT EXISTS public.fanzolato_productos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre      TEXT NOT NULL UNIQUE,
  precio      INTEGER NOT NULL CHECK (precio > 0),
  categoria   TEXT,
  permite_kg  BOOLEAN NOT NULL DEFAULT false,
  permite_gr  BOOLEAN NOT NULL DEFAULT false,
  permite_paq BOOLEAN NOT NULL DEFAULT false,
  permite_un  BOOLEAN NOT NULL DEFAULT true,
  activo      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fanzolato_productos_nombre_idx  ON public.fanzolato_productos (nombre);
CREATE INDEX IF NOT EXISTS fanzolato_productos_activo_idx  ON public.fanzolato_productos (activo);
CREATE INDEX IF NOT EXISTS fanzolato_productos_categ_idx   ON public.fanzolato_productos (categoria);

ALTER TABLE public.fanzolato_productos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fanzolato_productos_select" ON public.fanzolato_productos FOR SELECT USING (true);
CREATE POLICY "fanzolato_productos_insert" ON public.fanzolato_productos FOR INSERT WITH CHECK (true);
CREATE POLICY "fanzolato_productos_update" ON public.fanzolato_productos FOR UPDATE USING (true);
CREATE POLICY "fanzolato_productos_delete" ON public.fanzolato_productos FOR DELETE USING (true);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.fanzolato_productos_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER fanzolato_productos_updated_at
  BEFORE UPDATE ON public.fanzolato_productos
  FOR EACH ROW EXECUTE FUNCTION public.fanzolato_productos_set_updated_at();

-- ── Datos iniciales (fanzolato_normalizado.csv) ───────────────────────────────
-- "Pan Francés y otros panes" aparece con 30 precios distintos (100 a 3000).
-- Se crea una sola entrada con precio=1000; el operador puede ingresar el
-- importe exacto usando el modo "monto" del carrito.
-- "Rub mascabo" no tiene precio → omitido.
-- "Galletas deluxe (frutilla, chocolate, limón)" duplica a "Galletas deluxe" → omitido.

INSERT INTO public.fanzolato_productos (nombre, precio, categoria, permite_kg) VALUES
  -- Panes
  ('Pan Francés y otros panes',              1000,  'Panes',            false),
  ('Pan de Viena x 6 un',                    1700,  'Panes',            false),
  ('Pan hamburguesas x 4 un',                1700,  'Panes',            false),
  ('Pan integral con semillas',              3400,  'Panes',            false),
  ('Pan keto x 6 un',                       11000,  'Panes',            false),
  ('Pan lactal blanco y negro',              3200,  'Panes',            false),
  ('Pan para sandwichs x 1kg',              6000,  'Panes',             true),
  ('Pan rallado x 500g',                     1500,  'Panes',            false),
  ('Pan Arabe Integral x 4 unidades',        1500,  'Panes',            false),
  ('Pan Árabe',                              2000,  'Panes',            false),
  ('Pan dulce en plancha x kg',             8000,  'Panes',              true),
  ('Pan dulce especial c/pasas, frutas y nueces', 10000, 'Panes',       false),
  ('Pan dulce x 500g',                       7500,  'Panes',            false),
  ('Bagels integrales x 4 un',              2000,  'Panes',             false),
  ('Hojaldre x kg',                          8500,  'Panes',             true),
  ('Chapatti',                               4500,  'Panes',            false),
  ('Chipa',                                  2500,  'Panes',            false),
  ('Wraps',                                 12000,  'Panes',            false),

  -- Facturas / Masas
  ('Facturas - Medialunas',                   500,  'Facturas',         false),
  ('Facturas con dulce de leche',             600,  'Facturas',         false),
  ('Jesuitas x 12 un',                       5000,  'Facturas',         false),
  ('Maria Luisa',                            8500,  'Facturas',         false),
  ('Masas finas x 1kg',                     30000,  'Facturas',          true),
  ('Masas grandes',                          2800,  'Facturas',         false),
  ('Medialunas jamón y queso x 2 un',        2500,  'Facturas',         false),
  ('Piononos',                               8500,  'Facturas',         false),
  ('Rescoldo/Hojaldrada',                    2500,  'Facturas',         false),
  ('Rosquetes',                              1000,  'Facturas',         false),
  ('Rosquillas',                             2500,  'Facturas',         false),
  ('Mantecado',                              1000,  'Facturas',         false),
  ('Tortillas (finas/gruesas/bollitos)',       280,  'Facturas',         false),
  ('Dona',                                   1300,  'Facturas',         false),
  ('Muffins',                                1500,  'Facturas',         false),
  ('Panetone',                              30000,  'Facturas',         false),
  ('Rosca de PASCUA',                        6000,  'Facturas',         false),
  ('Rosca de Pascua',                        3500,  'Facturas',         false),
  ('Rosca de Pascua Especial',              30000,  'Facturas',         false),

  -- Sandwiches
  ('Sandwich pebete jamón y queso',          4000,  'Sandwiches',       false),
  ('Sandwich pebete salame y queso',         4000,  'Sandwiches',       false),
  ('Sandwich pebete ternera y queso',        4500,  'Sandwiches',       false),
  ('Sandwich triples surtidos x 1 un',       1700,  'Sandwiches',       false),
  ('Sandwich árabe ternera',                 4500,  'Sandwiches',       false),
  ('Sandwichs minipebetes jamón y queso',   10000,  'Sandwiches',       false),
  ('Sandwichs minipebetes ternera y queso', 10000,  'Sandwiches',       false),
  ('Sandwichs triples jamón y queso x 6 un',10000,  'Sandwiches',       false),
  ('Sandwichs triples ternera x 6 un',      10000,  'Sandwiches',       false),
  ('Sandwich pebete jamón y queso x 6 un',  22000,  'Sandwiches',       false),
  ('Molde para sanguches',                  22000,  'Sandwiches',       false),
  ('Rolls capresse x 6 un',                 13500,  'Sandwiches',       false),
  ('Rolls lomito x 6 un',                   12500,  'Sandwiches',       false),
  ('Rolls pollo x 6 un',                    13500,  'Sandwiches',       false),
  ('Rolls verdura x 6 un',                  12000,  'Sandwiches',       false),

  -- Bebidas
  ('Bebida Coca',                            5000,  'Bebidas',          false),
  ('Bebida de almendra',                     5000,  'Bebidas',          false),
  ('Chocolatada 1 litro',                    2800,  'Bebidas',          false),
  ('Chocolatada chica',                      1500,  'Bebidas',          false),
  ('Gaseosa 250cc',                          1000,  'Bebidas',          false),
  ('Jugo Ades 1 litro',                      2800,  'Bebidas',          false),
  ('Jugo Ades 200cc',                        1000,  'Bebidas',          false),
  ('Jugo Cepita 1 litro botella',            2800,  'Bebidas',          false),
  ('Jugo Cepita 1 litro caja',               2500,  'Bebidas',          false),
  ('Jugo Cepita 1,5 litros botella',         3500,  'Bebidas',          false),
  ('Jugo Cepita 200cc',                      1000,  'Bebidas',          false),
  ('Leche 1 litro',                          2000,  'Bebidas',          false),
  ('Leche 200cc',                            1000,  'Bebidas',          false),
  ('Leche chocolatada 200cc',                1500,  'Bebidas',          false),
  ('Monster',                                3000,  'Bebidas',          false),
  ('Powerade 500ml',                         1800,  'Bebidas',          false),
  ('Yogur bebible frutilla x 190ml',         1300,  'Bebidas',          false),
  ('Yogur bebible vainilla x 500ml',         2800,  'Bebidas',          false),

  -- Snacks / Galletas
  ('ABUCEL - Galletas chips',                1000,  'Snacks',           false),
  ('Aritos frutales - Puffed cereal',        1000,  'Snacks',           false),
  ('Chips',                                  5000,  'Snacks',           false),
  ('Chips Saborizados',                      5500,  'Snacks',           false),
  ('Cracker Schar x 210g',                  16000,  'Snacks',           false),
  ('Crackers x 200g',                        3500,  'Snacks',           false),
  ('DANINAS - Galletas de coco y avena x 200g', 2700, 'Snacks',         false),
  ('Doninas - Galletas saladas con semillas', 3600,  'Snacks',          false),
  ('DONINAS - Galletitas 5 semillas sin TACC',3600,  'Snacks',          false),
  ('Doninas x 200g',                         3900,  'Snacks',           false),
  ('ENTRENUTS - Maní cordero ahumado',       1000,  'Snacks',           false),
  ('ENTRENUTS - Maní limón picante',         1000,  'Snacks',           false),
  ('ENTRENUTS - Maní pizza',                 1000,  'Snacks',           false),
  ('ENTRENUTS - Maní salado',                1000,  'Snacks',           false),
  ('ENTRENUTS - Maní tostado',               1000,  'Snacks',           false),
  ('ENTRENUTS - Maní varios sabores',        1000,  'Snacks',           false),
  ('Galleta de Avena',                       1800,  'Snacks',           false),
  ('Galleta pasta de maní Delicel',          3400,  'Snacks',           false),
  ('Galletas deluxe',                        4000,  'Snacks',           false),
  ('Galletas dulces x 250gr',                2000,  'Snacks',           false),
  ('Galletas PRAAT rellenas x 85g',          2000,  'Snacks',           false),
  ('Galletas secas x 250 grs',               2000,  'Snacks',           false),
  ('Galletas sin sal',                       2500,  'Snacks',           false),
  ('Galletas sin sal con semillas x 100g',   2000,  'Snacks',           false),
  ('Grisines 140g',                          2700,  'Snacks',           false),
  ('Grisines integrales con sémola',         3600,  'Snacks',           false),
  ('NAQUET - Grisines clásicos',             3600,  'Snacks',           false),
  ('NAQUET - Palmeritas',                    3900,  'Snacks',           false),
  ('Nachos Risky Dit',                       2000,  'Snacks',           false),
  ('Pepas Delicel 200g',                     3400,  'Snacks',           false),
  ('PRAAT - Galletas chocolate relleno avellana', 3000, 'Snacks',       false),
  ('PRAAT - Galletas con semillas x 125g',   3000,  'Snacks',           false),
  ('PRAAT - Galletas frutos rojos aventura', 3000,  'Snacks',           false),
  ('PRAAT - Galletas marineras bañadas x 125g', 3400, 'Snacks',         false),
  ('PRAAT - Galletas rellenas frambuesa x 85g', 1500, 'Snacks',         false),
  ('PRAAT - Galletas sin semillas x 125g',   3000,  'Snacks',           false),
  ('Quinoa pop 80g',                         1000,  'Snacks',           false),
  ('RISKY DIT - Tostadas de arroz dulce x 150g', 2300, 'Snacks',        false),
  ('Semoladas integrales con semillas',      2500,  'Snacks',           false),
  ('Semoladas/Grisines',                     2500,  'Snacks',           false),
  ('Tabletas proteicas',                     2500,  'Snacks',           false),
  ('Tostadas',                               2500,  'Snacks',           false),
  ('Tostadas de CHIA',                       2000,  'Snacks',           false),
  ('Tostaditas chía y quinoa x 120g',        2000,  'Snacks',           false),
  ('Vainillas',                              1000,  'Snacks',           false),
  ('Muecas',                                 2500,  'Snacks',           false),

  -- Sin TACC / Dietéticos
  ('CELIBRE - Alfajor chocolate',            2300,  'Sin TACC',         false),
  ('CELIBRE - Alfajor con stevia',           1700,  'Sin TACC',         false),
  ('CELIBRE - Alfajor maicena',              2300,  'Sin TACC',         false),
  ('CELIBRE - Alfajor nuez',                 2600,  'Sin TACC',         false),
  ('CELIBRE - Brownie',                      4200,  'Sin TACC',         false),
  ('CELIBRE - Cuadraditos coco/coquitos',    5100,  'Sin TACC',         false),
  ('CELIBRE - Empanadas x 6 un - carne',    15000,  'Sin TACC',         false),
  ('CELIBRE - Empanadas x 6 un - jamón y queso', 15000, 'Sin TACC',     false),
  ('CELIBRE - Empanadas x 6 un - pollo',    15000,  'Sin TACC',         false),
  ('CELIBRE - Hamburguesas x 2 un',          4200,  'Sin TACC',         false),
  ('CELIBRE - Lactal',                       9200,  'Sin TACC',         false),
  ('CELIBRE - Medialunas',                  12500,  'Sin TACC',         false),
  ('CELIBRE - Pan keto x 4 un',             12500,  'Sin TACC',         false),
  ('CELIBRE - Prepizza',                     5400,  'Sin TACC',         false),
  ('CELIBRE - Sanguchero x 1 un',            3000,  'Sin TACC',         false),
  ('CELIBRE - Sorrentinos x 12 un',         10800,  'Sin TACC',         false),
  ('CELIBRE - Tartas',                       9800,  'Sin TACC',         false),
  ('SIN TACC - Medialunas x 6 un',          12500,  'Sin TACC',         false),

  -- Alfajores / Dulces
  ('Alfajor Cerro Azul',                     2800,  'Alfajores',        false),
  ('Alfajor Cerro Azul Frutos del Bosque',   2000,  'Alfajores',        false),
  ('Alfajor deluxe',                         1600,  'Alfajores',        false),
  ('Alfajores Maicenas Dubai',               2500,  'Alfajores',        false),
  ('Barritas',                               2000,  'Alfajores',        false),
  ('Barritas Azafrán x 42g',                 2000,  'Alfajores',        false),
  ('Barritas monkey',                        1500,  'Alfajores',        false),
  ('Bizcochitos Delicel',                    3000,  'Alfajores',        false),
  ('Bizcochitos salados x 250g',             2500,  'Alfajores',        false),
  ('Bizcochos negros',                       1500,  'Alfajores',        false),
  ('Bocadito Cerro Azul sin azúcar',         1000,  'Alfajores',        false),
  ('Bombitas/Cañoncitos/Tarteletas',          500,  'Alfajores',        false),
  ('Bombón proteico',                        2000,  'Alfajores',        false),
  ('Chocolatinas Cerro Azul x 10g',          1300,  'Alfajores',        false),
  ('Chocolatinas x 1 un',                     400,  'Alfajores',        false),
  ('Cupcakes proteicos chocolate (Granger)', 14000,  'Alfajores',        false),
  ('Bocaditos surtidos salados x 1 un',      1700,  'Alfajores',        false),
  ('TRINI - Masitas',                        3000,  'Alfajores',        false),

  -- Pizzas / Tartas / Platos preparados
  ('BUENA PASTA - Bombas de papa y queso x 6 un', 10000, 'Platos',      false),
  ('BUENA PASTA - Buñuelos de acelga y reggianito', 7000, 'Platos',      false),
  ('BUENA PASTA - Pastel de papa clásico x 2 porciones', 10000, 'Platos',false),
  ('BUENA PASTA - Rotolinos',               10000,  'Platos',           false),
  ('BUENA PASTA - Sorrentinos',             10800,  'Platos',           false),
  ('BUENA PASTA - Tartas',                   9800,  'Platos',           false),
  ('Empanadas de carne x 6 un',              6000,  'Platos',           false),
  ('Empanadas de pollo x 6 un',              6000,  'Platos',           false),
  ('Empanadilla de cayote',                  2300,  'Platos',           false),
  ('Nuggets',                               16000,  'Platos',           false),
  ('Pizza común',                            7800,  'Platos',           false),
  ('Pizza especial',                         8400,  'Platos',           false),
  ('Pizza individual x 4 porciones',         6000,  'Platos',           false),
  ('Pizza ternera',                          8400,  'Platos',           false),
  ('Pizzeta con cebolla x 2 un',             1500,  'Platos',           false),
  ('Pizzetas integrales x 2 un',             1200,  'Platos',           false),
  ('Pizzetas x 10 un',                       2000,  'Platos',           false),
  ('Pizzetas x un',                          3500,  'Platos',           false),
  ('Prepizzas x 2 un',                       2000,  'Platos',           false),
  ('SFIJAS x 6 un',                          6000,  'Platos',           false),
  ('Tarta berenjena x 1 un',                 7200,  'Platos',           false),
  ('Tarta espinaca x 1 un',                  7200,  'Platos',           false),
  ('Tartas dulces varias',                  20000,  'Platos',           false),

  -- Postres / Tortas
  ('Bizcochuelo',                           10000,  'Postres',          false),
  ('Bizcochuelo matero (Materitas)',          6000,  'Postres',          false),
  ('Budín de pan',                          18000,  'Postres',          false),
  ('Budín en plancha',                      10000,  'Postres',          false),
  ('Budín individual',                       3500,  'Postres',          false),
  ('Huevos de Pascuas',                     20000,  'Postres',          false),
  ('Picada',                                23000,  'Postres',          false),
  ('Plancha de Merengue',                   10000,  'Postres',          false),
  ('Torta o imperial',                      18000,  'Postres',          false),

  -- Lácteos
  ('Yogur con granola',                      2800,  'Lácteos',          false),
  ('Yogurt griego 250g',                     4600,  'Lácteos',          false),
  ('Yogurt griego natural 500g',             8500,  'Lácteos',          false),
  ('Dulce de leche con Splenda',             6000,  'Lácteos',          false),
  ('Dulce de leche deslactosado',            5400,  'Lácteos',          false),

  -- Infusiones
  ('Café en saquito',                         500,  'Infusiones',       false),
  ('Manzanilla',                             2700,  'Infusiones',       false),
  ('Mate en saquito',                         200,  'Infusiones',       false),
  ('Té en saquito',                           100,  'Infusiones',       false),

  -- Naturales / Dietéticos
  ('Aceite de coco 200cc',                   5300,  'Naturales',        false),
  ('Aceite de coco 360cc',                   6700,  'Naturales',        false),
  ('Blend antioxidante Remolacha',           5600,  'Naturales',        false),
  ('Blend ayurvédico Leche de oro',          5000,  'Naturales',        false),
  ('Blend digestivo',                        3000,  'Naturales',        false),
  ('Blend Fleur',                            3000,  'Naturales',        false),
  ('Blend plantas medicinales',              2600,  'Naturales',        false),
  ('Blend relajante',                        3000,  'Naturales',        false),
  ('Blend vientos de mar',                   3600,  'Naturales',        false),
  ('Curcuma',                                5400,  'Naturales',        false),
  ('Especias',                               4400,  'Naturales',        false),
  ('Harina de algarroba 500g',               3600,  'Naturales',        false),
  ('Mermelada 280g',                         6700,  'Naturales',        false),
  ('Miel líquida 500cc',                     9000,  'Naturales',        false),
  ('Pasta de maní 370g',                     4500,  'Naturales',        false),
  ('Plantas medicinales - Pétalos de rosa',  3200,  'Naturales',        false),
  ('Sal del Himalaya 500g',                  3600,  'Naturales',        false),
  ('Stevia 125g',                            6000,  'Naturales',        false),
  ('Stevia 250g',                            9000,  'Naturales',        false),
  ('Dulce de membrillo SIN TACC X 30 GR',   1000,  'Naturales',        false),

  -- Varios
  ('BENGALAS',                               1000,  'Varios',           false),
  ('VELAS',                                   500,  'Varios',           false),

  -- Promos / BOX
  ('BOX 1',                                 27000,  'Promos',           false),
  ('BOX 2',                                 17000,  'Promos',           false),
  ('BOX 3 - Picada',                        31000,  'Promos',           false),
  ('PROMO 1 - 1/2 pan + 10 tortillas',       4000,  'Promos',           false),
  ('PROMO 2 - 10 tortillas',                 2500,  'Promos',           false),
  ('PROMO 3 - 6 facturas + 6 tortillas',     4300,  'Promos',           false),
  ('PROMO 4 - 8 facturas',                   3500,  'Promos',           false),
  ('PROMO 5 - Pebete + gaseosa',             4000,  'Promos',           false),
  ('PROMO 6 - Pebete ternera + gaseosa',     4500,  'Promos',           false),
  ('PROMO NAVIDEÑA 1 - 1 kg pan de miga + 20 pizzetas + 1/2 chips + 10 tarteletas + 1 pan dulce', 18000, 'Promos', false),
  ('PROMO NAVIDEÑA 2 - 1 kg pan de miga + 1 pionono grande + 12 jesuitas + 2 prepizzas + 1 budín', 19000, 'Promos', false),
  ('PROMO NAVIDEÑA 3 - 1 kg pan de miga + 1 kg de pancitos chips + 30 pizzetas', 12000, 'Promos', false),
  ('PROMO NAVIDEÑA 4 - 1 kg pan de miga + 4 prepizzas + 12 jesuitas + 10 tarteletas + 1 pan dulce', 20000, 'Promos', false),
  ('PROMO NAVIDEÑA 5 - 1 kg pan de miga + 1 pionono grande + 20 pizzetas + 1 budín + 1 pan dulce', 23000, 'Promos', false),
  ('PROMO NAVIDEÑA 6 - 1 kg pan de miga + 1 kg de pancitos chips', 8000, 'Promos', false)
ON CONFLICT (nombre) DO NOTHING;
