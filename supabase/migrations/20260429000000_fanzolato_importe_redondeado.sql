ALTER TABLE fanzolato_operaciones
  ADD COLUMN IF NOT EXISTS importe_redondeado NUMERIC DEFAULT NULL;
