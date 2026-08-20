/**
 * Fuente ÚNICA del criterio de presentismo.
 *
 * Antes esta regla estaba escrita cinco veces (ficha del empleado, su reporte
 * PDF, el KPI del dashboard, la tabla del dashboard y lib/empleados/resumen.ts)
 * y cada vez que cambiaba había que acordarse de tocar las cinco. Cualquier
 * consumidor nuevo debe usar esto y NO reescribir la condición.
 *
 * Regla vigente: se pierde el presentismo del período con
 *   - 1+ falta SIN certificado (las que tienen certificado y las de ART no cuentan),
 *   - 3+ llegadas tarde,
 *   - cualquier día de vacaciones,
 *   - cualquier día de licencia SIN certificado (con certificado no lo afecta).
 */

export const PRESENTISMO_MAX_LLEGADAS_TARDE = 3;

export interface PresentismoInput {
  /** Faltas sin certificado en el período. */
  faltasSinCert?: number;
  /** Llegadas tarde en el período (fichaje QR). */
  llegadasTarde?: number;
  /** Días (o registros) de vacaciones que caen en el período. */
  vacaciones?: number;
  /** Días (o registros) de licencia SIN certificado en el período. */
  licenciasSinCert?: number;
}

export interface PresentismoResult {
  mantiene: boolean;
  /** Motivos legibles por los que se perdió; vacío si se mantiene. */
  motivos: string[];
}

export function evaluarPresentismo(input: PresentismoInput): PresentismoResult {
  const faltasSinCert = input.faltasSinCert ?? 0;
  const llegadasTarde = input.llegadasTarde ?? 0;
  const vacaciones = input.vacaciones ?? 0;
  const licenciasSinCert = input.licenciasSinCert ?? 0;

  const motivos: string[] = [];
  if (faltasSinCert >= 1) motivos.push('Faltas sin certificado');
  if (llegadasTarde >= PRESENTISMO_MAX_LLEGADAS_TARDE) motivos.push('3 o más llegadas tarde');
  if (vacaciones >= 1) motivos.push('Vacaciones en el período');
  if (licenciasSinCert >= 1) motivos.push('Licencia sin certificado');

  return { mantiene: motivos.length === 0, motivos };
}

/** Atajo booleano para los consumidores que sólo necesitan el SI/NO. */
export function tienePresentismo(input: PresentismoInput): boolean {
  return evaluarPresentismo(input).mantiene;
}
