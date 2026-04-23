-- Soporte para ventas con múltiples productos y dos medios de pago
ALTER TABLE fanzolato_operaciones
  ADD COLUMN IF NOT EXISTS items    JSONB,
  ADD COLUMN IF NOT EXISTS medio2   TEXT,
  ADD COLUMN IF NOT EXISTS importe2 NUMERIC(12, 2);

-- cantidad puede ser null (ventas multi-producto no usan este campo)
ALTER TABLE fanzolato_operaciones
  ALTER COLUMN cantidad DROP NOT NULL;

DROP INDEX IF EXISTS fanzolato_operaciones_tipo_idx;
CREATE INDEX IF NOT EXISTS fanzolato_operaciones_tipo_idx ON fanzolato_operaciones (tipo);
