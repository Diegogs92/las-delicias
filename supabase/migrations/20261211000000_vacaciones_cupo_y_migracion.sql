-- Vacaciones: cupo de días disponibles por empleado + unificación del store.
--
-- 1) Columna de cupo (saldo corrido configurable por empleado).
-- 2) Migración de datos: las vacaciones cargadas desde la ficha viven en
--    empleados_planilla_dias (tipo='vacaciones') como rango en una sola fila
--    (fecha = desde, fecha_hasta = hasta). Las copiamos a empleados_vacaciones,
--    que pasa a ser la fuente de verdad única (lo lee el panel de fichajes).
--    No borramos las filas viejas: quedan como respaldo hasta validar.

BEGIN;

ALTER TABLE public.empleados
  ADD COLUMN IF NOT EXISTS vacaciones_dias_disponibles INT NOT NULL DEFAULT 0;

-- Copia idempotente: solo inserta rangos que no existan ya en el destino.
INSERT INTO public.empleados_vacaciones (empleado_id, fecha_inicio, fecha_fin, observaciones)
SELECT
  pd.empleado_id,
  pd.fecha,
  COALESCE(pd.fecha_hasta, pd.fecha),
  pd.observaciones
FROM public.empleados_planilla_dias pd
WHERE pd.tipo = 'vacaciones'
  AND pd.fecha IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.empleados_vacaciones ev
    WHERE ev.empleado_id = pd.empleado_id
      AND ev.fecha_inicio = pd.fecha
      AND ev.fecha_fin = COALESCE(pd.fecha_hasta, pd.fecha)
  );

COMMIT;
