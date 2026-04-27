-- Refactor de roles: renombrar valores, agregar columna sucursal y password_text

-- 1. Agregar nuevas columnas
ALTER TABLE empleados ADD COLUMN IF NOT EXISTS sucursal TEXT;
ALTER TABLE empleados ADD COLUMN IF NOT EXISTS password_text TEXT;

-- 2. Soltar el constraint viejo ANTES de migrar datos
ALTER TABLE empleados DROP CONSTRAINT IF EXISTS empleados_rol_check;

-- 3. Migrar datos
UPDATE empleados SET rol = 'empleado'                    WHERE rol = 'user';
UPDATE empleados SET rol = 'estudio'                     WHERE rol = 'lector';
UPDATE empleados SET rol = 'tienda_virtual'               WHERE rol = 'salon';
UPDATE empleados SET rol = 'empleado', sucursal = 'YB'   WHERE rol = 'fanzolato';

-- 4. Agregar el nuevo constraint con los valores actualizados
ALTER TABLE empleados ADD CONSTRAINT empleados_rol_check
  CHECK (rol IN ('admin', 'developer', 'empleado', 'estudio', 'tienda_virtual'));

-- 5. Constraint para sucursal
ALTER TABLE empleados DROP CONSTRAINT IF EXISTS empleados_sucursal_check;
ALTER TABLE empleados ADD CONSTRAINT empleados_sucursal_check
  CHECK (sucursal IS NULL OR sucursal IN ('CC', 'YB', 'ambas'));

COMMENT ON COLUMN empleados.sucursal IS 'Sucursal del empleado: CC (Don Bosco), YB (Yerba Buena), ambas. Solo aplica a rol empleado.';
COMMENT ON COLUMN empleados.password_text IS 'Contraseña en texto plano, visible solo para desarrolladores.';
