-- Crear tabla para promociones en pedidos de reventa
CREATE TABLE IF NOT EXISTS public.reventa_pedido_promociones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID NOT NULL REFERENCES public.reventa_pedidos_dia(id) ON DELETE CASCADE,
  promocion_id UUID NOT NULL REFERENCES public.promociones(id) ON DELETE RESTRICT,
  cantidad NUMERIC(10, 2) NOT NULL CHECK (cantidad > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pedido_id, promocion_id)
);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_promociones_pedido
  ON public.reventa_pedido_promociones(pedido_id);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_promociones_promocion
  ON public.reventa_pedido_promociones(promocion_id);

DROP TRIGGER IF EXISTS reventa_pedido_promociones_set_updated_at ON public.reventa_pedido_promociones;

CREATE TRIGGER reventa_pedido_promociones_set_updated_at
BEFORE UPDATE ON public.reventa_pedido_promociones
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.reventa_pedido_promociones ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon select reventa_pedido_promociones'
  ) THEN
    DROP POLICY "Allow anon select reventa_pedido_promociones" ON public.reventa_pedido_promociones;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon insert reventa_pedido_promociones'
  ) THEN
    DROP POLICY "Allow anon insert reventa_pedido_promociones" ON public.reventa_pedido_promociones;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon update reventa_pedido_promociones'
  ) THEN
    DROP POLICY "Allow anon update reventa_pedido_promociones" ON public.reventa_pedido_promociones;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policy WHERE polname = 'Allow anon delete reventa_pedido_promociones'
  ) THEN
    DROP POLICY "Allow anon delete reventa_pedido_promociones" ON public.reventa_pedido_promociones;
  END IF;
END $$;

CREATE POLICY "Allow anon select reventa_pedido_promociones"
  ON public.reventa_pedido_promociones FOR SELECT USING (true);
CREATE POLICY "Allow anon insert reventa_pedido_promociones"
  ON public.reventa_pedido_promociones FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow anon update reventa_pedido_promociones"
  ON public.reventa_pedido_promociones FOR UPDATE USING (true);
CREATE POLICY "Allow anon delete reventa_pedido_promociones"
  ON public.reventa_pedido_promociones FOR DELETE USING (true);
