-- Migration: plantillas e instancias diarias para reventa
-- Date: 2025-02-22

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Tabla de plantillas por cliente (una por cliente)
CREATE TABLE IF NOT EXISTS public.reventa_plantillas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID NOT NULL REFERENCES public.reventa_clientes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cliente_id)
);

CREATE OR REPLACE FUNCTION public.reventa_plantillas_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_plantillas_updated_at'
  ) THEN
    CREATE TRIGGER reventa_plantillas_updated_at
    BEFORE UPDATE ON public.reventa_plantillas
    FOR EACH ROW EXECUTE FUNCTION public.reventa_plantillas_set_updated_at();
  END IF;
END; $$;

-- Items de plantilla
CREATE TABLE IF NOT EXISTS public.reventa_plantilla_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plantilla_id UUID NOT NULL REFERENCES public.reventa_plantillas(id) ON DELETE CASCADE,
  producto_id UUID NOT NULL REFERENCES public.reventa_productos(id) ON DELETE RESTRICT,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (plantilla_id, producto_id)
);

CREATE INDEX IF NOT EXISTS idx_reventa_plantilla_items_plantilla ON public.reventa_plantilla_items(plantilla_id);

CREATE OR REPLACE FUNCTION public.reventa_plantilla_items_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_plantilla_items_updated_at'
  ) THEN
    CREATE TRIGGER reventa_plantilla_items_updated_at
    BEFORE UPDATE ON public.reventa_plantilla_items
    FOR EACH ROW EXECUTE FUNCTION public.reventa_plantilla_items_set_updated_at();
  END IF;
END; $$;

-- Pedido diario generado a partir de la plantilla
CREATE TABLE IF NOT EXISTS public.reventa_pedidos_dia (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID NOT NULL REFERENCES public.reventa_clientes(id) ON DELETE CASCADE,
  fecha_entrega DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cliente_id, fecha_entrega)
);

CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_dia_cliente_fecha ON public.reventa_pedidos_dia(cliente_id, fecha_entrega);

CREATE OR REPLACE FUNCTION public.reventa_pedidos_dia_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_pedidos_dia_updated_at'
  ) THEN
    CREATE TRIGGER reventa_pedidos_dia_updated_at
    BEFORE UPDATE ON public.reventa_pedidos_dia
    FOR EACH ROW EXECUTE FUNCTION public.reventa_pedidos_dia_set_updated_at();
  END IF;
END; $$;

-- Items del pedido diario
CREATE TABLE IF NOT EXISTS public.reventa_pedido_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID NOT NULL REFERENCES public.reventa_pedidos_dia(id) ON DELETE CASCADE,
  producto_id UUID NOT NULL REFERENCES public.reventa_productos(id) ON DELETE RESTRICT,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pedido_id, producto_id)
);

CREATE INDEX IF NOT EXISTS idx_reventa_pedido_items_pedido ON public.reventa_pedido_items(pedido_id);

CREATE OR REPLACE FUNCTION public.reventa_pedido_items_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_pedido_items_updated_at'
  ) THEN
    CREATE TRIGGER reventa_pedido_items_updated_at
    BEFORE UPDATE ON public.reventa_pedido_items
    FOR EACH ROW EXECUTE FUNCTION public.reventa_pedido_items_set_updated_at();
  END IF;
END; $$;
