// Roles y sesion de usuario. Puro: lo usan tanto el AuthContext (cliente) como
// las rutas API (servidor), asi la derivacion de rol es una sola.

export type UserRole = 'admin' | 'developer' | 'empleado' | 'estudio' | 'tienda_virtual' | 'stock' | 'sanguchitos';
export type Sucursal = 'CC' | 'YB' | 'ambas' | null;

/** Lo que el cliente guarda y lo que viaja firmado en la cookie de sesion. */
export interface SesionUsuario {
  role: UserRole;
  name?: string | null;
  username?: string | null;
  employeeId?: string | null;
  sucursal?: Sucursal;
}

export const VALID_ROLES: UserRole[] = ['admin', 'developer', 'empleado', 'estudio', 'tienda_virtual', 'stock', 'sanguchitos'];

/** El usuario que siempre entra como developer, tenga el rol que tenga cargado. */
export const USUARIO_DEVELOPER = 'dgarcias';

/** Convierte roles viejos (almacenados en localStorage o en `empleados.rol`) al sistema actual. */
export function migrateRole(raw: string): UserRole {
  switch (raw) {
    case 'user':      return 'empleado';
    case 'lector':    return 'estudio';
    case 'salon':     return 'tienda_virtual';
    case 'fanzolato': return 'empleado';
    default:
      return VALID_ROLES.includes(raw as UserRole) ? (raw as UserRole) : 'empleado';
  }
}

export function derivarRol(username: string | null | undefined, rolCrudo: string | null | undefined): UserRole {
  return username === USUARIO_DEVELOPER ? 'developer' : migrateRole(rolCrudo ?? '');
}

/** Sin lista (o lista vacia) alcanza con tener sesion. */
export function rolPermitido(rol: UserRole, permitidos?: readonly UserRole[]): boolean {
  if (!permitidos || permitidos.length === 0) return true;
  return permitidos.includes(rol);
}
