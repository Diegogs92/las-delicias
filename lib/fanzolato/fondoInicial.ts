/**
 * Fondo inicial de un turno de Fanzolato.
 *
 * El efectivo que queda en el cajón tras enviar el sobre a Casa Central (el
 * "remanente") es el fondo con el que abre el turno siguiente. Ese fondo NO es
 * recaudación: hay que descontarlo antes de comparar el conteo contra lo
 * esperado, o aparece como sobrante falso.
 *
 * La cadena se sigue por turno cerrado, no por día calendario. Los días de
 * media jornada (domingos, feriados, cierres tempranos) no tienen turno Tarde,
 * y buscar sólo la Tarde del día anterior dejaba el turno siguiente en cero.
 */

export type TurnoFanzolato = 'Mañana' | 'Tarde';

export interface ArqueoCierre {
  fecha: string; // YYYY-MM-DD
  turno: TurnoFanzolato;
  totalCaja: number;
  enviadoCC: number | null;
}

const ORDEN_TURNO: Record<TurnoFanzolato, number> = { Mañana: 0, Tarde: 1 };

/** Clave cronológica comparable de un turno: la fecha más su posición en el día. */
const clave = (fecha: string, turno: TurnoFanzolato) => `${fecha}#${ORDEN_TURNO[turno]}`;

/** Lo que queda en el cajón después de apartar el sobre de Casa Central. */
export const remanenteDe = (cierre: ArqueoCierre): number =>
  Math.max(0, cierre.totalCaja - Number(cierre.enviadoCC ?? 0));

/**
 * Fondo con el que abre el turno indicado: el remanente del último turno
 * cerrado antes que él, sin importar cuántos días atrás haya quedado.
 * Devuelve 0 si no hay ningún cierre previo.
 */
export function resolverFondoInicial(
  cierres: ArqueoCierre[],
  fecha: string,
  turno: TurnoFanzolato,
): number {
  const objetivo = clave(fecha, turno);

  let anterior: ArqueoCierre | null = null;
  let claveAnterior = '';

  for (const c of cierres) {
    const k = clave(c.fecha, c.turno);
    if (k >= objetivo) continue;
    if (!anterior || k > claveAnterior) {
      anterior = c;
      claveAnterior = k;
    }
  }

  return anterior ? remanenteDe(anterior) : 0;
}
