-- Adjuntar certificado a una ausencia cargada desde Fichajes.
-- La tabla empleados_ausencias guarda la justificación (sin/con certificado, ART).
-- Cuando es "con_certificado" se permite subir el comprobante al bucket
-- empleados-documentos y guardar acá su URL pública.

BEGIN;

ALTER TABLE public.empleados_ausencias
  ADD COLUMN IF NOT EXISTS certificado_url TEXT;

COMMIT;
