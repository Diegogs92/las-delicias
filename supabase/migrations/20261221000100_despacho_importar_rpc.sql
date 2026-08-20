BEGIN;

-- ---------------------------------------------------------------------------
-- Importacion y lectura del modulo Despacho.
--
-- El .PEM de un mes son 38 MB y 21.000 comprobantes: no entra en el body de
-- una API route ni se procesa dentro del timeout de una funcion. Por eso el
-- navegador descifra y parsea el archivo, y manda los tickets en lotes. Cada
-- lote es UNA llamada a esta funcion, que hace todo en una transaccion.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.despacho_importar_lote(
  p_cinta_id    UUID,
  p_punto_venta INTEGER,
  p_tickets     JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_ids BIGINT[];
BEGIN
  IF p_tickets IS NULL OR jsonb_array_length(p_tickets) = 0 THEN
    RETURN 0;
  END IF;

  WITH entrada AS (
    SELECT
      (t->>'numero')::BIGINT            AS numero_comprobante,
      (t->>'tipoComprobante')::INTEGER  AS tipo_comprobante,
      (t->>'fechaHora')::TIMESTAMP      AS fecha_hora,
      (t->>'importeTotal')::NUMERIC     AS importe_total,
      (t->>'ivaTotal')::NUMERIC         AS iva_total,
      COALESCE((t->>'anulado')::BOOLEAN, false)  AS anulado,
      NULLIF(t->>'codigoFormaPago', '')::INTEGER AS codigo_forma_pago,
      NULLIF(t->>'formaPago', '')       AS forma_pago,
      NULLIF(t->>'cajero', '')          AS cajero
    FROM jsonb_array_elements(p_tickets) AS t
  ),
  guardados AS (
    INSERT INTO despacho_tickets (
      cinta_id, punto_venta, tipo_comprobante, numero_comprobante,
      fecha_hora, fecha, importe_total, iva_total, anulado,
      codigo_forma_pago, forma_pago, cajero
    )
    SELECT
      p_cinta_id, p_punto_venta, e.tipo_comprobante, e.numero_comprobante,
      e.fecha_hora, e.fecha_hora::DATE, e.importe_total, e.iva_total, e.anulado,
      e.codigo_forma_pago, e.forma_pago, e.cajero
    FROM entrada e
    ON CONFLICT (punto_venta, tipo_comprobante, numero_comprobante) DO UPDATE
      SET cinta_id          = EXCLUDED.cinta_id,
          fecha_hora        = EXCLUDED.fecha_hora,
          fecha             = EXCLUDED.fecha,
          importe_total     = EXCLUDED.importe_total,
          iva_total         = EXCLUDED.iva_total,
          anulado           = EXCLUDED.anulado,
          codigo_forma_pago = EXCLUDED.codigo_forma_pago,
          forma_pago        = EXCLUDED.forma_pago,
          cajero            = EXCLUDED.cajero
    RETURNING id
  )
  SELECT array_agg(id) INTO v_ids FROM guardados;

  -- Los items se reemplazan enteros: el ticket es la unidad, y asi una
  -- reimportacion corregida no deja renglones viejos colgados.
  DELETE FROM despacho_ticket_items WHERE ticket_id = ANY(v_ids);

  INSERT INTO despacho_ticket_items (
    ticket_id, linea, codigo, descripcion, cantidad,
    precio_unitario, porcentaje_iva, importe_iva, importe
  )
  SELECT
    st.id,
    (it.orden - 1)::SMALLINT,
    COALESCE(it.dato->>'codigo', ''),
    COALESCE(it.dato->>'descripcion', ''),
    COALESCE((it.dato->>'cantidad')::NUMERIC, 0),
    COALESCE((it.dato->>'precioUnitario')::NUMERIC, 0),
    COALESCE((it.dato->>'porcentajeIva')::NUMERIC, 0),
    COALESCE((it.dato->>'importeIva')::NUMERIC, 0),
    COALESCE((it.dato->>'importe')::NUMERIC, 0)
  FROM jsonb_array_elements(p_tickets) AS t
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(t->'items', '[]'::JSONB))
    WITH ORDINALITY AS it(dato, orden)
  JOIN despacho_tickets st
    ON st.punto_venta        = p_punto_venta
   AND st.tipo_comprobante   = (t->>'tipoComprobante')::INTEGER
   AND st.numero_comprobante = (t->>'numero')::BIGINT;

  RETURN COALESCE(array_length(v_ids, 1), 0);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.despacho_importar_cierres_z(
  p_cinta_id    UUID,
  p_punto_venta INTEGER,
  p_cierres     JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_cantidad INTEGER;
BEGIN
  IF p_cierres IS NULL OR jsonb_array_length(p_cierres) = 0 THEN
    RETURN 0;
  END IF;

  WITH guardados AS (
    INSERT INTO despacho_cierres_z (
      cinta_id, punto_venta, numero_z, fecha_hora, fecha, cantidad_comprobantes,
      total_gravado, total_no_gravado, total_exento, importe_total, cantidad_bloqueos
    )
    SELECT
      p_cinta_id,
      p_punto_venta,
      (z->>'numeroZ')::INTEGER,
      (z->>'fechaHora')::TIMESTAMP,
      (z->>'fecha')::DATE,
      COALESCE((z->>'cantidadComprobantes')::INTEGER, 0),
      COALESCE((z->>'totalGravado')::NUMERIC, 0),
      COALESCE((z->>'totalNoGravado')::NUMERIC, 0),
      COALESCE((z->>'totalExento')::NUMERIC, 0),
      COALESCE((z->>'importeTotal')::NUMERIC, 0),
      COALESCE((z->>'cantidadBloqueos')::INTEGER, 0)
    FROM jsonb_array_elements(p_cierres) AS z
    ON CONFLICT (punto_venta, numero_z) DO UPDATE
      SET cinta_id              = EXCLUDED.cinta_id,
          fecha_hora            = EXCLUDED.fecha_hora,
          fecha                 = EXCLUDED.fecha,
          cantidad_comprobantes = EXCLUDED.cantidad_comprobantes,
          total_gravado         = EXCLUDED.total_gravado,
          total_no_gravado      = EXCLUDED.total_no_gravado,
          total_exento          = EXCLUDED.total_exento,
          importe_total         = EXCLUDED.importe_total,
          cantidad_bloqueos     = EXCLUDED.cantidad_bloqueos
    RETURNING 1
  )
  SELECT COUNT(*)::INTEGER INTO v_cantidad FROM guardados;

  RETURN v_cantidad;
END;
$fn$;

-- ---------------------------------------------------------------------------
-- Resumen del periodo. Se agrega en la base y no en el navegador: mandarle
-- 21.000 tickets al encargado para que el browser los sume es maltratarlo.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.despacho_resumen(
  p_desde DATE,
  p_hasta DATE
)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $fn$
  WITH tickets AS (
    SELECT * FROM despacho_tickets
    WHERE fecha BETWEEN p_desde AND p_hasta
  ),
  vivos AS (
    SELECT * FROM tickets WHERE NOT anulado
  )
  SELECT jsonb_build_object(
    'kpis', (
      SELECT jsonb_build_object(
        'facturacion',    COALESCE(SUM(importe_total), 0),
        'iva',            COALESCE(SUM(iva_total), 0),
        'tickets',        COUNT(*),
        'anulados',       (SELECT COUNT(*) FROM tickets WHERE anulado),
        'ticketPromedio', COALESCE(AVG(importe_total), 0),
        'primerDia',      (SELECT MIN(fecha) FROM tickets),
        'ultimoDia',      (SELECT MAX(fecha) FROM tickets)
      ) FROM vivos
    ),
    'porDia', COALESCE((
      SELECT jsonb_agg(x ORDER BY x->>'fecha')
      FROM (
        SELECT jsonb_build_object(
          'fecha',    fecha,
          'total',    SUM(importe_total),
          'tickets',  COUNT(*),
          'promedio', AVG(importe_total)
        ) AS x
        FROM vivos GROUP BY fecha
      ) s
    ), '[]'::JSONB),
    'porHora', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x->>'hora')::INT)
      FROM (
        SELECT jsonb_build_object(
          'hora',    EXTRACT(HOUR FROM fecha_hora)::INT,
          'total',   SUM(importe_total),
          'tickets', COUNT(*)
        ) AS x
        FROM vivos GROUP BY EXTRACT(HOUR FROM fecha_hora)
      ) s
    ), '[]'::JSONB),
    'porDepartamento', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x->>'total')::NUMERIC DESC)
      FROM (
        SELECT jsonb_build_object(
          'codigo',      i.codigo,
          'descripcion', MIN(i.descripcion),
          'total',       SUM(i.importe),
          'unidades',    SUM(i.cantidad),
          'tickets',     COUNT(DISTINCT i.ticket_id)
        ) AS x
        FROM despacho_ticket_items i
        JOIN vivos v ON v.id = i.ticket_id
        GROUP BY i.codigo
      ) s
    ), '[]'::JSONB),
    'porFormaPago', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x->>'total')::NUMERIC DESC)
      FROM (
        SELECT jsonb_build_object(
          'formaPago', COALESCE(forma_pago, 'SIN DATO'),
          'total',     SUM(importe_total),
          'tickets',   COUNT(*)
        ) AS x
        FROM vivos GROUP BY forma_pago
      ) s
    ), '[]'::JSONB),
    'cierresZ', COALESCE((
      SELECT jsonb_agg(x ORDER BY (x->>'numeroZ')::INT)
      FROM (
        SELECT jsonb_build_object(
          'numeroZ',      z.numero_z,
          'fecha',        z.fecha,
          'importeTotal', z.importe_total,
          'comprobantes', z.cantidad_comprobantes,
          'bloqueos',     z.cantidad_bloqueos,
          -- Diferencia contra lo que suman los tickets importados de ese dia.
          -- Distinta de cero = falta importar un archivo o algo se corrompio.
          'diferencia',   z.importe_total - COALESCE((
            SELECT SUM(t.importe_total) FROM tickets t WHERE t.fecha = z.fecha
          ), 0)
        ) AS x
        FROM despacho_cierres_z z
        WHERE z.fecha BETWEEN p_desde AND p_hasta
      ) s
    ), '[]'::JSONB)
  );
$fn$;

COMMIT;
