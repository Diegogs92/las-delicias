-- Migration: add categoria to reventa product catalogs
ALTER TABLE public.reventa_productos
  ADD COLUMN IF NOT EXISTS categoria TEXT;

ALTER TABLE public.reventa_productos_salon
  ADD COLUMN IF NOT EXISTS categoria TEXT;
