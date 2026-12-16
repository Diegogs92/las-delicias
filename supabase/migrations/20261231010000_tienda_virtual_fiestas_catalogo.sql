-- Catalogo de fiestas para la tienda virtual.
--
-- Agrega dos secciones nuevas (la tienda arma las secciones a partir de los
-- valores de "seccion" de los productos activos, no hace falta otra pagina):
--   - COMBOS FIESTAS: Cena para 2, 4 y 6.
--   - NAVIDAD: torre de panqueques, piononos, empanadas, bondiola,
--     pechuga rellena y guarniciones.
--
-- Las opciones que el cliente elige (sabores de miga, salsa, guarnicion) no
-- tienen un modelo propio en la tienda: donde hay pocas variantes cada una es
-- un producto (piononos, pechuga por salsa, docena por sabor); en los combos
-- se aclara en la descripcion que se coordinan por WhatsApp.
--
-- Los combos no se llaman "Combo ..." a proposito: asi no entran en el limite
-- de 2 combos por pedido (lib/tiendaVirtual/combos.ts), que es para las promos.
--
-- Precios en pesos enteros, como el resto del catalogo.
--
-- Es idempotente: solo inserta el producto si no existe uno con la misma
-- seccion, categoria y nombre. No modifica ni borra productos existentes.

BEGIN;

INSERT INTO public.tienda_virtual_productos
  (seccion, categoria, nombre, unidad_de_venta, precio, descripcion, orden)
SELECT v.seccion, v.categoria, v.nombre, v.unidad_de_venta, v.precio, v.descripcion, v.orden
FROM (VALUES
  -- COMBOS FIESTAS
  ('COMBOS FIESTAS', 'CENAS', 'Cena para 2', 'Combo', 100000,
   '8 sándwiches de miga (1 sabor), 6 empanadas, ½ kg de bondiola con 3 salsas y chips, 2 filet de pollo relleno con salsa y guarnición a elección y ½ kg de masas finas. Los sabores, la salsa y la guarnición se coordinan por WhatsApp.',
   9000),
  ('COMBOS FIESTAS', 'CENAS', 'Cena para 4', 'Combo', 200000,
   '1 torre de panqueques, 16 sándwiches de miga (2 sabores), ½ kg de bondiola con 3 salsas y panes, 4 filet de pollo relleno con salsa a elección, 1 porción de papas, 1 ensalada rusa, ½ kg de masas y 1 pionono con dulce de leche. Los sabores y la salsa se coordinan por WhatsApp.',
   9010),
  ('COMBOS FIESTAS', 'CENAS', 'Cena para 6', 'Combo', 300000,
   '1 torre de panqueques, 24 triples de miga (3 sabores), 12 empanadas, 1 kg de bondiola con 6 salsas y pan, 6 filet de pollo relleno con salsa a elección, 2 porciones de papas, 1 kg de masas finas y 1 pionono con dulce de leche. Los sabores y la salsa se coordinan por WhatsApp.',
   9020),

  -- NAVIDAD - TORRE DE PANQUEQUES
  ('NAVIDAD', 'TORRE DE PANQUEQUES', 'Torre de panqueques', 'Unidad', 30000,
   'Zanahoria, huevo, pollo, jamón, queso, lechuga y tomate.',
   9100),

  -- NAVIDAD - PIONONOS
  ('NAVIDAD', 'PIONONOS', 'Pionono de jamón y queso', '10 porciones', 25000, NULL, 9110),
  ('NAVIDAD', 'PIONONOS', 'Pionono de jamón cocido, roquefort y nuez', '10 porciones', 35000, NULL, 9120),
  ('NAVIDAD', 'PIONONOS', 'Pionono de pollo, morrón, huevo y aceituna', '10 porciones', 30000, NULL, 9130),

  -- NAVIDAD - EMPANADAS
  ('NAVIDAD', 'EMPANADAS', 'Empanadas de carne', 'Docena', 21000, NULL, 9140),
  ('NAVIDAD', 'EMPANADAS', 'Empanadas de pollo', 'Docena', 21000, NULL, 9150),
  ('NAVIDAD', 'EMPANADAS', 'Sfijas', 'Docena', 21000, NULL, 9160),
  ('NAVIDAD', 'EMPANADAS', 'Empanadas caprese', 'Docena', 21000, NULL, 9170),
  ('NAVIDAD', 'EMPANADAS', 'Empanadas de queso y verdeo', 'Docena', 21000, NULL, 9180),
  ('NAVIDAD', 'EMPANADAS', 'Empanadas de jamón y queso', 'Docena', 21000, NULL, 9190),

  -- NAVIDAD - BONDIOLA DESMECHADA A LA CERVEZA
  ('NAVIDAD', 'BONDIOLA DESMECHADA A LA CERVEZA', 'Bondiola desmechada ½ kg', '½ kg con 3 salsas y 20 chips', 25000, NULL, 9200),
  ('NAVIDAD', 'BONDIOLA DESMECHADA A LA CERVEZA', 'Bondiola desmechada 1 kg', '1 kg con 6 salsas y 40 chips', 45000, NULL, 9210),

  -- NAVIDAD - PECHUGA RELLENA (una por salsa)
  ('NAVIDAD', 'PECHUGA RELLENA', 'Pechuga rellena con salsa de verdeo', 'Unidad', 18000,
   'Rellena de jamón, queso, huevo, cebolla, morrón y zanahoria.', 9220),
  ('NAVIDAD', 'PECHUGA RELLENA', 'Pechuga rellena con salsa de champiñón', 'Unidad', 18000,
   'Rellena de jamón, queso, huevo, cebolla, morrón y zanahoria.', 9230),
  ('NAVIDAD', 'PECHUGA RELLENA', 'Pechuga rellena con salsa bechamel', 'Unidad', 18000,
   'Rellena de jamón, queso, huevo, cebolla, morrón y zanahoria.', 9240),

  -- NAVIDAD - GUARNICIONES
  ('NAVIDAD', 'GUARNICIONES', 'Papas al horno', 'Porción', 8000, NULL, 9250),
  ('NAVIDAD', 'GUARNICIONES', 'Ensalada rusa', 'Porción', 10000, NULL, 9260),
  ('NAVIDAD', 'GUARNICIONES', 'Ensalada de rúcula, cherry y parmesano', 'Porción', 9000, NULL, 9270)
) AS v(seccion, categoria, nombre, unidad_de_venta, precio, descripcion, orden)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.tienda_virtual_productos p
  WHERE p.seccion = v.seccion
    AND p.categoria = v.categoria
    AND p.nombre = v.nombre
);

COMMIT;
