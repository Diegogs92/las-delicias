BEGIN;

-- ---------------------------------------------------------------------------
-- Listado de operaciones una por una.
--
-- El resumen no alcanza: el encargado necesita poder buscar UN comprobante
-- puntual y ver que se cargo. Pero un mes son 21.000 filas, asi que la
-- paginacion y los filtros van en la base. Bajar todo al navegador para
-- filtrar con un .filter() seria colgar la maquina del local.
--
-- Devuelve un solo JSONB con el total (para paginar) y la pagina pedida.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.despacho_operaciones(
  p_desde         DATE,
  p_hasta         DATE,
  p_limite        INTEGER DEFAULT 50,
  p_offset        INTEGER DEFAULT 0,
  p_numero        BIGINT  DEFAULT NULL,
  p_departamento  TEXT    DEFAULT NULL,
  p_cajero        TEXT    DEFAULT NULL,
  p_solo_anulados BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $fn$
  WITH filtrados AS (
    SELECT t.*
    FROM despacho_tickets t
    -- Buscar por numero ignora el periodo a proposito: si alguien pega un
    -- comprobante suelto espera encontrarlo, no que le digan que no existe
    -- porque el filtro de fechas estaba en otro mes.
    WHERE (p_numero IS NOT NULL OR t.fecha BETWEEN p_desde AND p_hasta)
      AND (p_numero IS NULL OR t.numero_comprobante = p_numero)
      AND (p_cajero IS NULL OR t.cajero = p_cajero)
      AND (p_solo_anulados IS NULL OR t.anulado = p_solo_anulados)
      AND (
        p_departamento IS NULL
        OR EXISTS (
          SELECT 1 FROM despacho_ticket_items i
          WHERE i.ticket_id = t.id AND i.codigo = p_departamento
        )
      )
  ),
  pagina AS (
    SELECT *
    FROM filtrados
    -- Por numero y no por hora: el numero de comprobante es la secuencia
    -- fiscal, y dos tickets pueden compartir el mismo segundo.
    ORDER BY numero_comprobante DESC
    LIMIT GREATEST(p_limite, 0)
    OFFSET GREATEST(p_offset, 0)
  )
  SELECT jsonb_build_object(
    'total',   (SELECT COUNT(*) FROM filtrados),
    'importe', (SELECT COALESCE(SUM(importe_total), 0) FROM filtrados WHERE NOT anulado),
    'filas', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x->>'numero')::BIGINT DESC)
      FROM (
        SELECT jsonb_build_object(
          'id',            p.id,
          'numero',        p.numero_comprobante,
          'tipo',          p.tipo_comprobante,
          'fechaHora',     to_char(p.fecha_hora, 'YYYY-MM-DD"T"HH24:MI:SS'),
          'importeTotal',  p.importe_total,
          'ivaTotal',      p.iva_total,
          'anulado',       p.anulado,
          'formaPago',     p.forma_pago,
          'cajero',        p.cajero,
          'items', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'codigo',         i.codigo,
                'descripcion',    i.descripcion,
                'cantidad',       i.cantidad,
                'precioUnitario', i.precio_unitario,
                'porcentajeIva',  i.porcentaje_iva,
                'importe',        i.importe
              ) ORDER BY i.linea
            )
            FROM despacho_ticket_items i WHERE i.ticket_id = p.id
          ), '[]'::JSONB)
        ) AS x
        FROM pagina p
      ) s
    ), '[]'::JSONB)
  );
$fn$;

-- Valores para poblar los combos de filtro sin recorrer la tabla entera
-- desde el navegador.
CREATE OR REPLACE FUNCTION public.despacho_filtros(
  p_desde DATE,
  p_hasta DATE
)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $fn$
  SELECT jsonb_build_object(
    'departamentos', COALESCE((
      SELECT jsonb_agg(x ORDER BY x->>'codigo')
      FROM (
        SELECT DISTINCT jsonb_build_object('codigo', i.codigo, 'descripcion', i.descripcion) AS x
        FROM despacho_ticket_items i
        JOIN despacho_tickets t ON t.id = i.ticket_id
        WHERE t.fecha BETWEEN p_desde AND p_hasta
      ) s
    ), '[]'::JSONB),
    'cajeros', COALESCE((
      SELECT jsonb_agg(DISTINCT cajero ORDER BY cajero)
      FROM despacho_tickets
      WHERE fecha BETWEEN p_desde AND p_hasta AND cajero IS NOT NULL
    ), '[]'::JSONB)
  );
$fn$;

-- El filtro por numero de comprobante busca en toda la tabla, no solo dentro
-- del periodo: si alguien pega un numero suelto, esperar encontrarlo.
CREATE INDEX IF NOT EXISTS despacho_tickets_numero_idx
  ON public.despacho_tickets (numero_comprobante);

CREATE INDEX IF NOT EXISTS despacho_ticket_items_codigo_idx
  ON public.despacho_ticket_items (codigo);

COMMIT;
