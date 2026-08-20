-- Sucursal del movimiento de Contabilidad (ingreso o egreso).
--
-- Hasta ahora la sucursal sólo se adivinaba por el concepto ("Cierre Z Don
-- Bosco" / "Cierre Z Yerba Buena"); el resto de los movimientos no la decía en
-- ninguna parte. Pasa a ser una columna propia.
--
-- Backfill: los conceptos de Yerba Buena son Fanzolato; todo lo demás queda en
-- Don Bosco, que es la sucursal principal. Los movimientos viejos que en
-- realidad fueran de Fanzolato hay que corregirlos a mano — no hay dato en la
-- fila que permita distinguirlos.

BEGIN;

ALTER TABLE public.gastos
  ADD COLUMN IF NOT EXISTS sucursal TEXT NOT NULL DEFAULT 'don_bosco';

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'gastos_sucursal_valida'
  ) THEN
    ALTER TABLE public.gastos
      ADD CONSTRAINT gastos_sucursal_valida CHECK (sucursal IN ('don_bosco', 'fanzolato'));
  END IF;
END $$;

UPDATE public.gastos
SET sucursal = 'fanzolato'
WHERE sucursal <> 'fanzolato'
  AND btrim(lower(concepto)) LIKE '%yerba buena%';

CREATE INDEX IF NOT EXISTS idx_gastos_sucursal ON public.gastos (sucursal);

COMMIT;
