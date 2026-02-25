BEGIN;

ALTER TABLE public.gastos
  ADD COLUMN IF NOT EXISTS fecha DATE;

UPDATE public.gastos
SET fecha = make_date(anio, mes, 1)
WHERE fecha IS NULL;

ALTER TABLE public.gastos
  ALTER COLUMN fecha SET DEFAULT CURRENT_DATE;

UPDATE public.gastos
SET
  anio = EXTRACT(YEAR FROM fecha)::int,
  mes = EXTRACT(MONTH FROM fecha)::int
WHERE fecha IS NOT NULL;

ALTER TABLE public.gastos
  ALTER COLUMN fecha SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_gastos_fecha ON public.gastos (fecha DESC);

CREATE TABLE IF NOT EXISTS public.gastos_conceptos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT gastos_conceptos_nombre_not_blank CHECK (length(btrim(nombre)) > 0)
);

CREATE TABLE IF NOT EXISTS public.gastos_formas_pago (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT gastos_formas_pago_nombre_not_blank CHECK (length(btrim(nombre)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_gastos_conceptos_nombre ON public.gastos_conceptos (nombre);
CREATE INDEX IF NOT EXISTS idx_gastos_formas_pago_nombre ON public.gastos_formas_pago (nombre);

INSERT INTO public.gastos_conceptos (nombre)
SELECT v.nombre
FROM (
  VALUES
    ('Casa'),
    ('Cuenta Marcela'),
    ('Gastos generales'),
    ('Gastos sucursal'),
    ('Mantenimiento'),
    ('Otros gastos Panaderia'),
    ('Semanal'),
    ('Gastos personales'),
    ('Proveedores'),
    ('Servicios Panaderia')
) AS v(nombre)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.gastos_formas_pago (nombre)
SELECT v.nombre
FROM (
  VALUES
    ('Cheque BBVA'),
    ('Deposito Macro'),
    ('Efectivo'),
    ('Transferencia Macro'),
    ('Transferencia SAS'),
    ('Transferencia Mercado Pago Panaderia'),
    ('Transferencia Mercado Pago Yerba Buena'),
    ('Transferencia BBVA'),
    ('Servicios Panaderia')
) AS v(nombre)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.gastos_conceptos (nombre)
SELECT DISTINCT btrim(g.concepto)
FROM public.gastos g
WHERE g.concepto IS NOT NULL AND length(btrim(g.concepto)) > 0
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.gastos_formas_pago (nombre)
SELECT DISTINCT btrim(g.forma_pago)
FROM public.gastos g
WHERE g.forma_pago IS NOT NULL AND length(btrim(g.forma_pago)) > 0
ON CONFLICT (nombre) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'set_updated_at'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'gastos_conceptos_set_updated_at'
    ) THEN
      CREATE TRIGGER gastos_conceptos_set_updated_at
      BEFORE UPDATE ON public.gastos_conceptos
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'gastos_formas_pago_set_updated_at'
    ) THEN
      CREATE TRIGGER gastos_formas_pago_set_updated_at
      BEFORE UPDATE ON public.gastos_formas_pago
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
  END IF;
END $$;

ALTER TABLE public.gastos_conceptos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gastos_formas_pago ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gastos_conceptos' AND policyname = 'Allow anon all gastos_conceptos'
  ) THEN
    CREATE POLICY "Allow anon all gastos_conceptos" ON public.gastos_conceptos
      FOR ALL USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'gastos_formas_pago' AND policyname = 'Allow anon all gastos_formas_pago'
  ) THEN
    CREATE POLICY "Allow anon all gastos_formas_pago" ON public.gastos_formas_pago
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

COMMIT;
