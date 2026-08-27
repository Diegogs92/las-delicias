-- La devolución a Casa Central se hace UNA sola vez por día en toda la sucursal.
--
-- El camión pasa una vez a llevarse lo que sobró, así que aunque en la fecha
-- haya varios remitos (turno Mañana y turno Tarde), solo uno de ellos puede
-- registrar la devolución del día.
--
-- `devuelto_at` es la marca de "este remito ya registró la devolución": el
-- índice parcial la vuelve única por fecha. Reabrir un remito lo limpia, y eso
-- libera la fecha para volver a cargarla.

CREATE UNIQUE INDEX IF NOT EXISTS fanzolato_remitos_devolucion_diaria
  ON public.fanzolato_remitos (fecha)
  WHERE devuelto_at IS NOT NULL;
