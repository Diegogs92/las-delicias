BEGIN;

-- ---------------------------------------------------------------------------
-- Despacho: operaciones registradas por el controlador fiscal (SAM4S NR-330F).
--
-- Los datos entran importando los archivos .PEM que emite el equipo (Cinta
-- Testigo Digital y Auditoria). Son reportes por periodo cerrado, no tiempo
-- real, y el mismo periodo se puede volver a importar cuantas veces haga
-- falta: por eso TODO se identifica por su numero fiscal y se hace upsert.
-- Duplicar un ticket seria inventar facturacion.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.despacho_cintas (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  archivo          TEXT        NOT NULL,
  cuit             TEXT        NOT NULL,
  punto_venta      INTEGER     NOT NULL,
  numero_serie     TEXT        NOT NULL,
  fecha_desde      DATE        NOT NULL,
  fecha_hasta      DATE        NOT NULL,
  tipo_reporte     TEXT        NOT NULL CHECK (tipo_reporte IN ('cinta', 'auditoria')),
  tickets_leidos   INTEGER     NOT NULL DEFAULT 0,
  importe_total    NUMERIC(14,2) NOT NULL DEFAULT 0,
  importado_por    TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.despacho_cintas IS
  'Cada importacion de un archivo .PEM del controlador fiscal.';

CREATE INDEX IF NOT EXISTS despacho_cintas_periodo_idx
  ON public.despacho_cintas (punto_venta, fecha_desde DESC);

CREATE TABLE IF NOT EXISTS public.despacho_tickets (
  id                 BIGSERIAL PRIMARY KEY,
  cinta_id           UUID REFERENCES public.despacho_cintas(id) ON DELETE SET NULL,
  punto_venta        INTEGER     NOT NULL,
  tipo_comprobante   INTEGER     NOT NULL,
  numero_comprobante BIGINT      NOT NULL,
  fecha_hora         TIMESTAMP   NOT NULL,
  fecha              DATE        NOT NULL,
  importe_total      NUMERIC(14,2) NOT NULL DEFAULT 0,
  iva_total          NUMERIC(14,2) NOT NULL DEFAULT 0,
  anulado            BOOLEAN     NOT NULL DEFAULT false,
  codigo_forma_pago  INTEGER,
  forma_pago         TEXT,
  cajero             TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- La identidad de un ticket es fiscal, no nuestra: punto de venta + tipo +
  -- numero. Es lo que hace que reimportar el mes sea inofensivo.
  CONSTRAINT despacho_tickets_fiscal_key UNIQUE (punto_venta, tipo_comprobante, numero_comprobante)
);

-- La hora local del ticket se guarda sin zona: es la hora que imprimio el
-- equipo en el mostrador y es la que el encargado espera ver en pantalla.
COMMENT ON COLUMN public.despacho_tickets.fecha_hora IS
  'Hora local de emision tal como la registro el controlador fiscal.';

CREATE INDEX IF NOT EXISTS despacho_tickets_fecha_idx ON public.despacho_tickets (fecha);
CREATE INDEX IF NOT EXISTS despacho_tickets_cinta_idx ON public.despacho_tickets (cinta_id);

CREATE TABLE IF NOT EXISTS public.despacho_ticket_items (
  id              BIGSERIAL PRIMARY KEY,
  ticket_id       BIGINT      NOT NULL REFERENCES public.despacho_tickets(id) ON DELETE CASCADE,
  linea           SMALLINT    NOT NULL,
  codigo          TEXT        NOT NULL,
  descripcion     TEXT        NOT NULL,
  cantidad        NUMERIC(12,4) NOT NULL DEFAULT 0,
  precio_unitario NUMERIC(14,4) NOT NULL DEFAULT 0,
  porcentaje_iva  NUMERIC(5,2)  NOT NULL DEFAULT 0,
  importe_iva     NUMERIC(14,2) NOT NULL DEFAULT 0,
  importe         NUMERIC(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT despacho_ticket_items_linea_key UNIQUE (ticket_id, linea)
);

-- El controlador no guarda articulos: carga por departamento (PANADERIA,
-- VARIOS, PAN FRANCES, SANDWICHS, MASAS, ESPECIALIDADES). El "codigo" es el
-- departamento, no un producto del catalogo.
COMMENT ON COLUMN public.despacho_ticket_items.codigo IS
  'Departamento de la registradora (DEPT01..DEPT06), no un producto.';

CREATE INDEX IF NOT EXISTS despacho_ticket_items_ticket_idx ON public.despacho_ticket_items (ticket_id);

CREATE TABLE IF NOT EXISTS public.despacho_cierres_z (
  id                    BIGSERIAL PRIMARY KEY,
  cinta_id              UUID REFERENCES public.despacho_cintas(id) ON DELETE SET NULL,
  punto_venta           INTEGER     NOT NULL,
  numero_z              INTEGER     NOT NULL,
  fecha_hora            TIMESTAMP   NOT NULL,
  fecha                 DATE        NOT NULL,
  cantidad_comprobantes INTEGER     NOT NULL DEFAULT 0,
  total_gravado         NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_no_gravado      NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_exento          NUMERIC(14,2) NOT NULL DEFAULT 0,
  importe_total         NUMERIC(14,2) NOT NULL DEFAULT 0,
  cantidad_bloqueos     INTEGER     NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT despacho_cierres_z_key UNIQUE (punto_venta, numero_z)
);

COMMENT ON TABLE public.despacho_cierres_z IS
  'Cierres Z: el total oficial ante AFIP. Sirve para controlar que lo importado cuadre.';

CREATE INDEX IF NOT EXISTS despacho_cierres_z_fecha_idx ON public.despacho_cierres_z (fecha);

ALTER TABLE public.despacho_cintas       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.despacho_tickets      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.despacho_ticket_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.despacho_cierres_z    ENABLE ROW LEVEL SECURITY;

-- Lectura abierta como el resto del panel; la escritura entra por la API con
-- service role, que se saltea RLS.
DROP POLICY IF EXISTS "despacho_cintas_select"       ON public.despacho_cintas;
DROP POLICY IF EXISTS "despacho_tickets_select"      ON public.despacho_tickets;
DROP POLICY IF EXISTS "despacho_ticket_items_select" ON public.despacho_ticket_items;
DROP POLICY IF EXISTS "despacho_cierres_z_select"    ON public.despacho_cierres_z;
CREATE POLICY "despacho_cintas_select"       ON public.despacho_cintas       FOR SELECT USING (true);
CREATE POLICY "despacho_tickets_select"      ON public.despacho_tickets      FOR SELECT USING (true);
CREATE POLICY "despacho_ticket_items_select" ON public.despacho_ticket_items FOR SELECT USING (true);
CREATE POLICY "despacho_cierres_z_select"    ON public.despacho_cierres_z    FOR SELECT USING (true);

COMMIT;
