-- Los Cierres Z de Yerba Buena registrados desde Fanzolato se insertaban sin la
-- columna `sucursal`, por lo que caían en el DEFAULT 'don_bosco'. El insert ya
-- manda la sucursal correcta; acá se corrigen las filas que quedaron mal.

BEGIN;

UPDATE public.gastos
SET sucursal = 'fanzolato'
WHERE sucursal <> 'fanzolato'
  AND btrim(lower(concepto)) LIKE '%yerba buena%';

COMMIT;
