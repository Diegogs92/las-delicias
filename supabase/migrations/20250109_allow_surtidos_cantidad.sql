-- Permitir cantidades flexibles para variedades de surtidos
ALTER TABLE sandwiches DROP CONSTRAINT IF EXISTS sandwiches_cantidad_check;

ALTER TABLE sandwiches
ADD CONSTRAINT sandwiches_cantidad_check
CHECK (
  (
    variedad IN ('Surtidos', 'Surtidos sin verduras', 'Bocaditos', 'Picada')
    AND cantidad >= 1
  )
  OR
  (
    variedad NOT IN ('Surtidos', 'Surtidos sin verduras', 'Bocaditos', 'Picada')
    AND cantidad >= 8
    AND cantidad <= 96
    AND MOD(cantidad, 8) = 0
  )
);
