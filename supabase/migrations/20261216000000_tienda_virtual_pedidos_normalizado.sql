-- Pedidos de la tienda virtual: de JSON dentro de `comentarios` a tablas propias.
--
-- Hasta ahora cada pedido vivia como una fila de public.comentarios con
-- autor_usuario = 'tienda_virtual_order' y el pedido ENTERO serializado en la
-- columna `mensaje` con el prefijo 'TV_ORDER:'. Eso trajo tres problemas
-- concretos, no teoricos:
--
--   1. Cero integridad: sucursal, estado y modalidad no los validaba nadie.
--   2. Cero indices utiles: para borrar UN pedido habia que traer y parsear
--      TODOS (ver listOrders/deleteOrderById). Ya hubo que parchear
--      `comentarios` con indices parciales solo para la tienda
--      (20260223222000_opt_comentarios_phase1.sql).
--   3. Cero atomicidad: un update era read-parse-modify-write desde Node, asi
--      que dos confirmaciones simultaneas se pisaban entre si.
--
-- Esta migracion crea el modelo real y hace backfill. NO borra nada de
-- `comentarios`: las filas viejas quedan intactas para poder volver atras. Una
-- migracion posterior puede purgarlas cuando esto este verificado en produccion.

BEGIN;

-- ---------------------------------------------------------------------------
-- Cabecera del pedido
-- ---------------------------------------------------------------------------
-- La PK es el codigo de dominio ('ped-123456'), el mismo que ya usan la app, el
-- ticket impreso y el bot de Telegram. Meter un UUID sintetico al lado obligaria
-- a mantener dos identidades para la misma cosa; no hace falta.
CREATE TABLE IF NOT EXISTS public.tienda_virtual_pedidos (
  id                       TEXT PRIMARY KEY
                             CHECK (id ~ '^ped-[0-9]{6}$'),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Importes en pesos enteros, igual que el resto del sistema.
  total                    INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  costo_envio              INTEGER NOT NULL DEFAULT 0 CHECK (costo_envio >= 0),
  total_unidades           INTEGER NOT NULL DEFAULT 0 CHECK (total_unidades >= 0),

  canal                    TEXT NOT NULL DEFAULT 'manual',
  cliente_nombre           TEXT NOT NULL CHECK (btrim(cliente_nombre) <> ''),

  modalidad_entrega        TEXT NOT NULL
                             CHECK (modalidad_entrega IN ('takeaway', 'delivery')),
  medio_pago               TEXT NOT NULL
                             CHECK (medio_pago IN ('transferencia', 'efectivo')),
  sucursal                 TEXT NOT NULL
                             CHECK (sucursal IN ('fanzolato', 'don_bosco')),

  direccion_entrega        TEXT,
  ubicacion_pin            TEXT,

  estado                   TEXT NOT NULL DEFAULT 'pendiente_comprobante'
                             CHECK (estado IN ('pendiente_comprobante', 'confirmada', 'rechazada')),

  comprobante_recibido     BOOLEAN NOT NULL DEFAULT false,
  comprobante_monto        INTEGER,
  comprobante_recibido_at  TIMESTAMPTZ,
  comprobante_archivo_tipo TEXT CHECK (comprobante_archivo_tipo IN ('imagen', 'pdf')),
  comprobante_archivo_id   TEXT,
  comprobante_archivo_url  TEXT,

  confirmado_at            TIMESTAMPTZ,
  nota                     TEXT,

  -- Fecha de retiro/envio elegida por el cliente (la "agenda"). Es un dia
  -- calendario, no un instante: la app la compara con hoyIsoLocal() y la
  -- renderiza con + 'T00:00:00'. DATE es exactamente eso y evita que el huso
  -- horario corra el dia, que es el bug clasico de guardarla como timestamptz.
  fecha_pedido             DATE
);

COMMENT ON TABLE  public.tienda_virtual_pedidos IS
  'Pedidos de la tienda virtual. Reemplaza el JSON con prefijo TV_ORDER: que vivia en public.comentarios.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.id IS
  'Codigo de dominio del pedido, formato ped-NNNNNN. Es el mismo que ve el cliente.';
