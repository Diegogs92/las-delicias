-- ---------------------------------------------------------------------------
-- Verificacion del modulo Despacho (controlador fiscal).
--
-- Correr DESPUES de aplicar:
--   20261221000000_despacho_controlador_fiscal.sql
--   20261221000100_despacho_importar_rpc.sql
--
-- Las cuatro consultas tienen que devolver todo en OK.
-- ---------------------------------------------------------------------------

-- 1. Estan las cuatro tablas.
SELECT
  t.nombre,
  CASE WHEN c.oid IS NULL THEN 'FALTA' ELSE 'OK' END AS estado
FROM (VALUES
  ('despacho_cintas'), ('despacho_tickets'),
  ('despacho_ticket_items'), ('despacho_cierres_z')
) AS t(nombre)
LEFT JOIN pg_class c
  ON c.relname = t.nombre
 AND c.relnamespace = 'public'::regnamespace
ORDER BY t.nombre;

-- 2. Estan las tres funciones.
SELECT
  f.nombre,
  CASE WHEN p.oid IS NULL THEN 'FALTA' ELSE 'OK' END AS estado
FROM (VALUES
  ('despacho_importar_lote'), ('despacho_importar_cierres_z'), ('despacho_resumen')
) AS f(nombre)
LEFT JOIN pg_proc p
  ON p.proname = f.nombre
 AND p.pronamespace = 'public'::regnamespace
ORDER BY f.nombre;

-- 3. La clave que hace idempotente la reimportacion.
--    Sin esto, subir dos veces el mismo mes duplica la facturacion.
SELECT
  'despacho_tickets_fiscal_key' AS restriccion,
  CASE WHEN COUNT(*) = 1 THEN 'OK' ELSE 'FALTA' END AS estado
FROM pg_constraint
WHERE conname = 'despacho_tickets_fiscal_key';

-- 4. RLS prendido en las cuatro tablas.
SELECT
  relname AS tabla,
  CASE WHEN relrowsecurity THEN 'OK' ELSE 'RLS APAGADO' END AS estado
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relname LIKE 'despacho\_%'
ORDER BY relname;

-- 5. Prueba en seco del resumen: tiene que devolver un JSON con las claves
--    esperadas aunque todavia no haya un solo ticket importado.
SELECT
  CASE
    WHEN public.despacho_resumen('2000-01-01', '2000-01-02') ?& ARRAY[
      'kpis', 'porDia', 'porHora', 'porDepartamento', 'porFormaPago', 'cierresZ'
    ] THEN 'OK'
    ELSE 'EL RESUMEN NO DEVUELVE LAS CLAVES ESPERADAS'
  END AS estado;
