-- Migration: corregir trigger de historial de reventa_productos para evitar FK antes de insertar
-- Date: 2025-03-04

-- Mover trigger a AFTER INSERT/UPDATE para que exista la fila referenciada antes de registrar historial
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'reventa_productos_log_historial'
  ) THEN
    DROP TRIGGER reventa_productos_log_historial ON public.reventa_productos;
  END IF;
END;
$$;

CREATE TRIGGER reventa_productos_log_historial
AFTER INSERT OR UPDATE ON public.reventa_productos
FOR EACH ROW EXECUTE FUNCTION public.reventa_productos_log_historial();
