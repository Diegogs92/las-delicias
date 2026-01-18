-- Migration: Add observaciones field to reventa_plantilla_items and reventa_pedido_items
-- Date: 2026-01-18

-- Add observaciones column to reventa_plantilla_items
ALTER TABLE public.reventa_plantilla_items
ADD COLUMN IF NOT EXISTS observaciones TEXT;

-- Add observaciones column to reventa_pedido_items
ALTER TABLE public.reventa_pedido_items
ADD COLUMN IF NOT EXISTS observaciones TEXT;
