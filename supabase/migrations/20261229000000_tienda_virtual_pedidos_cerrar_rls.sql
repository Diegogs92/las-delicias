-- Cierra el acceso directo a los pedidos de la tienda virtual con la anon key.
--
-- IMPORTANTE: aplicar DESPUES de desplegar el codigo que:
--   * protege /api/tienda-virtual/orders* con la sesion del servidor,
--   * reemplaza el realtime del widget flotante por polling a la API,
--   * mueve el total de la tienda en Contabilidad a /api/tienda-virtual/totales.
-- Si se aplica antes, el codigo viejo (que lee estas tablas desde el navegador)
-- deja de ver pedidos.
--
-- Hasta aca `tienda_virtual_pedidos` y `tienda_virtual_pedido_items` tenian
-- politicas USING (true) para SELECT/INSERT/UPDATE/DELETE (migracion
-- 20261216000000): cualquiera con la anon key publica podia leer nombres,
-- telefonos, direcciones y comprobantes, o borrar pedidos.
--
-- Despues de esta migracion:
--   * RLS sigue habilitado y no queda ninguna politica: anon y authenticated no
--     ven ni tocan filas.
--   * Se revocan los privilegios de tabla a anon y authenticated.
--   * El servidor usa la service role key, que saltea RLS y no depende de estos
--     GRANT: las rutas API siguen funcionando igual.
--   * El trigger trg_cupo_sanguchitos llama a verificar_cupo_sanguchitos(),
--     que es SECURITY DEFINER (corre como su duenio), asi que sigue pudiendo
--     leer ambas tablas. Ademas los inserts que lo disparan vienen del servidor.
--
-- Idempotente: se puede correr mas de una vez.

BEGIN;

ALTER TABLE public.tienda_virtual_pedidos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tienda_virtual_pedido_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tvped_select" ON public.tienda_virtual_pedidos;
DROP POLICY IF EXISTS "tvped_insert" ON public.tienda_virtual_pedidos;
DROP POLICY IF EXISTS "tvped_update" ON public.tienda_virtual_pedidos;
DROP POLICY IF EXISTS "tvped_delete" ON public.tienda_virtual_pedidos;

DROP POLICY IF EXISTS "tvpedit_select" ON public.tienda_virtual_pedido_items;
DROP POLICY IF EXISTS "tvpedit_insert" ON public.tienda_virtual_pedido_items;
DROP POLICY IF EXISTS "tvpedit_update" ON public.tienda_virtual_pedido_items;
DROP POLICY IF EXISTS "tvpedit_delete" ON public.tienda_virtual_pedido_items;

REVOKE ALL ON TABLE public.tienda_virtual_pedidos      FROM anon, authenticated;
REVOKE ALL ON TABLE public.tienda_virtual_pedido_items FROM anon, authenticated;

-- Por si quedo alguna secuencia propia de estas tablas con permisos publicos.
DO $$
DECLARE
  v_seq TEXT;
BEGIN
  FOR v_seq IN
    SELECT DISTINCT pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name)
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name IN ('tienda_virtual_pedidos', 'tienda_virtual_pedido_items')
       AND pg_get_serial_sequence(format('public.%I', c.table_name), c.column_name) IS NOT NULL
  LOOP
    EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM anon, authenticated', v_seq);
  END LOOP;
END $$;

COMMIT;
