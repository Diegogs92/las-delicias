BEGIN;

-- -----------------------------------------------------------------
-- Tables: empleados_* + calendario_dias
-- Goal: safe optimization (no deletes, no historical data breakage)
-- -----------------------------------------------------------------

-- =========================
-- empleados_periodos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_periodos_rango_fechas_valido'
      AND conrelid = 'public.empleados_periodos'::regclass
  ) THEN
    ALTER TABLE public.empleados_periodos
      ADD CONSTRAINT empleados_periodos_rango_fechas_valido
      CHECK (fecha_fin >= fecha_inicio) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_periodos_fechas
  ON public.empleados_periodos (fecha_inicio, fecha_fin);

CREATE INDEX IF NOT EXISTS idx_empleados_periodos_creado_at
  ON public.empleados_periodos (creado_at DESC);

-- =========================
-- empleados_planillas
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planillas_llegadas_tarde_nonneg'
      AND conrelid = 'public.empleados_planillas'::regclass
  ) THEN
    ALTER TABLE public.empleados_planillas
      ADD CONSTRAINT empleados_planillas_llegadas_tarde_nonneg
      CHECK (llegadas_tarde >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planillas_faltas_con_cert_nonneg'
      AND conrelid = 'public.empleados_planillas'::regclass
  ) THEN
    ALTER TABLE public.empleados_planillas
      ADD CONSTRAINT empleados_planillas_faltas_con_cert_nonneg
      CHECK (faltas_con_cert >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planillas_faltas_sin_cert_nonneg'
      AND conrelid = 'public.empleados_planillas'::regclass
  ) THEN
    ALTER TABLE public.empleados_planillas
      ADD CONSTRAINT empleados_planillas_faltas_sin_cert_nonneg
      CHECK (faltas_sin_cert >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planillas_vacaciones_nonneg'
      AND conrelid = 'public.empleados_planillas'::regclass
  ) THEN
    ALTER TABLE public.empleados_planillas
      ADD CONSTRAINT empleados_planillas_vacaciones_nonneg
      CHECK (vacaciones >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planillas_feriados_nonneg'
      AND conrelid = 'public.empleados_planillas'::regclass
  ) THEN
    ALTER TABLE public.empleados_planillas
      ADD CONSTRAINT empleados_planillas_feriados_nonneg
      CHECK (feriados >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planillas_anticipos_vales_nonneg'
      AND conrelid = 'public.empleados_planillas'::regclass
  ) THEN
    ALTER TABLE public.empleados_planillas
      ADD CONSTRAINT empleados_planillas_anticipos_vales_nonneg
      CHECK (anticipos_vales >= 0) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planillas_descuento_aplicado_nonneg'
      AND conrelid = 'public.empleados_planillas'::regclass
  ) THEN
    ALTER TABLE public.empleados_planillas
      ADD CONSTRAINT empleados_planillas_descuento_aplicado_nonneg
      CHECK (descuento_aplicado >= 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_planillas_periodo_bloqueado
  ON public.empleados_planillas (periodo_id, bloqueado);

CREATE INDEX IF NOT EXISTS idx_empleados_planillas_created_at
  ON public.empleados_planillas (created_at DESC);

-- =========================
-- empleados_planilla_dias
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_planilla_dias_fecha_hasta_ge_fecha'
      AND conrelid = 'public.empleados_planilla_dias'::regclass
  ) THEN
    ALTER TABLE public.empleados_planilla_dias
      ADD CONSTRAINT empleados_planilla_dias_fecha_hasta_ge_fecha
      CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_planilla_dias_periodo_fecha
  ON public.empleados_planilla_dias (periodo_id, fecha);

CREATE INDEX IF NOT EXISTS idx_empleados_planilla_dias_created_at
  ON public.empleados_planilla_dias (created_at DESC);

