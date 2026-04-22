-- Elimina el check constraint de usuario para permitir cualquier nombre de empleado
ALTER TABLE fanzolato_operaciones
  DROP CONSTRAINT fanzolato_operaciones_usuario_check;
