/**
 * Secciones de fiestas de la tienda virtual (ver la migración
 * 20261231010000_tienda_virtual_fiestas_catalogo.sql). Llevan colores navideños
 * siempre y, durante diciembre, se muestran antes que el resto.
 */

/** En el orden en que se muestran. */
export const SECCIONES_FIESTAS = ['COMBOS FIESTAS', 'NAVIDAD'] as const;

const clave = (seccion: string) => seccion.trim().toLocaleUpperCase('es-AR');

const indiceFiestas = (seccion: string) =>
  (SECCIONES_FIESTAS as readonly string[]).indexOf(clave(seccion));

export function esSeccionFiestas(seccion: string): boolean {
  return indiceFiestas(seccion) !== -1;
}

/** Diciembre, en hora de Argentina. */
export function esTemporadaFiestas(ahora: Date = new Date()): boolean {
  const mes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    month: 'numeric',
  }).format(ahora);
  return mes === '12';
}

/** En diciembre pone primero las secciones de fiestas; el resto mantiene su orden. */
export function ordenarSecciones(secciones: readonly string[], ahora: Date = new Date()): string[] {
  if (!esTemporadaFiestas(ahora)) return [...secciones];
  const fiestas = secciones
    .filter(esSeccionFiestas)
    .sort((a, b) => indiceFiestas(a) - indiceFiestas(b));
  const resto = secciones.filter((s) => !esSeccionFiestas(s));
  return [...fiestas, ...resto];
}
