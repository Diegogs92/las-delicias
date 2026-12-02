-- Envio a domicilio en los pedidos de Sanguchitos.
--
-- Los Sanguchitos ahora se pueden recibir por envio (solo turno Manana, dentro
-- de la zona de envios y nunca el 23, 24, 30 o 31 de diciembre).
--
-- `tienda_virtual_pedidos` ya tiene las columnas de envio de la tienda
-- (modalidad_entrega, direccion_entrega, ubicacion_pin, costo_envio): se
-- reusan tal cual. Aca solo se suman CHECKs para los Sanguchitos.
--
-- `pedidos` no tenia como guardar un envio: se agregan columnas. Al aprobar un
-- Sanguchito con envio el codigo (lib/tiendaVirtual/sanguchitos.ts,
-- armarFilasPedido) las escribe; los retiros no las tocan.
--
-- Solo agrega columnas y restricciones. Idempotente.
--
-- IMPORTANTE: aplicar ANTES de desplegar. Sin esta migracion, aprobar un
-- Sanguchito con envio falla (las columnas de `pedidos` no existen).

BEGIN;

-- ---------------------------------------------------------------------------
-- pedidos
-- ---------------------------------------------------------------------------
ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS modalidad_entrega TEXT    NOT NULL DEFAULT 'retiro',
  ADD COLUMN IF NOT EXISTS direccion_entrega TEXT,
  ADD COLUMN IF NOT EXISTS ubicacion_pin     TEXT,
  ADD COLUMN IF NOT EXISTS costo_envio       INTEGER NOT NULL DEFAULT 0;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pedidos_modalidad_entrega_check') THEN
    ALTER TABLE public.pedidos
      ADD CONSTRAINT pedidos_modalidad_entrega_check CHECK (modalidad_entrega IN ('retiro', 'envio'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pedidos_costo_envio_check') THEN
    ALTER TABLE public.pedidos
      ADD CONSTRAINT pedidos_costo_envio_check CHECK (costo_envio >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pedidos_envio_requiere_direccion') THEN
    ALTER TABLE public.pedidos
      ADD CONSTRAINT pedidos_envio_requiere_direccion
      CHECK (modalidad_entrega <> 'envio' OR btrim(COALESCE(direccion_entrega, '')) <> '');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pedidos_retiro_sin_envio') THEN
    ALTER TABLE public.pedidos
      ADD CONSTRAINT pedidos_retiro_sin_envio CHECK (modalidad_entrega = 'envio' OR costo_envio = 0);
  END IF;
END $$;

COMMENT ON COLUMN public.pedidos.modalidad_entrega IS
  'retiro (en el local) o envio (a domicilio). Los pedidos existentes quedan como retiro.';
COMMENT ON COLUMN public.pedidos.direccion_entrega IS
  'Direccion de entrega (solo envio).';
COMMENT ON COLUMN public.pedidos.ubicacion_pin IS
  'Coordenadas "lat,lon" de la direccion elegida (solo envio).';
COMMENT ON COLUMN public.pedidos.costo_envio IS
  'Costo de envio cobrado (solo envio). Ya esta incluido en precio_total.';

-- ---------------------------------------------------------------------------
-- tienda_virtual_pedidos (Sanguchitos con envio)
-- ---------------------------------------------------------------------------
-- Replican lib/tiendaVirtual/sanguchitos.ts (TURNO_ENVIO, DIAS_SIN_ENVIO). La
-- API ya valida; el CHECK es la ultima defensa ante un insert directo.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tvped_sanguchitos_envio_manana') THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tvped_sanguchitos_envio_manana
      CHECK (tipo <> 'sanguchitos' OR modalidad_entrega <> 'delivery' OR hora_retiro = '09:00:00');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tvped_sanguchitos_envio_fechas') THEN
    ALTER TABLE public.tienda_virtual_pedidos
      ADD CONSTRAINT tvped_sanguchitos_envio_fechas
      CHECK (
        tipo <> 'sanguchitos'
        OR modalidad_entrega <> 'delivery'
        OR NOT (EXTRACT(MONTH FROM fecha_retiro) = 12 AND EXTRACT(DAY FROM fecha_retiro) IN (23, 24, 30, 31))
      );
  END IF;
END $$;

COMMIT;
