-- Eliminar la restricción CHECK en la columna usuario para permitir cualquier nombre
ALTER TABLE fanzolato_operaciones DROP CONSTRAINT IF EXISTS fanzolato_operaciones_usuario_check;
