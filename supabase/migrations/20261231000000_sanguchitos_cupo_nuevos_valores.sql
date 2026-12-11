-- Nuevos cupos de produccion por franja para las fechas de fiestas.
--
--   - 23/12 y 30/12: manana 3000, tarde 7000.
--   - 24/12 y 31/12: manana 4000, tarde 6000.
--   - Total del dia: 10000 en las cuatro fechas.
--
-- Solo reemplaza la funcion del trigger de
-- 20261230000000_sanguchitos_cupo_por_franja.sql con los valores nuevos; la
-- logica y el trigger trg_cupo_sanguchitos no cambian.
--
-- Los valores replican lib/capacidad.ts: si cambian alli, hay que cambiarlos aca.
--
-- Es idempotente (CREATE OR REPLACE FUNCTION). No borra tablas, columnas ni datos.

BEGIN;

CREATE OR REPLACE FUNCTION public.verificar_cupo_sanguchitos()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fecha         DATE;
  v_nuevas        TEXT[];
  v_capacidad     INTEGER;
  v_cap_manana    INTEGER;
  v_cap_tarde     INTEGER;
  v_manana        BIGINT;
  v_tarde         BIGINT;
  v_sin_horario   BIGINT;
BEGIN
  FOR v_fecha, v_nuevas IN
    SELECT p.fecha_retiro,
           array_agg(DISTINCT COALESCE(public.franja_cupo_sanguchitos(p.hora_retiro), 'sin_horario'))
    FROM items_nuevos n
    JOIN tienda_virtual_pedidos p ON p.id = n.pedido_id
    WHERE p.tipo = 'sanguchitos'
      AND p.fecha_retiro IS NOT NULL
    GROUP BY p.fecha_retiro
    ORDER BY 1
  LOOP
    v_capacidad := CASE v_fecha
      WHEN DATE '2026-12-23' THEN 10000
      WHEN DATE '2026-12-24' THEN 10000
      WHEN DATE '2026-12-30' THEN 10000
      WHEN DATE '2026-12-31' THEN 10000
    END;

    IF v_capacidad IS NULL THEN
      CONTINUE;
    END IF;

    v_cap_manana := CASE v_fecha
      WHEN DATE '2026-12-23' THEN 3000
      WHEN DATE '2026-12-24' THEN 4000
      WHEN DATE '2026-12-30' THEN 3000
      WHEN DATE '2026-12-31' THEN 4000
    END;
    v_cap_tarde := CASE v_fecha
      WHEN DATE '2026-12-23' THEN 7000
      WHEN DATE '2026-12-24' THEN 6000
      WHEN DATE '2026-12-30' THEN 7000
      WHEN DATE '2026-12-31' THEN 6000
    END;

    -- Mismo lock que antes. Se libera solo al terminar la transaccion.
    PERFORM pg_advisory_xact_lock(hashtext('cupo_sanguchitos:' || v_fecha::text));

    WITH unidades AS (
      -- Online sin pedido real (incluye los items recien insertados).
      SELECT public.franja_cupo_sanguchitos(p.hora_retiro) AS franja,
             i.cantidad::BIGINT AS cantidad
        FROM tienda_virtual_pedidos p
        JOIN tienda_virtual_pedido_items i ON i.pedido_id = p.id
       WHERE p.tipo = 'sanguchitos'
         AND p.fecha_retiro = v_fecha
         AND p.estado <> 'rechazada'
         AND p.pedido_real_id IS NULL
      UNION ALL
      -- Pedidos del local, sin Picadas ni Bocaditos.
      SELECT public.franja_cupo_sanguchitos(pe.hora_retiro::text) AS franja,
             s.cantidad::BIGINT AS cantidad
        FROM pedidos pe
        JOIN sandwiches s ON s.pedido_id = pe.id
       WHERE pe.fecha_retiro::date = v_fecha
         AND lower(btrim(COALESCE(pe.estado_pedido::text, ''))) NOT IN ('cancelado', 'anulado')
         AND COALESCE(
               (SELECT vp.categoria::text
                  FROM variedad_precios vp
                 WHERE btrim(vp.variedad) = s.variedad::text
                   AND vp.activo
                   AND vp.categoria IS NOT NULL
                 LIMIT 1),
               CASE s.variedad::text
                 WHEN 'Picada' THEN 'Picadas'
                 WHEN 'Bocaditos' THEN 'Bocaditos'
                 ELSE 'Sandwiches'
               END
             ) NOT IN ('Picadas', 'Bocaditos')
    )
    SELECT COALESCE(SUM(cantidad) FILTER (WHERE franja = 'manana'), 0),
           COALESCE(SUM(cantidad) FILTER (WHERE franja = 'tarde'), 0),
           COALESCE(SUM(cantidad) FILTER (WHERE franja IS NULL), 0)
      INTO v_manana, v_tarde, v_sin_horario
      FROM unidades;

    -- Total del dia.
    IF v_manana + v_tarde + v_sin_horario > v_capacidad THEN
      RAISE EXCEPTION 'Ya no quedan suficientes sanguchitos para el %. Baja la cantidad o elegi otro dia.',
        to_char(v_fecha, 'DD/MM');
    END IF;

    -- Manana: los sin horario ocupan lugar en las dos franjas.
    IF ('manana' = ANY (v_nuevas) OR 'sin_horario' = ANY (v_nuevas))
       AND v_manana + v_sin_horario > v_cap_manana THEN
      RAISE EXCEPTION 'Ya no quedan suficientes sanguchitos para la manana del %. Baja la cantidad, elegi la tarde u otro dia.',
        to_char(v_fecha, 'DD/MM');
    END IF;

    -- Tarde.
    IF ('tarde' = ANY (v_nuevas) OR 'sin_horario' = ANY (v_nuevas))
       AND v_tarde + v_sin_horario > v_cap_tarde THEN
      RAISE EXCEPTION 'Ya no quedan suficientes sanguchitos para la tarde del %. Baja la cantidad, elegi la manana u otro dia.',
        to_char(v_fecha, 'DD/MM');
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

COMMIT;