COMMENT ON COLUMN public.tienda_virtual_pedidos.fecha_pedido IS
  'Dia calendario de retiro/envio elegido por el cliente. NULL = sin agendar.';

-- ---------------------------------------------------------------------------
-- Items del pedido
-- ---------------------------------------------------------------------------
-- OJO con producto_id: el carrito acepta productos Y promos del dia, y las
-- promos viven en tienda_virtual_promos. Un FK NOT NULL contra
-- tienda_virtual_productos rechazaria todo pedido con promo. Por eso:
--
--   item_ref    -> el id crudo tal cual venia del carrito (producto O promo).
--   producto_id -> FK opcional, solo cuando el id resuelve a un producto real.
--
-- Ademas nombre/precio/unidad_de_venta se guardan como SNAPSHOT historico. Si
-- manana renombran o repricean un producto, el pedido viejo tiene que seguir
-- diciendo lo que el cliente compro y pago. Un JOIN al catalogo mentiria.
CREATE TABLE IF NOT EXISTS public.tienda_virtual_pedido_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id       TEXT NOT NULL
                    REFERENCES public.tienda_virtual_pedidos (id) ON DELETE CASCADE,

  item_ref        TEXT NOT NULL,
  producto_id     UUID REFERENCES public.tienda_virtual_productos (id) ON DELETE SET NULL,

  nombre          TEXT NOT NULL,
  unidad_de_venta TEXT,
  precio          INTEGER NOT NULL DEFAULT 0 CHECK (precio >= 0),
  cantidad        INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  subtotal        INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),

  -- Preserva el orden del array JSON original (importa para el ticket impreso).
  orden           INTEGER NOT NULL DEFAULT 0,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON COLUMN public.tienda_virtual_pedido_items.item_ref IS
  'Id crudo del carrito: puede ser un tienda_virtual_productos.id o un tienda_virtual_promos.id.';
COMMENT ON COLUMN public.tienda_virtual_pedido_items.producto_id IS
  'FK opcional al catalogo. NULL si el item era una promo o si el producto fue borrado.';
COMMENT ON COLUMN public.tienda_virtual_pedido_items.nombre IS
  'Snapshot historico del nombre al momento de la compra. No se resuelve por JOIN a proposito.';

