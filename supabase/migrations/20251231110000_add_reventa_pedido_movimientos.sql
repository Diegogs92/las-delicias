-- Migration: movimientos de pedidos para clientes especiales
-- Date: 2025-12-31

CREATE TABLE IF NOT EXISTS public.reventa_pedido_movimientos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID NOT NULL REFERENCES public.reventa_pedidos_dia(id) ON DELETE CASCADE,
  cliente_id UUID NOT NULL REFERENCES public.reventa_clientes(id) ON DELETE CASCADE,
  fecha_entrega DATE NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('entrega', 'devolucion')),
  producto_id UUID NOT NULL REFERENCES public.reventa_productos(id) ON DELETE RESTRICT,
  cantidad NUMERIC(10, 2) NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(12, 2) NOT NULL,
  subtotal NUMERIC(12, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_movimientos_pedido
  ON public.reventa_pedido_movimientos(pedido_id);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_movimientos_cliente_fecha
  ON public.reventa_pedido_movimientos(cliente_id, fecha_entrega);

ALTER TABLE public.reventa_pedido_movimientos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reventa_pedido_movimientos'
      AND policyname = 'Allow anon select reventa_pedido_movimientos'
  ) THEN
    CREATE POLICY "Allow anon select reventa_pedido_movimientos"
      ON public.reventa_pedido_movimientos
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reventa_pedido_movimientos'
      AND policyname = 'Allow anon insert reventa_pedido_movimientos'
  ) THEN
    CREATE POLICY "Allow anon insert reventa_pedido_movimientos"
      ON public.reventa_pedido_movimientos
      FOR INSERT
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reventa_pedido_movimientos'
      AND policyname = 'Allow anon delete reventa_pedido_movimientos'
  ) THEN
    CREATE POLICY "Allow anon delete reventa_pedido_movimientos"
      ON public.reventa_pedido_movimientos
      FOR DELETE
      USING (true);
  END IF;
END $$;
