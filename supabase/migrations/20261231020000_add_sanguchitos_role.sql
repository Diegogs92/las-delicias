-- Agrega el rol 'sanguchitos': acceso exclusivo a la seccion Sanguchitos (/pedidos).
-- Idempotente: solo reemplaza el CHECK del rol. No modifica datos.

ALTER TABLE empleados DROP CONSTRAINT IF EXISTS empleados_rol_check;
ALTER TABLE empleados ADD CONSTRAINT empleados_rol_check
  CHECK (rol IN ('admin', 'developer', 'empleado', 'estudio', 'tienda_virtual', 'stock', 'sanguchitos'));
