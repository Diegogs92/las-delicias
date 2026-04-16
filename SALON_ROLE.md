# Rol "Salón" - Tienda Virtual Admin

## Descripción

El rol **"Salón"** permite que los empleados accedan **únicamente** a la sección de administración de la tienda virtual (`/tienda-virtual-config`). No tienen acceso a ninguna otra sección del panel operativo.

Funcionalidades disponibles:
- ✅ Gestión del catálogo de productos
- ✅ Gestión de promociones
- ✅ Revisión de ventas/pedidos de tienda virtual
- ✅ Configuración de horarios y sucursales
- ❌ Pedidos internos (sanguchería)
- ❌ Stock
- ❌ Empleados
- ❌ Contabilidad
- ❌ Reventa
- ❌ Reportes

## Crear un usuario con rol "Salón"

### Opción 1: Via Supabase Studio (Recomendado)

1. Ir a **Supabase → Dashboard → SQL Editor**
2. Ejecutar la siguiente consulta:

```sql
INSERT INTO empleados (nombre, usuario, password_hash, rol, activo)
VALUES (
  'Nombre del empleado',
  'nombre_usuario',
  '$2a$10$...',  -- ver instrucciones para hash bcrypt debajo
  'salon',
  true
);
```

### Opción 2: Generar hash bcrypt

Para generar el hash de la contraseña, ejecutar en Node.js:

```javascript
const bcryptjs = require('bcryptjs');
const password = 'tu-contraseña-aqui';
const hash = bcryptjs.hashSync(password, 10);
console.log(hash);
```

Luego usar ese hash en la query anterior.

### Opción 3: Script SQL directo

```sql
-- Crear empleado "pepe" con contraseña "1234"
-- Hash de "1234": $2a$10$XKc0SrHMIzr0nXfPCIxMOOLVHlSUdkbKj6PVz6r.TpQq0Ej.G4uC2

INSERT INTO empleados (nombre, usuario, password_hash, rol, activo)
VALUES (
  'Pepe del Salón',
  'pepe',
  '$2a$10$XKc0SrHMIzr0nXfPCIxMOOLVHlSUdkbKj6PVz6r.TpQq0Ej.G4uC2',
  'salon',
  true
);
```

## Comportamiento de seguridad

- El rol "salon" está restringido a `/tienda-virtual-config` únicamente
- Si un usuario con rol "salon" intenta navegar a otras secciones (pedidos, stock, empleados, etc.) será redirigido al login
- La navegación lateral y superior oculta todas las opciones excepto "Tienda virtual"
- No tiene acceso a configuración global del sistema

## Cambiar rol de un empleado existente

```sql
UPDATE empleados
SET rol = 'salon'
WHERE usuario = 'nombre_usuario';
```

## Volver a un rol normal

```sql
UPDATE empleados
SET rol = 'user'
WHERE usuario = 'nombre_usuario';
```

## Roles disponibles

| Rol | Acceso | Descripción |
|-----|--------|-------------|
| `admin` | Todo | Acceso completo al sistema |
| `developer` | Todo | Desarrollador con acceso completo |
| `user` | Operativo | Empleado con acceso a pedidos, reventa, etc. |
| `salon` | Tienda Virtual | Solo administración de tienda virtual |
| `lector` | Reportes | Acceso de solo lectura a reportes y estadísticas |
