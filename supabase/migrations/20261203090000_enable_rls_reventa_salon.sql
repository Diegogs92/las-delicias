DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_clientes_salon') THEN
    DROP POLICY "Allow anon select reventa_clientes_salon" ON public.reventa_clientes_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_clientes_salon') THEN
    DROP POLICY "Allow anon insert reventa_clientes_salon" ON public.reventa_clientes_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_clientes_salon') THEN
    DROP POLICY "Allow anon update reventa_clientes_salon" ON public.reventa_clientes_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_clientes_salon') THEN
    DROP POLICY "Allow anon delete reventa_clientes_salon" ON public.reventa_clientes_salon;
  END IF;
END $$;

ALTER TABLE public.reventa_clientes_salon ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon select reventa_clientes_salon"
  ON public.reventa_clientes_salon FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_clientes_salon"
  ON public.reventa_clientes_salon FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_clientes_salon"
  ON public.reventa_clientes_salon FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_clientes_salon"
  ON public.reventa_clientes_salon FOR DELETE USING (true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_pedidos_salon') THEN
    DROP POLICY "Allow anon select reventa_pedidos_salon" ON public.reventa_pedidos_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_pedidos_salon') THEN
    DROP POLICY "Allow anon insert reventa_pedidos_salon" ON public.reventa_pedidos_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_pedidos_salon') THEN
    DROP POLICY "Allow anon update reventa_pedidos_salon" ON public.reventa_pedidos_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_pedidos_salon') THEN
    DROP POLICY "Allow anon delete reventa_pedidos_salon" ON public.reventa_pedidos_salon;
  END IF;
END $$;

ALTER TABLE public.reventa_pedidos_salon ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon select reventa_pedidos_salon"
  ON public.reventa_pedidos_salon FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_pedidos_salon"
  ON public.reventa_pedidos_salon FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_pedidos_salon"
  ON public.reventa_pedidos_salon FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_pedidos_salon"
  ON public.reventa_pedidos_salon FOR DELETE USING (true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_pedido_salon_items') THEN
    DROP POLICY "Allow anon select reventa_pedido_salon_items" ON public.reventa_pedido_salon_items;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_pedido_salon_items') THEN
    DROP POLICY "Allow anon insert reventa_pedido_salon_items" ON public.reventa_pedido_salon_items;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_pedido_salon_items') THEN
    DROP POLICY "Allow anon update reventa_pedido_salon_items" ON public.reventa_pedido_salon_items;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_pedido_salon_items') THEN
    DROP POLICY "Allow anon delete reventa_pedido_salon_items" ON public.reventa_pedido_salon_items;
  END IF;
END $$;

ALTER TABLE public.reventa_pedido_salon_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon select reventa_pedido_salon_items"
  ON public.reventa_pedido_salon_items FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_pedido_salon_items"
  ON public.reventa_pedido_salon_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_pedido_salon_items"
  ON public.reventa_pedido_salon_items FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_pedido_salon_items"
  ON public.reventa_pedido_salon_items FOR DELETE USING (true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_pagos_salon') THEN
    DROP POLICY "Allow anon select reventa_pagos_salon" ON public.reventa_pagos_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_pagos_salon') THEN
    DROP POLICY "Allow anon insert reventa_pagos_salon" ON public.reventa_pagos_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_pagos_salon') THEN
    DROP POLICY "Allow anon update reventa_pagos_salon" ON public.reventa_pagos_salon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_pagos_salon') THEN
    DROP POLICY "Allow anon delete reventa_pagos_salon" ON public.reventa_pagos_salon;
  END IF;
END $$;

ALTER TABLE public.reventa_pagos_salon ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon select reventa_pagos_salon"
  ON public.reventa_pagos_salon FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_pagos_salon"
  ON public.reventa_pagos_salon FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_pagos_salon"
  ON public.reventa_pagos_salon FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_pagos_salon"
  ON public.reventa_pagos_salon FOR DELETE USING (true);
