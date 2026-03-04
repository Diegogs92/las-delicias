-- Guarda informacion del usuario que registra ajustes manuales de saldo.

ALTER TABLE public.reventa_pagos_ajustes
  ADD COLUMN IF NOT EXISTS created_by_username TEXT,
  ADD COLUMN IF NOT EXISTS created_by_nombre TEXT;

COMMENT ON COLUMN public.reventa_pagos_ajustes.created_by_username IS 'Usuario de login que registro el ajuste manual.';
COMMENT ON COLUMN public.reventa_pagos_ajustes.created_by_nombre IS 'Nombre visible del usuario que registro el ajuste manual.';
