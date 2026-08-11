-- Limpia los importe_redondeado en 0 generados por el bug del PATCH de
-- /api/fanzolato/operaciones: el front enviaba `importe_redondeado: null`
-- para quitar el redondeo, pero la API hacía Number(null) => 0.
-- Un redondeo en 0 no es un valor válido: la UI usa `importe_redondeado ?? importe`
-- y mostraba $0 en operaciones que sí tenían importe.

UPDATE fanzolato_operaciones
   SET importe_redondeado = NULL
 WHERE importe_redondeado = 0;
