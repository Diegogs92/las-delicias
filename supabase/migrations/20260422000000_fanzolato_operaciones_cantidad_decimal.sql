-- Permite cantidades decimales en operaciones de Fanzolato (ej: 1.5 kg)
ALTER TABLE fanzolato_operaciones
  ALTER COLUMN cantidad TYPE NUMERIC(10, 3);
