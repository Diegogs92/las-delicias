import { createHmac, timingSafeEqual } from 'node:crypto';
import { VALID_ROLES, type Sucursal, type UserRole } from './roles';

// Token de sesion firmado con HMAC-SHA256: `<payload base64url>.<firma base64url>`.
// Solo servidor (usa node:crypto). No cifra: el payload es legible, pero no se
// puede modificar sin la clave.

export interface PayloadSesion {
  username: string;
  role: UserRole;
  name?: string | null;
  employeeId?: string | null;
  sucursal?: Sucursal;
  /** Vencimiento, en segundos desde epoch. */
  exp: number;
}

const ETIQUETA_SECRETO = 'las-delicias:sesion:v1';
const SUCURSALES = new Set(['CC', 'YB', 'ambas']);

/**
 * La clave de firma sale de la service role key con una etiqueta fija: no hace
 * falta otra variable de entorno y la service role key nunca se usa en crudo.
 */
export function derivarSecreto(clave: string): Buffer {
  return createHmac('sha256', clave).update(ETIQUETA_SECRETO).digest();
}

const firmar = (datos: string, secreto: Buffer) =>
  createHmac('sha256', secreto).update(datos).digest('base64url');

export function firmarSesion(payload: PayloadSesion, secreto: Buffer): string {
  const datos = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${datos}.${firmar(datos, secreto)}`;
}

function normalizarPayload(valor: unknown): PayloadSesion | null {
  if (!valor || typeof valor !== 'object') return null;
  const v = valor as Record<string, unknown>;
  if (typeof v.username !== 'string' || !v.username) return null;
  if (typeof v.role !== 'string' || !VALID_ROLES.includes(v.role as UserRole)) return null;
  if (typeof v.exp !== 'number' || !Number.isFinite(v.exp)) return null;

  const payload: PayloadSesion = { username: v.username, role: v.role as UserRole, exp: v.exp };
  if (typeof v.name === 'string' || v.name === null) payload.name = v.name as string | null;
  if (typeof v.employeeId === 'string' || v.employeeId === null) payload.employeeId = v.employeeId as string | null;
  if (v.sucursal === null || (typeof v.sucursal === 'string' && SUCURSALES.has(v.sucursal))) {
    payload.sucursal = v.sucursal as Sucursal;
  }
  return payload;
}

/** Devuelve el payload si la firma es valida y no vencio; si no, null. */
export function verificarSesion(
  token: string | null | undefined,
  secreto: Buffer,
  ahoraMs: number = Date.now()
): PayloadSesion | null {
  if (!token || typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length !== 2) return null;
  const [datos, firma] = partes;
  if (!datos || !firma) return null;

  const esperada = Buffer.from(firmar(datos, secreto), 'utf8');
  const recibida = Buffer.from(firma, 'utf8');
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;

  let crudo: unknown;
  try {
    crudo = JSON.parse(Buffer.from(datos, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  const payload = normalizarPayload(crudo);
  if (!payload) return null;
  if (payload.exp * 1000 <= ahoraMs) return null;
  return payload;
}
