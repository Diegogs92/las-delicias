-- Agrega 'fanzolato' como valor válido en el check constraint de empleados.rol
ALTER TABLE empleados DROP CONSTRAINT IF EXISTS empleados_rol_check;

ALTER TABLE empleados
  ADD CONSTRAINT empleados_rol_check
  CHECK (rol IN ('admin', 'user', 'developer', 'lector', 'salon', 'fanzolato'));
