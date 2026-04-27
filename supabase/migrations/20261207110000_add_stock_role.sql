-- Agrega el rol 'stock': acceso exclusivo a la sección Stock

ALTER TABLE empleados DROP CONSTRAINT IF EXISTS empleados_rol_check;
ALTER TABLE empleados ADD CONSTRAINT empleados_rol_check
  CHECK (rol IN ('admin', 'developer', 'empleado', 'estudio', 'tienda_virtual', 'stock'));
