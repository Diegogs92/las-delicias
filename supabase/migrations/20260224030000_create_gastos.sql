BEGIN;

CREATE TABLE IF NOT EXISTS public.gastos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anio INTEGER NOT NULL,
  mes INTEGER NOT NULL,
  concepto TEXT NOT NULL,
  detalle TEXT,
  forma_pago TEXT NOT NULL,
  monto NUMERIC(12,2) NOT NULL,
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT gastos_anio_rango CHECK (anio BETWEEN 2000 AND 2100),
  CONSTRAINT gastos_mes_rango CHECK (mes BETWEEN 1 AND 12),
  CONSTRAINT gastos_monto_no_negativo CHECK (monto >= 0),
  CONSTRAINT gastos_concepto_not_blank CHECK (length(btrim(concepto)) > 0),
  CONSTRAINT gastos_forma_pago_not_blank CHECK (length(btrim(forma_pago)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_gastos_anio_mes ON public.gastos (anio DESC, mes DESC);
CREATE INDEX IF NOT EXISTS idx_gastos_created_at ON public.gastos (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gastos_concepto ON public.gastos (concepto);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'set_updated_at'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'gastos_set_updated_at'
    ) THEN
      CREATE TRIGGER gastos_set_updated_at
      BEFORE UPDATE ON public.gastos
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
  END IF;
END $$;

ALTER TABLE public.gastos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gastos' AND policyname = 'Allow anon all gastos'
  ) THEN
    CREATE POLICY "Allow anon all gastos" ON public.gastos
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

COMMIT;
