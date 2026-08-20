BEGIN;

-- ---------------------------------------------------------------------------
-- Corrige la conciliacion contra los cierres Z: va por DIA, no por Z.
--
-- Un dia puede tener MAS DE UN cierre Z (el equipo se cierra dos veces). Con
-- los datos reales de julio 2026 pasa tres veces:
--   19/07 -> Z708 con todo el dia + Z709 en $0
--   21/07 -> Z711 ($5.059.535) + Z712 ($176.000), que suman el dia exacto
--   28/07 -> Z719 en $0 + Z720 con todo el dia
--
-- La version anterior comparaba CADA Z contra el total del dia completo, asi
-- que esos seis cierres marcaban descuadre aunque la suma diera perfecta.
-- Ahora se agrupa por fecha: suma de los Z del dia contra suma de los tickets
-- del dia. Se agrega la clave 'conciliacion' y los Z dejan de traer
-- 'diferencia' propia, que era justamente el numero enganoso.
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
  ),
  zetas AS (
    SELECT * FROM despacho_cierres_z
    WHERE fecha BETWEEN p_desde AND p_hasta
  ),
  -- Un renglon por dia con cierre: lo que declara AFIP contra lo que suman
  -- los comprobantes importados de esa fecha.
  conciliacion AS (
    SELECT
      z.fecha,
      COUNT(*)                AS cantidad_z,
      SUM(z.importe_total)    AS total_z,
      COALESCE((SELECT SUM(t.importe_total) FROM tickets t WHERE t.fecha = z.fecha), 0)
                              AS total_tickets
    FROM zetas z
    GROUP BY z.fecha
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
          'bloqueos',     z.cantidad_bloqueos
        ) AS x
        FROM zetas z
      ) s
    ), '[]'::JSONB),
    'conciliacion', COALESCE((
      SELECT jsonb_agg(x ORDER BY x->>'fecha')
      FROM (
        SELECT jsonb_build_object(
          'fecha',        c.fecha,
          'cierres',      c.cantidad_z,
          'totalZ',       c.total_z,
          'totalTickets', c.total_tickets,
          -- Distinta de cero = falta importar la cinta testigo de ese dia,
          -- o sobra. Con dos cierres en el mismo dia se comparan sumados.
          'diferencia',   c.total_z - c.total_tickets
        ) AS x
        FROM conciliacion c
      ) s
    ), '[]'::JSONB)
  );
$fn$;

COMMIT;
