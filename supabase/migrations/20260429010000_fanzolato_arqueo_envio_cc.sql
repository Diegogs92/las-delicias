ALTER TABLE fanzolato_arqueos
  ADD COLUMN IF NOT EXISTS monto_enviado_cc NUMERIC DEFAULT NULL;
