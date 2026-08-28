-- La devolución a Casa Central es del DÍA, no de un remito.
--
-- El modelo anterior la ataba a un remito (y un remito tiene turno), así que si
-- en la fecha había remito de Mañana y de Tarde, la devolución cargada sobre uno
-- no podía tocar los productos del otro: quedaban sin poder devolverse y el
-- segundo remito quedaba trabado en 'abierto' para siempre.
--
-- Ahora la devolución del día es una fila propia con la fecha como clave
-- primaria. Esa PK es la garantía atómica de "una sola por día" — reemplaza al
-- índice parcial sobre fanzolato_remitos, que ya no alcanza porque al cerrar el
-- día TODOS los remitos de esa fecha llevan devuelto_at.

CREATE TABLE IF NOT EXISTS public.fanzolato_devoluciones_dia (
  fecha      DATE PRIMARY KEY,
  usuario    TEXT NOT NULL,
  notas      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fanzolato_devoluciones_dia ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fanzolato_devoluciones_dia_select" ON public.fanzolato_devoluciones_dia FOR SELECT USING (true);
CREATE POLICY "fanzolato_devoluciones_dia_insert" ON public.fanzolato_devoluciones_dia FOR INSERT WITH CHECK (true);
CREATE POLICY "fanzolato_devoluciones_dia_update" ON public.fanzolato_devoluciones_dia FOR UPDATE USING (true);
CREATE POLICY "fanzolato_devoluciones_dia_delete" ON public.fanzolato_devoluciones_dia FOR DELETE USING (true);

-- Backfill: cada fecha que ya tenga una devolución registrada pasa a la tabla
-- nueva antes de soltar la restricción vieja.
INSERT INTO public.fanzolato_devoluciones_dia (fecha, usuario, created_at)
SELECT DISTINCT ON (fecha)
       fecha,
       COALESCE(usuario_devolucion, usuario_recepcion),
       devuelto_at
  FROM public.fanzolato_remitos
 WHERE devuelto_at IS NOT NULL
 ORDER BY fecha, devuelto_at
ON CONFLICT (fecha) DO NOTHING;

-- Cerrar el día cierra todos sus remitos, así que varias filas de la misma
-- fecha pueden tener devuelto_at. La unicidad ahora vive en la tabla de arriba.
DROP INDEX IF EXISTS public.fanzolato_remitos_devolucion_diaria;
