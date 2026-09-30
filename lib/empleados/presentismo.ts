/**
 * Fuente ÚNICA del criterio de presentismo.
 *
 * Antes esta regla estaba escrita cinco veces (ficha del empleado, su reporte
 * PDF, el KPI del dashboard, la tabla del dashboard y lib/empleados/resumen.ts)
 * y cada vez que cambiaba había que acordarse de tocar las cinco. Cualquier
 * consumidor nuevo debe usar esto y NO reescribir la condición.
 *
 * Regla vigente: se pierde el presentismo del período con
 *   - 1+ falta, sin importar la justificación (con certificado, sin certificado y ART),
 *   - 3+ llegadas tarde,
 *   - cualquier día de vacaciones.
 *
 * Una licencia ES una falta: el certificado sólo decide en qué columna del
 * resumen cae, no si anula el presentismo. Los días de licencia ya vienen
 * sumados dentro de `faltas` (ver resumirAsistencias en lib/empleados/asistencias.ts).
 * `licenciasSinCert` queda sólo para los consumidores viejos que todavía cuentan
 * las licencias aparte; no agrega nada cuando `faltas` ya las incluye.
 */

export const PRESENTISMO_MAX_LLEGADAS_TARDE = 3;

export interface PresentismoInput {
  /** Faltas del período, con cualquier justificación (con cert., sin cert. y ART), licencias incluidas. */
  faltas?: number;
  /** Llegadas tarde en el período (fichaje QR). */
  llegadasTarde?: number;
  /** Días (o registros) de vacaciones que caen en el período. */
  vacaciones?: number;
  /** Legacy: días de licencia SIN certificado contados aparte de `faltas`. */
  licenciasSinCert?: number;
}

export interface PresentismoResult {
  mantiene: boolean;
  /** Motivos legibles por los que se perdió; vacío si se mantiene. */
  motivos: string[];
}

export function evaluarPresentismo(input: PresentismoInput): PresentismoResult {
  const faltas = input.faltas ?? 0;
  const llegadasTarde = input.llegadasTarde ?? 0;
  const vacaciones = input.vacaciones ?? 0;
  const licenciasSinCert = input.licenciasSinCert ?? 0;

  const motivos: string[] = [];
  if (faltas >= 1) motivos.push('Faltas en el período');
  if (llegadasTarde >= PRESENTISMO_MAX_LLEGADAS_TARDE) motivos.push('3 o más llegadas tarde');
  if (vacaciones >= 1) motivos.push('Vacaciones en el período');
  if (licenciasSinCert >= 1) motivos.push('Licencia sin certificado');

  return { mantiene: motivos.length === 0, motivos };
}

/** Atajo booleano para los consumidores que sólo necesitan el SI/NO. */
export function tienePresentismo(input: PresentismoInput): boolean {
  return evaluarPresentismo(input).mantiene;
}
