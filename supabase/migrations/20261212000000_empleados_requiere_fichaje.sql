-- Permite marcar empleados que no deben fichar (ej. dueños, roles administrativos).
-- Se excluyen del panel de asistencias y no pueden marcar entrada/salida en /fichar.

BEGIN;

ALTER TABLE public.empleados
  ADD COLUMN IF NOT EXISTS requiere_fichaje BOOLEAN NOT NULL DEFAULT true;

COMMIT;
