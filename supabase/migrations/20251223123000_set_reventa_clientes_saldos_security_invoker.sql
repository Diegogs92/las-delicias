-- Migration: evitar SECURITY DEFINER en vista de saldos
-- Date: 2025-12-23

ALTER VIEW public.reventa_clientes_saldos
  SET (security_invoker = true);
