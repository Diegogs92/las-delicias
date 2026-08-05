import { TZ } from '@/lib/fichaje/turnos';

/**
 * Fecha de HOY en zona horaria local, formato YYYY-MM-DD.
 *
 * Por qué existe: `new Date().toISOString().slice(0, 10)` devuelve la fecha en
 * UTC. Argentina es UTC-3, así que desde las 21:00 hora local esa expresión ya
 * devuelve el día siguiente — y cualquier pantalla que filtre "lo de hoy"
 * empieza a mostrar lo de mañana todas las noches.
 *
 * `en-CA` no es capricho: es el locale cuyo formato de fecha corto ya es
 * YYYY-MM-DD, así que sale ordenable y comparable sin reordenar partes.
 */
export function hoyIsoLocal(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Suma (o resta, con negativos) días a una fecha YYYY-MM-DD. */
export function sumarDias(isoDate: string, dias: number): string {
  // Se construye a mediodía UTC a propósito: así ningún desfase de zona
  // horaria puede empujar el resultado al día anterior o siguiente.
  const base = new Date(`${isoDate}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
}

/** Etiqueta corta para navegación: "jue 8 ago". */
export function etiquetaDiaCorta(isoDate: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

/** Etiqueta larga: "jueves 8 de agosto de 2026". */
export function etiquetaDiaLarga(isoDate: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${isoDate}T12:00:00Z`));
}
