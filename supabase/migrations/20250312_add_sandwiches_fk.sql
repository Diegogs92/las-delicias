-- Asegurar FK entre sandwiches y pedidos y forzar reload de schema
-- Date: 2025-03-12

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sandwiches_pedido_id_fkey'
      AND conrelid = 'public.sandwiches'::regclass
  ) THEN
    ALTER TABLE public.sandwiches
    ADD CONSTRAINT sandwiches_pedido_id_fkey
    FOREIGN KEY (pedido_id)
    REFERENCES public.pedidos(id)
    ON DELETE CASCADE;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
