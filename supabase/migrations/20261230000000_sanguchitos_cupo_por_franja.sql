-- Cupo de produccion por franja: manana y tarde.
--
-- En las fechas con cupo el dia se parte en dos mitades que se agotan por su
-- lado (lib/capacidad.ts, CAPACIDAD_POR_FRANJA):
--   - MANANA = turnos 09:00 y 12:00 (el Mediodia cuenta como manana).
--   - TARDE  = turno 18:00.
--   - 23/12 y 30/12: 6000 + 6000. 24/12 y 31/12: 4000 + 4000.
-- El total del dia (12000 / 8000) se sigue controlando igual que antes.
--
-- Cada pedido se asigna a una franja por su hora_retiro: antes de las 15 es
-- manana, desde las 15 es tarde. Los pedidos sin hora o con una hora que no se
-- entiende suman al total del dia y ocupan lugar en LAS DOS franjas (no se
-- sabe en cual van a salir): nunca se ignoran. Es la misma regla que aplica la
-- app (lib/capacidad.ts, franjaDeHora y armarDisponibilidad).
--
-- Reemplaza la funcion del trigger de 20261228000000_sanguchitos_cupo_concurrencia.sql
-- con el mismo lock por fecha. Una franja solo se controla si el insert trae
-- un pedido de esa franja (o sin franja): un pedido de la tarde no se rechaza
-- porque la manana este llena.
--
-- Los valores replican lib/capacidad.ts: si cambian alli, hay que cambiarlos aca.
--
-- Aplicacion:
--   - Es idempotente: CREATE OR REPLACE FUNCTION y DROP TRIGGER IF EXISTS +
--     CREATE TRIGGER. Se puede correr mas de una vez.
--   - Es seguro aplicarla antes o despues del deploy de la app. Antes del
--     deploy la base ya frena los Sanguchitos online que excedan una franja
--     (la app vieja muestra el error que devuelve el insert); despues, la app
--     controla lo mismo antes de insertar y esto queda como defensa ante dos
--     pedidos simultaneos.
--   - El aviso de "destructive operation" del SQL editor de Supabase aparece
--     solo por el CREATE OR REPLACE FUNCTION y el DROP TRIGGER IF EXISTS (el
--     trigger se vuelve a crear en la misma transaccion). No borra tablas,
--     columnas ni datos.

BEGIN;

-- Franja de un hora_retiro: 'manana', 'tarde' o NULL si no se entiende.
CREATE OR REPLACE FUNCTION public.franja_cupo_sanguchitos(p_hora TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_valor   TEXT := lower(btrim(COALESCE(p_hora, '')));
  v_partes  TEXT[];
  v_horas   INTEGER;
  v_minutos INTEGER;
BEGIN
  IF v_valor IN ('mañana', 'manana', 'mediodía', 'mediodia') THEN
    RETURN 'manana';
  END IF;
  IF v_valor = 'tarde' THEN
    RETURN 'tarde';
  END IF;

  v_partes := regexp_match(v_valor, '^(\d{1,2}):(\d{2})(:\d{2})?$');
  IF v_partes IS NULL THEN
    RETURN NULL;
  END IF;

  v_horas := v_partes[1]::INTEGER;
  v_minutos := v_partes[2]::INTEGER;
  IF v_horas > 23 OR v_minutos > 59 THEN
    RETURN NULL;
  END IF;

  RETURN CASE WHEN v_horas < 15 THEN 'manana' ELSE 'tarde' END;
END;
$$;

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
      WHEN DATE '2026-12-23' THEN 12000
      WHEN DATE '2026-12-24' THEN 8000
      WHEN DATE '2026-12-30' THEN 12000
      WHEN DATE '2026-12-31' THEN 8000
    END;

    IF v_capacidad IS NULL THEN
      CONTINUE;
    END IF;

    v_cap_manana := CASE v_fecha
      WHEN DATE '2026-12-23' THEN 6000
      WHEN DATE '2026-12-24' THEN 4000
      WHEN DATE '2026-12-30' THEN 6000
      WHEN DATE '2026-12-31' THEN 4000
    END;
    v_cap_tarde := CASE v_fecha
      WHEN DATE '2026-12-23' THEN 6000
      WHEN DATE '2026-12-24' THEN 4000
      WHEN DATE '2026-12-30' THEN 6000
      WHEN DATE '2026-12-31' THEN 4000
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

DROP TRIGGER IF EXISTS trg_cupo_sanguchitos ON public.tienda_virtual_pedido_items;

CREATE TRIGGER trg_cupo_sanguchitos
  AFTER INSERT ON public.tienda_virtual_pedido_items
  REFERENCING NEW TABLE AS items_nuevos
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.verificar_cupo_sanguchitos();

COMMIT;
