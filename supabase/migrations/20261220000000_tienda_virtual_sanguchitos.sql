-- Pedidos de Sanguchitos desde la tienda virtual.
--
-- Los encargues de Sanguchitos (variedad + pan + cantidad en multiplos de 8,
-- para retirar desde manana en un turno) esperan en `tienda_virtual_pedidos`,
-- igual que los pedidos de la tienda, y cuando un empleado los aprueba se crea
-- el pedido real en `pedidos` + `sandwiches`. Asi se heredan el comprobante, el
-- aviso flotante, el ticket y la pantalla de confirmar/rechazar.
--
-- Esta migracion solo agrega columnas. Los pedidos existentes quedan como
-- tipo 'tienda' (DEFAULT) y no se tocan.
--
-- IMPORTANTE: el codigo (lib/tiendaVirtualOrders.ts) lee estas columnas en
-- todos los pedidos. Hay que aplicar esta migracion ANTES de desplegar.

BEGIN;

-- ---------------------------------------------------------------------------
-- Cabecera
-- ---------------------------------------------------------------------------
ALTER TABLE public.tienda_virtual_pedidos
  ADD COLUMN IF NOT EXISTS tipo         TEXT    NOT NULL DEFAULT 'tienda',
  ADD COLUMN IF NOT EXISTS cliente_telefono TEXT,
  ADD COLUMN IF NOT EXISTS pedido_real_id UUID,
  ADD COLUMN IF NOT EXISTS fecha_retiro DATE,
  ADD COLUMN IF NOT EXISTS hora_retiro  TEXT,
  ADD COLUMN IF NOT EXISTS modo_pago    TEXT,
  ADD COLUMN IF NOT EXISTS monto_sena   INTEGER;

-- Los valores replican lib/tiendaVirtual/sanguchitos.ts y lib/pedidos/turnos.ts.
-- El CHECK es la ultima defensa: la API ya valida, pero un insert directo no
-- pasa por ella.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tvped_tipo_check') THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tvped_tipo_check CHECK (tipo IN ('tienda', 'sanguchitos'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tvped_modo_pago_check') THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tvped_modo_pago_check
      CHECK (modo_pago IS NULL OR modo_pago IN ('sena', 'total', 'sin_sena'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tvped_hora_retiro_check') THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tvped_hora_retiro_check
      CHECK (hora_retiro IS NULL OR hora_retiro IN ('09:00:00', '12:00:00', '18:00:00'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tvped_monto_sena_check') THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tvped_monto_sena_check CHECK (monto_sena IS NULL OR monto_sena >= 0);
  END IF;

  -- Un pedido de Sanguchitos sin retiro, turno o modo de pago no se puede
  -- convertir en un pedido real: se exige completo desde el alta.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tvped_sanguchitos_completo') THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tvped_sanguchitos_completo
      CHECK (
        tipo <> 'sanguchitos'
        OR (fecha_retiro IS NOT NULL
            AND hora_retiro IS NOT NULL
            AND cliente_telefono IS NOT NULL
            AND modo_pago IS NOT NULL
            AND monto_sena IS NOT NULL)
      );
  END IF;
END $$;

COMMENT ON COLUMN public.tienda_virtual_pedidos.tipo IS
  'tienda = pedido comun de la tienda virtual; sanguchitos = encargue por retiro que entra a pedidos + sandwiches al aprobarse.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.cliente_telefono IS
  'Telefono del cliente, solo digitos (solo sanguchitos). Se usa para buscarlo o crearlo en clientes al aprobar.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.pedido_real_id IS
  'Id del pedido real (pedidos.id) creado al aprobar (solo sanguchitos). NULL = todavia no se creo; permite reintentar una aprobacion a medias sin duplicar.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.fecha_retiro IS
  'Dia de retiro elegido (solo sanguchitos). Dia calendario, no instante.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.hora_retiro IS
  'Turno de retiro (solo sanguchitos): 09:00:00 Manana, 12:00:00 Mediodia, 18:00:00 Tarde. Mismos valores que pedidos.hora_retiro.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.modo_pago IS
  'sena (50%), total o sin_sena (solo sanguchitos). sin_sena se aprueba manualmente, sin comprobante.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.monto_sena IS
  'Monto que el cliente transfiere por adelantado, recalculado por el servidor (solo sanguchitos).';

CREATE INDEX IF NOT EXISTS idx_tvped_tipo_estado
  ON public.tienda_virtual_pedidos (tipo, estado);

-- ---------------------------------------------------------------------------
-- Items
-- ---------------------------------------------------------------------------
-- El pan se guarda como dato propio (snapshot) y no dentro del nombre: al
-- aprobar el pedido se necesita para crear la fila de `sandwiches`, y partir un
-- texto libre seria fragil. NULL = item de la tienda comun.
ALTER TABLE public.tienda_virtual_pedido_items
  ADD COLUMN IF NOT EXISTS tipo_pan TEXT;

COMMENT ON COLUMN public.tienda_virtual_pedido_items.tipo_pan IS
  'Tipo de pan elegido (solo items de sanguchitos). Para estos items item_ref es la variedad.';

COMMIT;
