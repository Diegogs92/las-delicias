-- Cupo diario de produccion: defensa contra dos pedidos simultaneos.
--
-- La API ya controla el cupo antes de crear el pedido, pero control e insert son
-- pasos separados: dos clientes a la vez podian pasar los dos. Este trigger toma
-- un lock por fecha, vuelve a contar ya con los items nuevos y rechaza el insert
-- si el dia se excede. La app borra la cabecera cuando falla el insert de items.
--
-- Solo cubre los Sanguchitos online. Los valores replican lib/capacidad.ts: si
-- cambian alli, hay que cambiarlos aca.

BEGIN;

CREATE OR REPLACE FUNCTION public.verificar_cupo_sanguchitos()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fecha     DATE;
  v_capacidad INTEGER;
  v_online    BIGINT;
  v_local     BIGINT;
BEGIN
  FOR v_fecha IN
    SELECT DISTINCT p.fecha_retiro
    FROM items_nuevos n
    JOIN tienda_virtual_pedidos p ON p.id = n.pedido_id
    WHERE p.tipo = 'sanguchitos'
      AND p.fecha_retiro IS NOT NULL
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

    -- Se libera solo al terminar la transaccion.
    PERFORM pg_advisory_xact_lock(hashtext('cupo_sanguchitos:' || v_fecha::text));

    -- Online sin pedido real (incluye los items recien insertados).
    SELECT COALESCE(SUM(i.cantidad), 0)
      INTO v_online
      FROM tienda_virtual_pedidos p
      JOIN tienda_virtual_pedido_items i ON i.pedido_id = p.id
     WHERE p.tipo = 'sanguchitos'
       AND p.fecha_retiro = v_fecha
       AND p.estado <> 'rechazada'
       AND p.pedido_real_id IS NULL;

    -- Pedidos del local, sin Picadas ni Bocaditos.
    SELECT COALESCE(SUM(s.cantidad), 0)
      INTO v_local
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
           ) NOT IN ('Picadas', 'Bocaditos');

    IF v_online + v_local > v_capacidad THEN
      RAISE EXCEPTION 'Ya no quedan suficientes sanguchitos para el %. Baja la cantidad o elegi otro dia.',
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
