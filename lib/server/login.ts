import { compare } from 'bcryptjs';
import { timingSafeEqual } from 'node:crypto';
import { derivarRol, type SesionUsuario, type Sucursal } from '@/lib/auth/roles';

// Verificacion de credenciales del lado del servidor. Las reglas son las mismas
// que tenia el AuthContext: admin fijo primero y despues `empleados` con bcrypt.

export interface EmpleadoLogin {
  id: string;
  nombre: string | null;
  usuario: string;
  password_hash: string | null;
  rol: string | null;
  sucursal: string | null;
}

export type BuscarEmpleado = (usuario: string) => Promise<EmpleadoLogin | null>;

const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'delicias-admin';

const iguales = (a: string, b: string) => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
};

export async function verificarCredenciales(
  username: string,
  password: string,
  buscarEmpleado: BuscarEmpleado
): Promise<SesionUsuario | null> {
  const usuario = String(username ?? '').trim().toLowerCase();
  const clave = String(password ?? '').trim();
  if (!usuario || !clave) return null;

  if (usuario === ADMIN_USERNAME && iguales(clave, ADMIN_PASSWORD)) {
    return { role: 'admin', name: 'Administrador', username: ADMIN_USERNAME };
  }

  const empleado = await buscarEmpleado(usuario);
  if (!empleado?.password_hash) return null;

  const claveOk = await compare(clave, empleado.password_hash);
  if (!claveOk) return null;

  return {
    role: derivarRol(usuario, empleado.rol),
    name: empleado.nombre,
    username: empleado.usuario,
    employeeId: empleado.id,
    sucursal: (empleado.sucursal as Sucursal) ?? null,
  };
}
