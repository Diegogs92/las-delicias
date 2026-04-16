-- Add 'salon' role to empleados table
-- This allows creating staff with access only to tienda-virtual admin

-- Alter the rol column constraint to include 'salon'
ALTER TABLE empleados DROP CONSTRAINT IF EXISTS empleados_rol_check;
ALTER TABLE empleados ADD CONSTRAINT empleados_rol_check
  CHECK (rol IN ('admin', 'user', 'developer', 'lector', 'salon'));

-- Add comment explaining the salon role
COMMENT ON CONSTRAINT empleados_rol_check ON empleados IS
  'Roles: admin (full access), developer (admin+dev features), user (standard), lector (read-only), salon (tienda-virtual admin only)';

-- Create example salon user: "salon" / "1234"
-- Hash for "1234": $2a$10$XKc0SrHMIzr0nXfPCIxMOOLVHlSUdkbKj6PVz6r.TpQq0Ej.G4uC2
-- You can delete this after testing if you don't want to keep it
INSERT INTO empleados (nombre, usuario, password_hash, rol)
VALUES (
  'Usuario Salón',
  'salon',
  '$2a$10$XKc0SrHMIzr0nXfPCIxMOOLVHlSUdkbKj6PVz6r.TpQq0Ej.G4uC2',
  'salon'
)
ON CONFLICT (usuario) DO UPDATE SET
  rol = 'salon'
WHERE empleados.rol != 'salon';
