BEGIN;

-- ---------------------------------------------------------
-- Tabla: public.comentarios
-- Objetivo: optimización segura sin romper compatibilidad.
-- ---------------------------------------------------------

-- Integridad mínima (no invalida datos existentes por usar NOT VALID)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'comentarios_mensaje_not_blank'
  ) THEN
    ALTER TABLE public.comentarios
      ADD CONSTRAINT comentarios_mensaje_not_blank
      CHECK (length(btrim(mensaje)) > 0) NOT VALID;
  END IF;
END $$;

-- Índice general para listados por autor y orden temporal
CREATE INDEX IF NOT EXISTS idx_comentarios_autor_usuario_created_at
  ON public.comentarios (autor_usuario, created_at DESC);

-- Índice parcial para los registros de tienda virtual guardados en comentarios
CREATE INDEX IF NOT EXISTS idx_comentarios_tv_orders_created_at
  ON public.comentarios (created_at DESC)
  WHERE autor_usuario = 'tienda_virtual_order';

-- Índice parcial para búsquedas por ID embebido en autor_nombre (tv_order:<id>)
CREATE INDEX IF NOT EXISTS idx_comentarios_tv_orders_autor_nombre
  ON public.comentarios (autor_nombre)
  WHERE autor_usuario = 'tienda_virtual_order';

COMMIT;
