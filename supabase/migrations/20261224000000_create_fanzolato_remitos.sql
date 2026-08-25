-- Remitos de mercadería entre Casa Central y la sucursal Fanzolato.
--
-- Un remito se carga en DOS momentos:
--   1) Recepción  → se registran los productos y cantidades recibidas (estado 'abierto')
--   2) Devolución → sobre el MISMO remito se cargan las cantidades devueltas y se cierra
--
-- vendido = cantidad_recibida - cantidad_devuelta (calculado, no se persiste)

CREATE TABLE IF NOT EXISTS public.fanzolato_remitos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  fecha       DATE NOT NULL DEFAULT (CURRENT_DATE AT TIME ZONE 'America/Argentina/Buenos_Aires'),
  turno       TEXT NOT NULL CHECK (turno IN ('Mañana', 'Tarde')),
  estado      TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'cerrado')),

  -- Quién cargó cada etapa
  usuario_recepcion  TEXT NOT NULL,
  usuario_devolucion TEXT,
  devuelto_at        TIMESTAMPTZ,

  notas       TEXT
);

CREATE INDEX IF NOT EXISTS fanzolato_remitos_fecha_idx  ON public.fanzolato_remitos (fecha DESC);
CREATE INDEX IF NOT EXISTS fanzolato_remitos_estado_idx ON public.fanzolato_remitos (estado);

CREATE TABLE IF NOT EXISTS public.fanzolato_remito_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  remito_id   UUID NOT NULL REFERENCES public.fanzolato_remitos(id) ON DELETE CASCADE,

  producto_id     UUID REFERENCES public.fanzolato_productos(id) ON DELETE SET NULL,
  producto_nombre TEXT NOT NULL,   -- desnormalizado para historial
  categoria       TEXT,
  unidad          TEXT NOT NULL DEFAULT 'u',

  -- Puede ser 0 si la línea se agrega recién en la etapa de devolución
  cantidad_recibida NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (cantidad_recibida >= 0),
  cantidad_devuelta NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (cantidad_devuelta >= 0),

  -- Snapshot del precio de lista al momento de la recepción, para valorizar
  precio_unitario NUMERIC(12, 2) NOT NULL DEFAULT 0,

  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fanzolato_remito_items_remito_idx   ON public.fanzolato_remito_items (remito_id);
CREATE INDEX IF NOT EXISTS fanzolato_remito_items_producto_idx ON public.fanzolato_remito_items (producto_id);

-- Un producto no puede repetirse dentro del mismo remito
CREATE UNIQUE INDEX IF NOT EXISTS fanzolato_remito_items_unicos
  ON public.fanzolato_remito_items (remito_id, producto_nombre);

-- ── RLS ───────────────────────────────────────────────────────────────────────
ALTER TABLE public.fanzolato_remitos      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fanzolato_remito_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fanzolato_remitos_select" ON public.fanzolato_remitos FOR SELECT USING (true);
CREATE POLICY "fanzolato_remitos_insert" ON public.fanzolato_remitos FOR INSERT WITH CHECK (true);
CREATE POLICY "fanzolato_remitos_update" ON public.fanzolato_remitos FOR UPDATE USING (true);
CREATE POLICY "fanzolato_remitos_delete" ON public.fanzolato_remitos FOR DELETE USING (true);

CREATE POLICY "fanzolato_remito_items_select" ON public.fanzolato_remito_items FOR SELECT USING (true);
CREATE POLICY "fanzolato_remito_items_insert" ON public.fanzolato_remito_items FOR INSERT WITH CHECK (true);
CREATE POLICY "fanzolato_remito_items_update" ON public.fanzolato_remito_items FOR UPDATE USING (true);
CREATE POLICY "fanzolato_remito_items_delete" ON public.fanzolato_remito_items FOR DELETE USING (true);

-- ── Trigger updated_at ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fanzolato_remitos_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS fanzolato_remitos_updated_at ON public.fanzolato_remitos;
CREATE TRIGGER fanzolato_remitos_updated_at
  BEFORE UPDATE ON public.fanzolato_remitos
  FOR EACH ROW EXECUTE FUNCTION public.fanzolato_remitos_set_updated_at();
