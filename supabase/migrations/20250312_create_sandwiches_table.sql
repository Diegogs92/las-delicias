-- Garantizar existencia de tabla sandwiches (evita fallos de cache de esquema)
-- Date: 2025-03-12

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.sandwiches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
  variedad TEXT NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario INTEGER NOT NULL CHECK (precio_unitario > 0),
  tipo_pan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Constraint de cantidades (incluye bocaditos/picadas y surtidos)
ALTER TABLE public.sandwiches DROP CONSTRAINT IF EXISTS sandwiches_cantidad_check;
ALTER TABLE public.sandwiches
ADD CONSTRAINT sandwiches_cantidad_check
CHECK (
  (
    variedad IN ('Surtidos', 'Surtidos sin verduras', 'Bocaditos', 'Picada')
    AND cantidad >= 1
  )
  OR
  (
    variedad NOT IN ('Surtidos', 'Surtidos sin verduras', 'Bocaditos', 'Picada')
    AND cantidad >= 8
    AND cantidad <= 96
    AND MOD(cantidad, 8) = 0
  )
);

CREATE INDEX IF NOT EXISTS idx_sandwiches_pedido_id ON public.sandwiches(pedido_id);

-- RLS abierta para el cliente público (mismo comportamiento previo)
ALTER TABLE public.sandwiches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow anon all sandwiches" ON public.sandwiches;
CREATE POLICY "Allow anon all sandwiches" ON public.sandwiches
FOR ALL
USING (true)
WITH CHECK (true);
