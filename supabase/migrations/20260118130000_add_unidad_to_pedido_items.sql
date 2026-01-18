-- Migration: Add unidad field to reventa_plantilla_items and reventa_pedido_items
-- Date: 2026-01-18

-- Add unidad column to reventa_plantilla_items (gr, kg, un)
ALTER TABLE public.reventa_plantilla_items
ADD COLUMN IF NOT EXISTS unidad TEXT DEFAULT 'un' CHECK (unidad IN ('gr', 'kg', 'un'));

-- Add unidad column to reventa_pedido_items (gr, kg, un)
ALTER TABLE public.reventa_pedido_items
ADD COLUMN IF NOT EXISTS unidad TEXT DEFAULT 'un' CHECK (unidad IN ('gr', 'kg', 'un'));
