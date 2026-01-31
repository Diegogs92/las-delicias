CREATE TABLE IF NOT EXISTS public.reventa_pagos_salon_historial (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_cliente_id uuid NOT NULL REFERENCES public.reventa_clientes_salon(id) ON DELETE CASCADE,
  mes date NOT NULL,
  monto_pagado numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reventa_pagos_salon_historial_mes_idx
  ON public.reventa_pagos_salon_historial (mes);

CREATE INDEX IF NOT EXISTS reventa_pagos_salon_historial_cliente_idx
  ON public.reventa_pagos_salon_historial (salon_cliente_id);

ALTER TABLE public.reventa_pagos_salon_historial ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reventa_pagos_salon_historial'
      AND policyname = 'Allow anon select reventa_pagos_salon_historial'
  ) THEN
    CREATE POLICY "Allow anon select reventa_pagos_salon_historial"
      ON public.reventa_pagos_salon_historial
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reventa_pagos_salon_historial'
      AND policyname = 'Allow anon insert reventa_pagos_salon_historial'
  ) THEN
    CREATE POLICY "Allow anon insert reventa_pagos_salon_historial"
      ON public.reventa_pagos_salon_historial
      FOR INSERT
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reventa_pagos_salon_historial'
      AND policyname = 'Allow anon update reventa_pagos_salon_historial'
  ) THEN
    CREATE POLICY "Allow anon update reventa_pagos_salon_historial"
      ON public.reventa_pagos_salon_historial
      FOR UPDATE
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reventa_pagos_salon_historial'
      AND policyname = 'Allow anon delete reventa_pagos_salon_historial'
  ) THEN
    CREATE POLICY "Allow anon delete reventa_pagos_salon_historial"
      ON public.reventa_pagos_salon_historial
      FOR DELETE
      USING (true);
  END IF;
END $$;
