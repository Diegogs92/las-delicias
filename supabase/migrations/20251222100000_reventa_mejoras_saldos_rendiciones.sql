-- Migration: Mejoras de saldos, bloqueo de clientes y rendiciones de cadetes
-- Date: 2025-12-22
-- Description: Agrega funcionalidad de bloqueo por deudas y tracking de rendiciones de cadetes

-- 1. Agregar campos de bloqueo a clientes
ALTER TABLE public.reventa_clientes
  ADD COLUMN IF NOT EXISTS bloqueado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bloqueado_razon TEXT,
  ADD COLUMN IF NOT EXISTS bloqueado_at TIMESTAMPTZ;

COMMENT ON COLUMN public.reventa_clientes.bloqueado IS 'Indica si el cliente está bloqueado por deudas';
COMMENT ON COLUMN public.reventa_clientes.bloqueado_razon IS 'Razón del bloqueo (ej: "Deuda de $3,500")';
COMMENT ON COLUMN public.reventa_clientes.bloqueado_at IS 'Fecha y hora del bloqueo';

-- 2. Crear tabla de rendiciones de cadetes
CREATE TABLE IF NOT EXISTS public.reventa_rendiciones_cadetes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cadete_id UUID REFERENCES public.reventa_cadetes(id) ON DELETE SET NULL,
  fecha DATE NOT NULL,
  monto_esperado NUMERIC(10,2) NOT NULL,
  monto_rendido NUMERIC(10,2) NOT NULL,
  diferencia NUMERIC(10,2) GENERATED ALWAYS AS (monto_rendido - monto_esperado) STORED,
  notas TEXT,
  rendido_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(cadete_id, fecha)
);

COMMENT ON TABLE public.reventa_rendiciones_cadetes IS 'Registro de rendiciones diarias de cadetes';
COMMENT ON COLUMN public.reventa_rendiciones_cadetes.monto_esperado IS 'Monto total que el cadete debía rendir (entregas - egresos)';
COMMENT ON COLUMN public.reventa_rendiciones_cadetes.monto_rendido IS 'Monto efectivamente rendido por el cadete';
COMMENT ON COLUMN public.reventa_rendiciones_cadetes.diferencia IS 'Diferencia automática (rendido - esperado)';

-- 3. Trigger para updated_at en rendiciones
CREATE OR REPLACE FUNCTION public.reventa_rendiciones_cadetes_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_rendiciones_cadetes_updated_at'
  ) THEN
    CREATE TRIGGER reventa_rendiciones_cadetes_updated_at
    BEFORE UPDATE ON public.reventa_rendiciones_cadetes
    FOR EACH ROW EXECUTE FUNCTION public.reventa_rendiciones_cadetes_set_updated_at();
  END IF;
END $$;

-- 4. Índices para mejorar performance
CREATE INDEX IF NOT EXISTS idx_reventa_clientes_bloqueado ON public.reventa_clientes(bloqueado) WHERE bloqueado = true;
CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_entregado ON public.reventa_pedidos_dia(entregado);
CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_fecha_entrega ON public.reventa_pedidos_dia(fecha_entrega);
CREATE INDEX IF NOT EXISTS idx_reventa_pedidos_fecha_cliente ON public.reventa_pedidos_dia(fecha_entrega, cliente_id);
CREATE INDEX IF NOT EXISTS idx_reventa_pagos_cliente_fecha ON public.reventa_pagos_ajustes(cliente_id, pedido_fecha);
CREATE INDEX IF NOT EXISTS idx_reventa_pagos_alertar_fecha ON public.reventa_pagos_ajustes(alertar_en_fecha) WHERE alertar_en_fecha IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_reventa_rendiciones_cadete ON public.reventa_rendiciones_cadetes(cadete_id);
CREATE INDEX IF NOT EXISTS idx_reventa_rendiciones_fecha ON public.reventa_rendiciones_cadetes(fecha);

-- 5. RLS para rendiciones de cadetes
ALTER TABLE public.reventa_rendiciones_cadetes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reventa_rendiciones_cadetes' AND policyname = 'Allow anon all reventa_rendiciones_cadetes'
  ) THEN
    CREATE POLICY "Allow anon all reventa_rendiciones_cadetes" ON public.reventa_rendiciones_cadetes
    FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 6. Función helper para obtener saldo de cliente
CREATE OR REPLACE FUNCTION public.get_cliente_saldo(p_cliente_id UUID)
RETURNS NUMERIC AS $$
DECLARE
  v_saldo NUMERIC;
BEGIN
  SELECT COALESCE(SUM(monto), 0)
  INTO v_saldo
  FROM public.reventa_pagos_ajustes
  WHERE cliente_id = p_cliente_id;

  RETURN v_saldo;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION public.get_cliente_saldo IS 'Obtiene el saldo actual de un cliente (positivo = a favor, negativo = deuda)';

-- 7. Función helper para verificar si cliente está bloqueado
CREATE OR REPLACE FUNCTION public.cliente_puede_entregar(p_cliente_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  v_bloqueado BOOLEAN;
BEGIN
  SELECT bloqueado
  INTO v_bloqueado
  FROM public.reventa_clientes
  WHERE id = p_cliente_id;

  RETURN NOT COALESCE(v_bloqueado, false);
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION public.cliente_puede_entregar IS 'Verifica si un cliente puede recibir entregas (no está bloqueado)';

-- 8. Vista para resumen de saldos de clientes
CREATE OR REPLACE VIEW public.reventa_clientes_saldos AS
SELECT
  c.id,
  c.nombre,
  c.bloqueado,
  c.bloqueado_razon,
  c.bloqueado_at,
  COALESCE(SUM(pa.monto), 0) AS saldo_total,
  CASE
    WHEN COALESCE(SUM(pa.monto), 0) > 0 THEN 'a_favor'
    WHEN COALESCE(SUM(pa.monto), 0) < 0 THEN 'deuda'
    ELSE 'al_dia'
  END AS estado_saldo,
  COUNT(DISTINCT pd.id) FILTER (WHERE pd.entregado = true) AS total_entregas
FROM public.reventa_clientes c
LEFT JOIN public.reventa_pagos_ajustes pa ON pa.cliente_id = c.id
LEFT JOIN public.reventa_pedidos_dia pd ON pd.cliente_id = c.id
GROUP BY c.id, c.nombre, c.bloqueado, c.bloqueado_razon, c.bloqueado_at
ORDER BY c.nombre;

COMMENT ON VIEW public.reventa_clientes_saldos IS 'Vista con resumen de saldos y estado de cada cliente';
