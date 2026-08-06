-- Franja horaria de retiro/envio elegida por el cliente.
--
-- Hasta ahora la unica ventana era "9 a 13 hs" y estaba escrita a mano en la
-- UI, en el ticket y en el mensaje de WhatsApp. Con cuatro franjas eso deja de
-- ser un texto y pasa a ser un dato del pedido: la agenda agrupa por franja y
-- la cocina se organiza con eso.
--
-- Es NULLABLE a proposito: los pedidos anteriores a esta migracion no tienen
-- franja y no se les puede inventar una. La agenda los agrupa aparte.

BEGIN;

ALTER TABLE public.tienda_virtual_pedidos
  ADD COLUMN IF NOT EXISTS franja_horaria TEXT;

-- Los ids replican lib/tiendaVirtual/franjas.ts. El CHECK es la ultima linea
-- de defensa: la UI ya solo ofrece franjas validas y la API valida contra la
-- fecha, pero un insert directo no pasa por ninguna de las dos.
--
-- Ojo: el CHECK NO valida que la franja corresponda al dia (una franja de
-- tarde en domingo). Eso necesita saber si la fecha es feriado, que vive en
-- otra tabla y cambia con el tiempo; un CHECK no puede consultarla. Esa regla
-- se valida en la API con `franjaValidaParaFecha`.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tienda_virtual_pedidos_franja_horaria_check'
  ) THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tienda_virtual_pedidos_franja_horaria_check
      CHECK (franja_horaria IS NULL OR franja_horaria IN ('09_11', '11_13', '1630_19', '19_21'));
  END IF;
END $$;

COMMENT ON COLUMN public.tienda_virtual_pedidos.franja_horaria IS
  'Franja de retiro/envio elegida por el cliente (ver lib/tiendaVirtual/franjas.ts). NULL = pedido anterior a las franjas.';

-- La agenda filtra por fecha y ordena por franja dentro del dia.
CREATE INDEX IF NOT EXISTS idx_tv_pedidos_fecha_franja
  ON public.tienda_virtual_pedidos (fecha_pedido, franja_horaria);

COMMIT;
