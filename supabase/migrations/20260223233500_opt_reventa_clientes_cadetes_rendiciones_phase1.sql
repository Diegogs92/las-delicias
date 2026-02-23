BEGIN;

-- -----------------------------------------------------------------
-- Tablas: reventa_clientes + reventa_cadetes + reventa_rendiciones_cadetes
-- Objetivo: optimización segura (sin borrado y sin romper históricos)
-- -----------------------------------------------------------------

-- =========================
-- reventa_clientes
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_clientes_nombre_not_blank'
      AND conrelid = 'public.reventa_clientes'::regclass
  ) THEN
    ALTER TABLE public.reventa_clientes
      ADD CONSTRAINT reventa_clientes_nombre_not_blank
      CHECK (length(btrim(nombre)) > 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_clientes_bloqueado_fecha_coherente'
      AND conrelid = 'public.reventa_clientes'::regclass
  ) THEN
    ALTER TABLE public.reventa_clientes
      ADD CONSTRAINT reventa_clientes_bloqueado_fecha_coherente
      CHECK (
        (bloqueado = false) OR (bloqueado = true AND bloqueado_at IS NOT NULL)
      ) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_clientes_updated_at
  ON public.reventa_clientes (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_clientes_bloqueado_updated_at
  ON public.reventa_clientes (bloqueado, updated_at DESC);

-- =========================
-- reventa_cadetes
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_cadetes_nombre_not_blank'
      AND conrelid = 'public.reventa_cadetes'::regclass
  ) THEN
    ALTER TABLE public.reventa_cadetes
      ADD CONSTRAINT reventa_cadetes_nombre_not_blank
      CHECK (length(btrim(nombre)) > 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_cadetes_updated_at
  ON public.reventa_cadetes (updated_at DESC);

-- =========================
-- reventa_rendiciones_cadetes
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_rendiciones_cadetes_monto_esperado_nonneg'
      AND conrelid = 'public.reventa_rendiciones_cadetes'::regclass
  ) THEN
    ALTER TABLE public.reventa_rendiciones_cadetes
      ADD CONSTRAINT reventa_rendiciones_cadetes_monto_esperado_nonneg
      CHECK (monto_esperado >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_rendiciones_cadetes_monto_rendido_nonneg'
      AND conrelid = 'public.reventa_rendiciones_cadetes'::regclass
  ) THEN
    ALTER TABLE public.reventa_rendiciones_cadetes
      ADD CONSTRAINT reventa_rendiciones_cadetes_monto_rendido_nonneg
      CHECK (monto_rendido >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reventa_rendiciones_cadetes_fecha_reasonable'
      AND conrelid = 'public.reventa_rendiciones_cadetes'::regclass
  ) THEN
    ALTER TABLE public.reventa_rendiciones_cadetes
      ADD CONSTRAINT reventa_rendiciones_cadetes_fecha_reasonable
      CHECK (fecha <= (CURRENT_DATE + INTERVAL '20 years')::date) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reventa_rendiciones_cadetes_cadete_fecha
  ON public.reventa_rendiciones_cadetes (cadete_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_rendiciones_cadetes_rendido_at
  ON public.reventa_rendiciones_cadetes (rendido_at DESC);

CREATE INDEX IF NOT EXISTS idx_reventa_rendiciones_cadetes_updated_at
  ON public.reventa_rendiciones_cadetes (updated_at DESC);

COMMIT;
