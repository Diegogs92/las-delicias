-- Migration: registrar ajustes de pagos de reventa (a favor o faltante)

CREATE TABLE IF NOT EXISTS public.reventa_pagos_ajustes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id UUID NOT NULL REFERENCES public.reventa_clientes(id) ON DELETE CASCADE,
  pedido_fecha DATE NOT NULL,
  alertar_en_fecha DATE NOT NULL,
  monto NUMERIC(12,2) NOT NULL,
  nota TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reventa_pagos_ajustes_cliente ON public.reventa_pagos_ajustes(cliente_id);
CREATE INDEX IF NOT EXISTS idx_reventa_pagos_ajustes_alertar ON public.reventa_pagos_ajustes(alertar_en_fecha);

-- RLS
ALTER TABLE public.reventa_pagos_ajustes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_pagos_ajustes' AND policyname = 'Allow anon select reventa_pagos_ajustes'
  ) THEN
    CREATE POLICY "Allow anon select reventa_pagos_ajustes" ON public.reventa_pagos_ajustes FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_pagos_ajustes' AND policyname = 'Allow anon insert reventa_pagos_ajustes'
  ) THEN
    CREATE POLICY "Allow anon insert reventa_pagos_ajustes" ON public.reventa_pagos_ajustes FOR INSERT WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_pagos_ajustes' AND policyname = 'Allow anon update reventa_pagos_ajustes'
  ) THEN
    CREATE POLICY "Allow anon update reventa_pagos_ajustes" ON public.reventa_pagos_ajustes FOR UPDATE USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reventa_pagos_ajustes' AND policyname = 'Allow anon delete reventa_pagos_ajustes'
  ) THEN
    CREATE POLICY "Allow anon delete reventa_pagos_ajustes" ON public.reventa_pagos_ajustes FOR DELETE USING (true);
  END IF;
END $$;