-- =========================
-- empleados_consumos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_consumos_monto_nonneg'
      AND conrelid = 'public.empleados_consumos'::regclass
  ) THEN
    ALTER TABLE public.empleados_consumos
      ADD CONSTRAINT empleados_consumos_monto_nonneg
      CHECK (monto >= 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_consumos_periodo_fecha
  ON public.empleados_consumos (periodo_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_empleados_consumos_created_at
  ON public.empleados_consumos (created_at DESC);

-- =========================
-- empleados_vales
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_vales_monto_nonneg'
      AND conrelid = 'public.empleados_vales'::regclass
  ) THEN
    ALTER TABLE public.empleados_vales
      ADD CONSTRAINT empleados_vales_monto_nonneg
      CHECK (monto >= 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_vales_periodo_fecha
  ON public.empleados_vales (periodo_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_empleados_vales_created_at
  ON public.empleados_vales (created_at DESC);

-- =========================
-- empleados_asistencias
-- =========================

CREATE INDEX IF NOT EXISTS idx_empleados_asistencias_fecha
  ON public.empleados_asistencias (fecha);

CREATE INDEX IF NOT EXISTS idx_empleados_asistencias_created_at
  ON public.empleados_asistencias (created_at DESC);

-- =========================
-- empleados_adelantos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_adelantos_monto_nonneg'
      AND conrelid = 'public.empleados_adelantos'::regclass
  ) THEN
    ALTER TABLE public.empleados_adelantos
      ADD CONSTRAINT empleados_adelantos_monto_nonneg
      CHECK (monto >= 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_adelantos_created_at
  ON public.empleados_adelantos (created_at DESC);

-- =========================
-- empleados_sueldos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_sueldos_periodo_valido'
      AND conrelid = 'public.empleados_sueldos'::regclass
  ) THEN
    ALTER TABLE public.empleados_sueldos
      ADD CONSTRAINT empleados_sueldos_periodo_valido
      CHECK (periodo_fin >= periodo_inicio) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_sueldos_sueldo_base_nonneg'
      AND conrelid = 'public.empleados_sueldos'::regclass
  ) THEN
    ALTER TABLE public.empleados_sueldos
      ADD CONSTRAINT empleados_sueldos_sueldo_base_nonneg
      CHECK (sueldo_base >= 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_sueldos_created_at
  ON public.empleados_sueldos (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_empleados_sueldos_pagado_at
  ON public.empleados_sueldos (pagado_at DESC);

-- =========================
-- empleados_aguinaldos
-- =========================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_aguinaldos_anio_reasonable'
      AND conrelid = 'public.empleados_aguinaldos'::regclass
  ) THEN
    ALTER TABLE public.empleados_aguinaldos
      ADD CONSTRAINT empleados_aguinaldos_anio_reasonable
      CHECK (anio BETWEEN 2000 AND 2100) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_aguinaldos_semestre_valido'
      AND conrelid = 'public.empleados_aguinaldos'::regclass
  ) THEN
    ALTER TABLE public.empleados_aguinaldos
      ADD CONSTRAINT empleados_aguinaldos_semestre_valido
      CHECK (semestre IN (1, 2)) NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empleados_aguinaldos_monto_nonneg'
      AND conrelid = 'public.empleados_aguinaldos'::regclass
  ) THEN
    ALTER TABLE public.empleados_aguinaldos
      ADD CONSTRAINT empleados_aguinaldos_monto_nonneg
      CHECK (monto >= 0) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_empleados_aguinaldos_created_at
  ON public.empleados_aguinaldos (created_at DESC);

-- =========================
-- empleados_turnos
-- =========================

CREATE INDEX IF NOT EXISTS idx_empleados_turnos_empleado_fecha
  ON public.empleados_turnos (empleado_id, fecha DESC);

CREATE INDEX IF NOT EXISTS idx_empleados_turnos_created_at
  ON public.empleados_turnos (created_at DESC);

-- =========================
-- calendario_dias
-- =========================

CREATE INDEX IF NOT EXISTS idx_calendario_dias_flags_fecha
  ON public.calendario_dias (es_inhabil, es_feriado, fecha);

CREATE INDEX IF NOT EXISTS idx_calendario_dias_created_at
  ON public.calendario_dias (created_at DESC);

COMMIT;
