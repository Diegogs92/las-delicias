BEGIN;

ALTER TABLE public.reventa_productos_salon
  ADD COLUMN IF NOT EXISTS foto_url TEXT;

COMMIT;
