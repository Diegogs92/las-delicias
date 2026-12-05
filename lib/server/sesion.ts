import { NextResponse } from 'next/server';
import { rolPermitido, type SesionUsuario, type UserRole } from '@/lib/auth/roles';
import { derivarSecreto, firmarSesion, verificarSesion } from '@/lib/auth/token';

// Sesion del panel del lado del servidor: cookie httpOnly con un token firmado.

export const NOMBRE_COOKIE_SESION = 'ld_sesion';
export const DURACION_SESION_SEGUNDOS = 12 * 60 * 60;

export const MENSAJE_SESION_VENCIDA = 'Tu sesión venció, volvé a ingresar.';

/** Sin service role key no se puede firmar ni verificar: falla cerrado. */
function obtenerSecreto(): Buffer | null {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return clave ? derivarSecreto(clave) : null;
}

function leerCookie(request: Request, nombre: string): string | null {
  const cabecera = request.headers.get('cookie');
  if (!cabecera) return null;
  for (const parte of cabecera.split(';')) {
    const separador = parte.indexOf('=');
    if (separador === -1) continue;
    if (parte.slice(0, separador).trim() === nombre) {
      return parte.slice(separador + 1).trim() || null;
    }
  }
  return null;
}

export function leerSesion(request: Request): SesionUsuario | null {
  const secreto = obtenerSecreto();
  if (!secreto) return null;
  const payload = verificarSesion(leerCookie(request, NOMBRE_COOKIE_SESION), secreto);
  if (!payload) return null;
  return {
    role: payload.role,
    username: payload.username,
    name: payload.name ?? null,
    employeeId: payload.employeeId ?? null,
    sucursal: payload.sucursal ?? null,
  };
}

/**
 * Devuelve la sesion, o la respuesta de error lista para devolver:
 * 401 sin sesion valida, 403 si el rol no esta en `rolesPermitidos`.
 * Uso: `const sesion = requerirSesion(request, ROLES); if (sesion instanceof NextResponse) return sesion;`
 */
export function requerirSesion(
  request: Request,
  rolesPermitidos?: readonly UserRole[]
): SesionUsuario | NextResponse {
  if (!obtenerSecreto()) {
    return NextResponse.json({ ok: false, error: 'Sesión no configurada en el servidor.' }, { status: 500 });
  }
  const sesion = leerSesion(request);
  if (!sesion) {
    return NextResponse.json({ ok: false, error: MENSAJE_SESION_VENCIDA }, { status: 401 });
  }
  if (!rolPermitido(sesion.role, rolesPermitidos)) {
    return NextResponse.json({ ok: false, error: 'No tenés permiso para esta acción.' }, { status: 403 });
  }
  return sesion;
}

const opcionesCookie = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge,
});

/** Firma la sesion y la deja en la respuesta. Tira si falta la service role key. */
export function aplicarCookieSesion(respuesta: NextResponse, sesion: SesionUsuario): NextResponse {
  const secreto = obtenerSecreto();
  if (!secreto) throw new Error('Sesión no configurada en el servidor.');
  const token = firmarSesion(
    {
      username: String(sesion.username ?? ''),
      role: sesion.role,
      name: sesion.name ?? null,
      employeeId: sesion.employeeId ?? null,
      sucursal: sesion.sucursal ?? null,
      exp: Math.floor(Date.now() / 1000) + DURACION_SESION_SEGUNDOS,
    },
    secreto
  );
  respuesta.cookies.set(NOMBRE_COOKIE_SESION, token, opcionesCookie(DURACION_SESION_SEGUNDOS));
  return respuesta;
}

export function borrarCookieSesion(respuesta: NextResponse): NextResponse {
  respuesta.cookies.set(NOMBRE_COOKIE_SESION, '', opcionesCookie(0));
  return respuesta;
}
