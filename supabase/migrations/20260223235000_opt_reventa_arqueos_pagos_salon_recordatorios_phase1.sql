BEGIN;

-- -----------------------------------------------------------------
-- Tables: reventa_arqueos + reventa_pagos_salon_historial + recordatorios
-- Goal: safe optimization (no deletes, no historical data breakage)
-- -----------------------------------------------------------------

-- =========================
-- reventa_arqueos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_arqueos_conteos_json_object'
      AND conrelid = 'public.reventa_arqueos'::regclass
  ) THEN
    ALTER TABLE public.reventa_arqueos
      ADD CONSTRAINT reventa_arqueos_conteos_json_object
      CHECK (jsonb_typeof(conteos) = 'object') NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_arqueos_fecha_reasonable'
      AND conrelid = 'public.reventa_arqueos'::regclass
  ) THEN
    ALTER TABLE public.reventa_arqueos
      ADD CONSTRAINT reventa_arqueos_fecha_reasonable
      CHECK (fecha <= (CURRENT_DATE + INTERVAL '20 years')::date) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_arqueos_updated_at
  ON public.reventa_arqueos (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_arqueos_created_at
  ON public.reventa_arqueos (created_at DESC);

-- =========================
-- reventa_pagos_salon_historial
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pagos_salon_historial_monto_nonneg'
      AND conrelid = 'public.reventa_pagos_salon_historial'::regclass
  ) THEN
    ALTER TABLE public.reventa_pagos_salon_historial
      ADD CONSTRAINT reventa_pagos_salon_historial_monto_nonneg
      CHECK (monto_pagado >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_pagos_salon_historial_mes_month_start'
      AND conrelid = 'public.reventa_pagos_salon_historial'::regclass
  ) THEN
    ALTER TABLE public.reventa_pagos_salon_historial
      ADD CONSTRAINT reventa_pagos_salon_historial_mes_month_start
      CHECK (mes = date_trunc('month', mes)::date) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_pagos_salon_historial_cliente_mes
  ON public.reventa_pagos_salon_historial (salon_cliente_id, mes DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_pagos_salon_historial_created_at
  ON public.reventa_pagos_salon_historial (created_at DESC);

-- =========================
-- recordatorios
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'recordatorios_titulo_not_blank'
      AND conrelid = 'public.recordatorios'::regclass
  ) THEN
    ALTER TABLE public.recordatorios
      ADD CONSTRAINT recordatorios_titulo_not_blank
      CHECK (length(btrim(titulo)) > 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'recordatorios_fecha_reasonable'
      AND conrelid = 'public.recordatorios'::regclass
  ) THEN
    ALTER TABLE public.recordatorios
      ADD CONSTRAINT recordatorios_fecha_reasonable
      CHECK (fecha <= (CURRENT_DATE + INTERVAL '20 years')::date) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_recordatorios_created_by_fecha
  ON public.recordatorios (created_by, fecha DESC, hora DESC);

CREATE INDEX IF NOT EXISTS idx_recordatorios_created_at
  ON public.recordatorios (created_at DESC);

COMMIT;
