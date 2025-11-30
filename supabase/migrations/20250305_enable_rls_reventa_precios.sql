-- RLS: habilitar y permitir operaciones desde el rol anon para reventa y precios
-- Esto mantiene visibles los datos de las secciones Reventa y Precios con el cliente público

-- Helpers para evitar conflictos si ya había políticas con el mismo nombre
DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_clientes';
  IF FOUND THEN DROP POLICY "Allow anon select reventa_clientes" ON public.reventa_clientes; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_clientes';
  IF FOUND THEN DROP POLICY "Allow anon insert reventa_clientes" ON public.reventa_clientes; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_clientes';
  IF FOUND THEN DROP POLICY "Allow anon update reventa_clientes" ON public.reventa_clientes; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_clientes';
  IF FOUND THEN DROP POLICY "Allow anon delete reventa_clientes" ON public.reventa_clientes; END IF;
END $$;

ALTER TABLE public.reventa_clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reventa_clientes" ON public.reventa_clientes FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_clientes" ON public.reventa_clientes FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_clientes" ON public.reventa_clientes FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_clientes" ON public.reventa_clientes FOR DELETE USING (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_productos';
  IF FOUND THEN DROP POLICY "Allow anon select reventa_productos" ON public.reventa_productos; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_productos';
  IF FOUND THEN DROP POLICY "Allow anon insert reventa_productos" ON public.reventa_productos; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_productos';
  IF FOUND THEN DROP POLICY "Allow anon update reventa_productos" ON public.reventa_productos; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_productos';
  IF FOUND THEN DROP POLICY "Allow anon delete reventa_productos" ON public.reventa_productos; END IF;
END $$;

ALTER TABLE public.reventa_productos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reventa_productos" ON public.reventa_productos FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_productos" ON public.reventa_productos FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_productos" ON public.reventa_productos FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_productos" ON public.reventa_productos FOR DELETE USING (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_productos_historial';
  IF FOUND THEN DROP POLICY "Allow anon select reventa_productos_historial" ON public.reventa_productos_historial; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_productos_historial';
  IF FOUND THEN DROP POLICY "Allow anon insert reventa_productos_historial" ON public.reventa_productos_historial; END IF;
END $$;

ALTER TABLE public.reventa_productos_historial ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reventa_productos_historial" ON public.reventa_productos_historial FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_productos_historial" ON public.reventa_productos_historial FOR INSERT WITH CHECK (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_plantillas';
  IF FOUND THEN DROP POLICY "Allow anon select reventa_plantillas" ON public.reventa_plantillas; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_plantillas';
  IF FOUND THEN DROP POLICY "Allow anon insert reventa_plantillas" ON public.reventa_plantillas; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_plantillas';
  IF FOUND THEN DROP POLICY "Allow anon update reventa_plantillas" ON public.reventa_plantillas; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_plantillas';
  IF FOUND THEN DROP POLICY "Allow anon delete reventa_plantillas" ON public.reventa_plantillas; END IF;
END $$;

ALTER TABLE public.reventa_plantillas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reventa_plantillas" ON public.reventa_plantillas FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_plantillas" ON public.reventa_plantillas FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_plantillas" ON public.reventa_plantillas FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_plantillas" ON public.reventa_plantillas FOR DELETE USING (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_plantilla_items';
  IF FOUND THEN DROP POLICY "Allow anon select reventa_plantilla_items" ON public.reventa_plantilla_items; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_plantilla_items';
  IF FOUND THEN DROP POLICY "Allow anon insert reventa_plantilla_items" ON public.reventa_plantilla_items; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_plantilla_items';
  IF FOUND THEN DROP POLICY "Allow anon update reventa_plantilla_items" ON public.reventa_plantilla_items; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_plantilla_items';
  IF FOUND THEN DROP POLICY "Allow anon delete reventa_plantilla_items" ON public.reventa_plantilla_items; END IF;
END $$;

ALTER TABLE public.reventa_plantilla_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reventa_plantilla_items" ON public.reventa_plantilla_items FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_plantilla_items" ON public.reventa_plantilla_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_plantilla_items" ON public.reventa_plantilla_items FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_plantilla_items" ON public.reventa_plantilla_items FOR DELETE USING (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_pedidos_dia';
  IF FOUND THEN DROP POLICY "Allow anon select reventa_pedidos_dia" ON public.reventa_pedidos_dia; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_pedidos_dia';
  IF FOUND THEN DROP POLICY "Allow anon insert reventa_pedidos_dia" ON public.reventa_pedidos_dia; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_pedidos_dia';
  IF FOUND THEN DROP POLICY "Allow anon update reventa_pedidos_dia" ON public.reventa_pedidos_dia; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_pedidos_dia';
  IF FOUND THEN DROP POLICY "Allow anon delete reventa_pedidos_dia" ON public.reventa_pedidos_dia; END IF;
END $$;

ALTER TABLE public.reventa_pedidos_dia ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reventa_pedidos_dia" ON public.reventa_pedidos_dia FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_pedidos_dia" ON public.reventa_pedidos_dia FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_pedidos_dia" ON public.reventa_pedidos_dia FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_pedidos_dia" ON public.reventa_pedidos_dia FOR DELETE USING (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_pedido_items';
  IF FOUND THEN DROP POLICY "Allow anon select reventa_pedido_items" ON public.reventa_pedido_items; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_pedido_items';
  IF FOUND THEN DROP POLICY "Allow anon insert reventa_pedido_items" ON public.reventa_pedido_items; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_pedido_items';
  IF FOUND THEN DROP POLICY "Allow anon update reventa_pedido_items" ON public.reventa_pedido_items; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_pedido_items';
  IF FOUND THEN DROP POLICY "Allow anon delete reventa_pedido_items" ON public.reventa_pedido_items; END IF;
END $$;

ALTER TABLE public.reventa_pedido_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select reventa_pedido_items" ON public.reventa_pedido_items FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_pedido_items" ON public.reventa_pedido_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_pedido_items" ON public.reventa_pedido_items FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_pedido_items" ON public.reventa_pedido_items FOR DELETE USING (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select variedad_precios';
  IF FOUND THEN DROP POLICY "Allow anon select variedad_precios" ON public.variedad_precios; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert variedad_precios';
  IF FOUND THEN DROP POLICY "Allow anon insert variedad_precios" ON public.variedad_precios; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon update variedad_precios';
  IF FOUND THEN DROP POLICY "Allow anon update variedad_precios" ON public.variedad_precios; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon delete variedad_precios';
  IF FOUND THEN DROP POLICY "Allow anon delete variedad_precios" ON public.variedad_precios; END IF;
END $$;

ALTER TABLE public.variedad_precios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select variedad_precios" ON public.variedad_precios FOR SELECT USING (true);
CREATE POLICY "Allow anon insert variedad_precios" ON public.variedad_precios FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update variedad_precios" ON public.variedad_precios FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete variedad_precios" ON public.variedad_precios FOR DELETE USING (true);

DO $$
BEGIN
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon select variedad_precios_historial';
  IF FOUND THEN DROP POLICY "Allow anon select variedad_precios_historial" ON public.variedad_precios_historial; END IF;
  PERFORM 1 FROM pg_policy WHERE polname = 'Allow anon insert variedad_precios_historial';
  IF FOUND THEN DROP POLICY "Allow anon insert variedad_precios_historial" ON public.variedad_precios_historial; END IF;
END $$;

ALTER TABLE public.variedad_precios_historial ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow anon select variedad_precios_historial" ON public.variedad_precios_historial FOR SELECT USING (true);
CREATE POLICY "Allow anon insert variedad_precios_historial" ON public.variedad_precios_historial FOR INSERT WITH CHECK (true);
