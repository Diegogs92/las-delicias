-- Soporte para Nota de Crédito B (anulación de facturas)
ALTER TABLE public.fanzolato_facturas
  ADD COLUMN IF NOT EXISTS anulada             boolean   NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS original_factura_id uuid      REFERENCES public.fanzolato_facturas(id);

CREATE INDEX IF NOT EXISTS idx_fanzolato_facturas_original
  ON public.fanzolato_facturas (original_factura_id)
  WHERE original_factura_id IS NOT NULL;
