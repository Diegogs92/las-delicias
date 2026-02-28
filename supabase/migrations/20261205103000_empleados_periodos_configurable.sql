BEGIN;

CREATE TABLE IF NOT EXISTS public.empleados_periodos_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anio int NOT NULL,
  mes int NOT NULL,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT empleados_periodos_config_anio_rango CHECK (anio BETWEEN 2000 AND 2100),
  CONSTRAINT empleados_periodos_config_mes_rango CHECK (mes BETWEEN 1 AND 12),
  CONSTRAINT empleados_periodos_config_rango_valido CHECK (fecha_inicio <= fecha_fin),
  CONSTRAINT empleados_periodos_config_mes_anio_unique UNIQUE (anio, mes)
);

CREATE INDEX IF NOT EXISTS idx_empleados_periodos_config_anio_mes
  ON public.empleados_periodos_config (anio, mes);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'set_updated_at'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'empleados_periodos_config_set_updated_at'
    ) THEN
      CREATE TRIGGER empleados_periodos_config_set_updated_at
      BEFORE UPDATE ON public.empleados_periodos_config
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
    END IF;
  END IF;
END $$;

ALTER TABLE public.empleados_periodos_config ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'empleados_periodos_config'
      AND policyname = 'Allow anon select empleados_periodos_config'
  ) THEN
    CREATE POLICY "Allow anon select empleados_periodos_config"
      ON public.empleados_periodos_config FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'empleados_periodos_config'
      AND policyname = 'Allow anon insert empleados_periodos_config'
  ) THEN
    CREATE POLICY "Allow anon insert empleados_periodos_config"
      ON public.empleados_periodos_config FOR INSERT WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'empleados_periodos_config'
      AND policyname = 'Allow anon update empleados_periodos_config'
  ) THEN
    CREATE POLICY "Allow anon update empleados_periodos_config"
      ON public.empleados_periodos_config FOR UPDATE USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'empleados_periodos_config'
      AND policyname = 'Allow anon delete empleados_periodos_config'
  ) THEN
    CREATE POLICY "Allow anon delete empleados_periodos_config"
      ON public.empleados_periodos_config FOR DELETE USING (true);
  END IF;
END $$;

COMMIT;
