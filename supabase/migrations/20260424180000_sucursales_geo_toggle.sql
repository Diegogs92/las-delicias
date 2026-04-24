ALTER TABLE public.sucursales
  ADD COLUMN IF NOT EXISTS geo_habilitado BOOLEAN NOT NULL DEFAULT true;