-- ---------------------------------------------------------------------------
-- Indices
-- ---------------------------------------------------------------------------
-- Estos son los tres accesos reales de la app: la agenda por fecha, el panel
-- por estado y el listado cronologico.
CREATE INDEX IF NOT EXISTS idx_tvped_created_at
  ON public.tienda_virtual_pedidos (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tvped_estado
  ON public.tienda_virtual_pedidos (estado);
CREATE INDEX IF NOT EXISTS idx_tvped_fecha_pedido
  ON public.tienda_virtual_pedidos (fecha_pedido)
  WHERE fecha_pedido IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tvped_sucursal_fecha
  ON public.tienda_virtual_pedidos (sucursal, fecha_pedido);

CREATE INDEX IF NOT EXISTS idx_tvpedit_pedido_id
  ON public.tienda_virtual_pedido_items (pedido_id, orden);
CREATE INDEX IF NOT EXISTS idx_tvpedit_producto_id
  ON public.tienda_virtual_pedido_items (producto_id)
  WHERE producto_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tienda_virtual_pedidos_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS tvped_updated_at ON public.tienda_virtual_pedidos;
CREATE TRIGGER tvped_updated_at
  BEFORE UPDATE ON public.tienda_virtual_pedidos
  FOR EACH ROW EXECUTE FUNCTION public.tienda_virtual_pedidos_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS (mismo criterio que el resto de las tablas de tienda virtual: el acceso
-- real se controla en las rutas API via service role)
-- ---------------------------------------------------------------------------
ALTER TABLE public.tienda_virtual_pedidos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tienda_virtual_pedido_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tvped_select" ON public.tienda_virtual_pedidos;
DROP POLICY IF EXISTS "tvped_insert" ON public.tienda_virtual_pedidos;
DROP POLICY IF EXISTS "tvped_update" ON public.tienda_virtual_pedidos;
DROP POLICY IF EXISTS "tvped_delete" ON public.tienda_virtual_pedidos;
CREATE POLICY "tvped_select" ON public.tienda_virtual_pedidos FOR SELECT USING (true);
CREATE POLICY "tvped_insert" ON public.tienda_virtual_pedidos FOR INSERT WITH CHECK (true);
CREATE POLICY "tvped_update" ON public.tienda_virtual_pedidos FOR UPDATE USING (true);
CREATE POLICY "tvped_delete" ON public.tienda_virtual_pedidos FOR DELETE USING (true);

DROP POLICY IF EXISTS "tvpedit_select" ON public.tienda_virtual_pedido_items;
DROP POLICY IF EXISTS "tvpedit_insert" ON public.tienda_virtual_pedido_items;
DROP POLICY IF EXISTS "tvpedit_update" ON public.tienda_virtual_pedido_items;
DROP POLICY IF EXISTS "tvpedit_delete" ON public.tienda_virtual_pedido_items;
CREATE POLICY "tvpedit_select" ON public.tienda_virtual_pedido_items FOR SELECT USING (true);
CREATE POLICY "tvpedit_insert" ON public.tienda_virtual_pedido_items FOR INSERT WITH CHECK (true);
CREATE POLICY "tvpedit_update" ON public.tienda_virtual_pedido_items FOR UPDATE USING (true);
CREATE POLICY "tvpedit_delete" ON public.tienda_virtual_pedido_items FOR DELETE USING (true);

-- ---------------------------------------------------------------------------
-- BACKFILL desde public.comentarios
-- ---------------------------------------------------------------------------
-- Se recorre fila por fila en vez de un INSERT ... SELECT masivo por una razon:
-- si UN mensaje tiene JSON corrupto, un INSERT masivo aborta la migracion
-- entera. Aca se omite ese registro con NOTICE y sigue.
--
-- Se ordena por created_at DESC + ON CONFLICT DO NOTHING: si por algun motivo
-- hubiera dos comentarios con el mismo id de pedido, gana el mas reciente.
--
-- La normalizacion de enums replica normalizeOrder() de lib/tiendaVirtualOrders.ts.
DO $$
DECLARE
  r                RECORD;
  payload          JSONB;
  v_modalidad      TEXT;
  v_medio_pago     TEXT;
  v_estado         TEXT;
  v_costo_envio    INTEGER;
  v_fecha          DATE;
  v_omitidos       INTEGER := 0;
  v_migrados       INTEGER := 0;
BEGIN
  FOR r IN
    SELECT id, mensaje, created_at
    FROM public.comentarios
    WHERE autor_usuario = 'tienda_virtual_order'
      AND mensaje LIKE 'TV_ORDER:%'
    ORDER BY created_at DESC
  LOOP
    -- 'TV_ORDER:' son 9 caracteres, el payload arranca en el 10.
    BEGIN
      payload := substring(r.mensaje FROM 10)::jsonb;
    EXCEPTION WHEN others THEN
      RAISE NOTICE 'comentario % con JSON invalido, se omite', r.id;
      v_omitidos := v_omitidos + 1;
      CONTINUE;
    END;

    IF COALESCE(payload->>'id', '') !~ '^ped-[0-9]{6}$' THEN
      RAISE NOTICE 'comentario % sin id de pedido valido (%), se omite', r.id, payload->>'id';
      v_omitidos := v_omitidos + 1;
      CONTINUE;
    END IF;

    v_modalidad := CASE WHEN payload->>'modalidadEntrega' = 'delivery'
                        THEN 'delivery' ELSE 'takeaway' END;

    -- Delivery siempre es transferencia; efectivo solo aplica a retiro.
    v_medio_pago := CASE
                      WHEN v_modalidad = 'delivery' THEN 'transferencia'
                      WHEN payload->>'medioPago' = 'efectivo' THEN 'efectivo'
                      ELSE 'transferencia'
                    END;

    v_estado := CASE
                  WHEN lower(COALESCE(payload->>'estado', '')) IN
                       ('confirmada', 'rechazada', 'pendiente_comprobante')
                    THEN lower(payload->>'estado')
                  ELSE 'pendiente_comprobante'
                END;

    -- El costo de envio solo existe para delivery, y nunca es negativo.
    v_costo_envio := CASE
                       WHEN v_modalidad = 'delivery'
                         THEN GREATEST(0, COALESCE(round((payload->>'costoEnvio')::numeric), 0)::int)
                       ELSE 0
                     END;

    -- fechaPedido puede venir vacia o basura; si no parsea, queda sin agendar.
    BEGIN
      v_fecha := NULLIF(btrim(COALESCE(payload->>'fechaPedido', '')), '')::date;
    EXCEPTION WHEN others THEN
      v_fecha := NULL;
    END;

    INSERT INTO public.tienda_virtual_pedidos (
      id, created_at, total, costo_envio, total_unidades, canal, cliente_nombre,
      modalidad_entrega, medio_pago, sucursal, direccion_entrega, ubicacion_pin,
      estado, comprobante_recibido, comprobante_monto, comprobante_recibido_at,
      comprobante_archivo_tipo, comprobante_archivo_id, comprobante_archivo_url,
      confirmado_at, nota, fecha_pedido
    ) VALUES (
      payload->>'id',
      COALESCE((payload->>'createdAt')::timestamptz, r.created_at),
      GREATEST(0, COALESCE(round((payload->>'total')::numeric), 0)::int),
      v_costo_envio,
      GREATEST(0, COALESCE(round((payload->>'totalUnidades')::numeric), 0)::int),
      'manual',
      -- cliente_nombre es NOT NULL y no admite vacio; los pedidos historicos sin
      -- nombre se marcan explicitamente en vez de inventar uno.
      COALESCE(NULLIF(btrim(payload->>'clienteNombre'), ''), '(sin nombre)'),
      v_modalidad,
      v_medio_pago,
      CASE WHEN payload->>'sucursal' = 'don_bosco' THEN 'don_bosco' ELSE 'fanzolato' END,
      NULLIF(btrim(COALESCE(payload->>'direccionEntrega', '')), ''),
      NULLIF(btrim(COALESCE(payload->>'ubicacionPin', '')), ''),
      v_estado,
      COALESCE((payload->>'comprobanteRecibido')::boolean, v_estado = 'confirmada'),
      CASE WHEN payload->>'comprobanteMonto' IS NULL
           THEN NULL ELSE round((payload->>'comprobanteMonto')::numeric)::int END,
      (payload->>'comprobanteRecibidoAt')::timestamptz,
      CASE WHEN payload->>'comprobanteArchivoTipo' IN ('imagen', 'pdf')
           THEN payload->>'comprobanteArchivoTipo' ELSE NULL END,
      NULLIF(btrim(COALESCE(payload->>'comprobanteArchivoId', '')), ''),
      NULLIF(btrim(COALESCE(payload->>'comprobanteArchivoUrl', '')), ''),
      (payload->>'confirmadoAt')::timestamptz,
      NULLIF(btrim(COALESCE(payload->>'nota', '')), ''),
      v_fecha
    )
    ON CONFLICT (id) DO NOTHING;

    -- Si el pedido ya estaba migrado (o hubo id duplicado), no se tocan items.
    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    INSERT INTO public.tienda_virtual_pedido_items (
      pedido_id, item_ref, producto_id, nombre, unidad_de_venta,
      precio, cantidad, subtotal, orden
    )
    SELECT
      payload->>'id',
      COALESCE(it.value->>'id', ''),
      p.id,
      COALESCE(NULLIF(btrim(it.value->>'nombre'), ''), '(sin nombre)'),
      NULLIF(btrim(COALESCE(it.value->>'unidadDeVenta', '')), ''),
      GREATEST(0, COALESCE(round((it.value->>'precio')::numeric), 0)::int),
      GREATEST(0, COALESCE(round((it.value->>'cantidad')::numeric), 0)::int),
      GREATEST(0, COALESCE(round((it.value->>'subtotal')::numeric), 0)::int),
      (it.ordinality - 1)::int
    FROM jsonb_array_elements(
           CASE WHEN jsonb_typeof(payload->'items') = 'array'
                THEN payload->'items' ELSE '[]'::jsonb END
         ) WITH ORDINALITY AS it(value, ordinality)
    -- El id del item solo se ata al catalogo si es un UUID Y existe. Las promos
    -- y los productos ya borrados caen naturalmente en producto_id = NULL.
    LEFT JOIN public.tienda_virtual_productos p
      ON p.id = (
        CASE WHEN it.value->>'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             THEN (it.value->>'id')::uuid END
      );

    v_migrados := v_migrados + 1;
  END LOOP;

  RAISE NOTICE 'Backfill tienda virtual: % pedidos migrados, % omitidos.', v_migrados, v_omitidos;
END $$;

-- ---------------------------------------------------------------------------
-- Reglas de negocio cruzadas
-- ---------------------------------------------------------------------------
-- Van DESPUES del backfill y como NOT VALID a proposito: los pedidos historicos
-- se crearon sin que la base validara nada, asi que puede haber alguno que las
-- viole. NOT VALID exige la regla a todo lo que entre de ahora en mas sin
-- rechazar el pasado. Cuando se confirme que los datos viejos estan limpios,
-- se corre VALIDATE CONSTRAINT (no bloquea escrituras).
ALTER TABLE public.tienda_virtual_pedidos
  DROP CONSTRAINT IF EXISTS tvped_delivery_requiere_direccion;
ALTER TABLE public.tienda_virtual_pedidos
  ADD CONSTRAINT tvped_delivery_requiere_direccion
  CHECK (modalidad_entrega <> 'delivery' OR btrim(COALESCE(direccion_entrega, '')) <> '')
  NOT VALID;

ALTER TABLE public.tienda_virtual_pedidos
  DROP CONSTRAINT IF EXISTS tvped_efectivo_solo_takeaway;
ALTER TABLE public.tienda_virtual_pedidos
  ADD CONSTRAINT tvped_efectivo_solo_takeaway
  CHECK (NOT (modalidad_entrega = 'delivery' AND medio_pago = 'efectivo'))
  NOT VALID;

ALTER TABLE public.tienda_virtual_pedidos
  DROP CONSTRAINT IF EXISTS tvped_takeaway_sin_envio;
ALTER TABLE public.tienda_virtual_pedidos
  ADD CONSTRAINT tvped_takeaway_sin_envio
  CHECK (modalidad_entrega = 'delivery' OR costo_envio = 0)
  NOT VALID;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
-- El widget flotante de pedidos (components/TiendaVirtualOrdersFloating.tsx)
-- escucha postgres_changes sobre esta tabla. En `comentarios` esto se habia
-- habilitado a mano desde el dashboard de Supabase, o sea que no estaba en
-- ninguna migracion: al levantar un entorno nuevo, el aviso de pedido nuevo
-- simplemente no llegaba y no habia forma de darse cuenta leyendo el repo.
-- Queda explicito aca.
--
-- Se valida antes de agregar porque ALTER PUBLICATION ... ADD TABLE falla si la
-- tabla ya es miembro, y tambien si la publicacion es FOR ALL TABLES.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'No existe la publicacion supabase_realtime; se omite el alta de realtime.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime' AND puballtables) THEN
    RAISE NOTICE 'supabase_realtime publica todas las tablas; no hace falta agregar nada.';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'tienda_virtual_pedidos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tienda_virtual_pedidos;
  END IF;
END $$;

COMMIT;
