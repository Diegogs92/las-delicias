/**
 * Fechas y horas del sistema — SIEMPRE en horario de Argentina.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA REGLA
 *
 * Un INSTANTE (cuándo pasó algo) se guarda en UTC con `toISOString()`. Eso
 * está bien y no se toca: `createdAt`, `confirmadoAt`, timestamps en general.
 *
 * Una FECHA DE CALENDARIO (¿qué día es?) NUNCA se deriva de UTC. Argentina es
 * UTC-3, así que `new Date().toISOString().slice(0, 10)` devuelve el día
 * siguiente desde las 21:00 hora local. Toda pantalla que filtre "lo de hoy"
 * empieza a mostrar lo de mañana cada noche, y todo dato con fecha que se
 * escriba después de las 21 queda fechado mal.
 *
 * Eso vale doble en el servidor: Vercel corre en UTC, siempre. En el navegador
 * depende de la máquina del operador, lo cual es todavía peor porque falla
 * distinto en cada puesto. Fijar la zona explícitamente resuelve los dos casos.
 * ─────────────────────────────────────────────────────────────────────────
 */

// Zona horaria fija — las sucursales estan en Argentina. Sin DST desde 2009.
export const TZ = 'America/Argentina/Buenos_Aires';

/**
 * Fecha de HOY en Argentina, formato YYYY-MM-DD.
 *
 * `en-CA` no es capricho: es el locale cuyo formato corto ya es YYYY-MM-DD,
 * así que sale ordenable y comparable sin reordenar partes a mano.
 */
export function hoyIsoLocal(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Hora actual en Argentina, formato HH:mm. */
export function horaAhoraLocal(): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

/**
 * Offset de la zona argentina (en minutos respecto de UTC) para un instante.
 * Hoy es siempre -180, pero se lee de Intl en vez de hardcodearlo para que un
 * eventual regreso del horario de verano no rompa las horas cargadas a mano.
 */
function offsetZonaMinutos(instante: Date): number {
  const nombre = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' })
    .formatToParts(instante)
    .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-03:00';
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(nombre);
  if (!m) return -180;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

/**
 * Camino inverso a `hoyIsoLocal()`: toma una fecha YYYY-MM-DD y una hora HH:mm
 * tal como las tipeó el operador (hora argentina) y devuelve el INSTANTE en
 * UTC para guardar en una columna TIMESTAMPTZ.
 *
 * Sin esto, `new Date('2026-08-14T08:00')` se interpreta con la zona de la
 * máquina — que en Vercel es UTC — y la entrada de las 8 queda guardada como
 * las 5 de la mañana.
 */
export function instanteDesdeLocal(isoDate: string, hora: string): string {
  const [y, mo, d] = isoDate.split('-').map(Number);
  const [h, mi] = hora.split(':').map(Number);
  const comoSiFueraUtc = Date.UTC(y, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0);
  return new Date(comoSiFueraUtc - offsetZonaMinutos(new Date(comoSiFueraUtc)) * 60_000).toISOString();
}

/** Suma (o resta, con negativos) días a una fecha YYYY-MM-DD. */
export function sumarDias(isoDate: string, dias: number): string {
  // Se construye a mediodía UTC a propósito: a medianoche, cualquier desfase
  // de zona horaria empuja el resultado al día de al lado.
  const base = new Date(`${isoDate}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
}

/**
 * Días de `desde` a `hasta` (ambos YYYY-MM-DD). Negativo si `hasta` ya pasó.
 * Se anclan a mediodía UTC por la misma razón que `sumarDias`.
 */
export function diferenciaDias(desde: string, hasta: string): number {
  const a = new Date(`${desde}T12:00:00Z`).getTime();
  const b = new Date(`${hasta}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Formatea un INSTANTE (ISO con hora/zona) para mostrar, en hora argentina.
 * Usar esto y no `toLocaleString()` pelado, que toma la zona de la máquina.
 */
export function formatearInstanteAR(
  value: string | number | Date,
  opciones: Intl.DateTimeFormatOptions = { dateStyle: 'short', timeStyle: 'short' }
): string {
  return new Intl.DateTimeFormat('es-AR', { timeZone: TZ, ...opciones }).format(new Date(value));
}

/**
 * Formatea una FECHA DE CALENDARIO (YYYY-MM-DD, sin hora) como dd/mm/aaaa.
 * Se ancla a mediodía UTC para que no se corra un día al formatear.
 */
export function formatearFechaAR(
  isoDate: string,
  opciones: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }
): string {
  return new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', ...opciones }).format(
    new Date(`${isoDate}T12:00:00Z`)
  );
}

/** Etiqueta corta para navegación: "jue 8 ago". */
export function etiquetaDiaCorta(isoDate: string): string {
  return formatearFechaAR(isoDate, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Etiqueta larga: "jueves 8 de agosto de 2026". */
export function etiquetaDiaLarga(isoDate: string): string {
  return formatearFechaAR(isoDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
