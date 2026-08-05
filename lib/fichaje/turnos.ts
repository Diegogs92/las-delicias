import type { FichajeEstado, FichajeTurno } from '@/types/database';

// La zona horaria vive en lib/fechas.ts, que es mas fundamental que los
// turnos. Se reexporta para no romper los imports que ya la traian de aca.
import { TZ } from '@/lib/fechas';
export { TZ };

// Horarios oficiales de cada turno.
const TURNO_HORAS = {
  manana: { inicio: 6, fin: 13 },
  tarde: { inicio: 13, fin: 20 },
} as const;

// 0–10 min → presente; 11–60 min → tarde; >60 min → ausente.
export const TOLERANCIA_PRESENTE_MIN = 10;
export const TOLERANCIA_TARDE_MIN = 60;
/** @deprecated usar TOLERANCIA_PRESENTE_MIN */
export const TOLERANCIA_MIN = TOLERANCIA_PRESENTE_MIN;

export function partesFechaLocal(fecha: Date): {
  fechaIso: string;
  hora: number;
  minuto: number;
  totalMinutos: number;
} {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(fecha);

  const parte = (tipo: string) =>
    Number(fmt.find((p) => p.type === tipo)?.value ?? '0');

  const year = parte('year');
  const month = fmt.find((p) => p.type === 'month')?.value ?? '01';
  const day = fmt.find((p) => p.type === 'day')?.value ?? '01';
  let hora = parte('hour');
  if (hora === 24) hora = 0;
  const minuto = parte('minute');

  return {
    fechaIso: `${year}-${month}-${day}`,
    hora,
    minuto,
    totalMinutos: hora * 60 + minuto,
  };
}

// Determina el turno a asignar en funcion de la hora local actual.
// Regla: antes de 13:00 -> manana; 13:00 o despues -> tarde.
export function resolverTurnoPorHora(totalMinutos: number): FichajeTurno {
  return totalMinutos < TURNO_HORAS.tarde.inicio * 60 ? 'manana' : 'tarde';
}

// Calcula el estado de puntualidad segun la hora de entrada y el turno asignado.
export function estadoPorEntrada(
  turno: FichajeTurno,
  totalMinutos: number,
): FichajeEstado {
  const inicio = TURNO_HORAS[turno].inicio * 60;
  const delta = totalMinutos - inicio;

  if (delta <= 0) return 'puntual';
  if (delta <= TOLERANCIA_PRESENTE_MIN) return 'puntual';
  if (delta <= TOLERANCIA_TARDE_MIN) return 'tarde';
  return 'ausente';
}

// Variante que usa el horario configurado específico del empleado (en minutos desde medianoche).
export function estadoPorHorarioConfigurado(
  horaEntradaConfiguradaMin: number,
  totalMinutos: number,
): FichajeEstado {
  const delta = totalMinutos - horaEntradaConfiguradaMin;
  if (delta <= 0) return 'puntual';
  if (delta <= TOLERANCIA_PRESENTE_MIN) return 'puntual';
  if (delta <= TOLERANCIA_TARDE_MIN) return 'tarde';
  return 'ausente';
}

// Convierte "HH:MM" a minutos desde medianoche.
export function horaAMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

// ─── Bloques de trabajo del día (doble turno) ────────────────────────────────
// Un día puede tener uno o dos bloques. Con dos bloques el empleado hace doble
// turno (p. ej. 08:00–12:00 y 16:00–20:00) y ficha entrada/salida dos veces.

export type BloqueHorario = {
  turno: FichajeTurno;
  entrada: string; // 'HH:MM'
  salida: string;  // 'HH:MM'
};

export type HorarioConfigurado = {
  entrada?: string | null;
  salida?: string | null;
  entrada2?: string | null;
  salida2?: string | null;
};

const hhmm = (t: string) => t.slice(0, 5);

// Convierte el horario configurado de un día en la lista de bloques a fichar.
//
// Regla de asignación de turno (la columna empleados_fichajes.turno solo admite
// 'manana' | 'tarde'):
//   · Un bloque  → se deduce de la hora de entrada (<13:00 = mañana).
//   · Dos bloques → el más temprano es 'manana' y el otro 'tarde', sin importar
//     la hora del reloj. Así un doble turno 14:00–17:00 / 18:00–22:00 sigue
//     produciendo dos fichajes distinguibles en vez de chocar entre sí.
export function bloquesDelDia(config: HorarioConfigurado | null | undefined): BloqueHorario[] {
  if (!config?.entrada || !config?.salida) return [];

  const primero = { entrada: hhmm(config.entrada), salida: hhmm(config.salida) };

  if (!config.entrada2 || !config.salida2) {
    return [
      {
        turno: horaAMinutos(primero.entrada) < 13 * 60 ? 'manana' : 'tarde',
        ...primero,
      },
    ];
  }

  const segundo = { entrada: hhmm(config.entrada2), salida: hhmm(config.salida2) };
  const [temprano, tardio] =
    horaAMinutos(primero.entrada) <= horaAMinutos(segundo.entrada)
      ? [primero, segundo]
      : [segundo, primero];

  return [
    { turno: 'manana', ...temprano },
    { turno: 'tarde', ...tardio },
  ];
}

// Elige a qué bloque corresponde la entrada que se está fichando ahora: el
// bloque pendiente (aún no fichado hoy) cuya hora de entrada esté más cerca del
// momento actual. Devuelve null si ya se ficharon todos los bloques del día.
//
// Buscar el más cercano —y no el primero pendiente— es lo que permite que
// alguien que se salteó el bloque de la mañana fiche igual el de la tarde en su
// turno correcto, en lugar de que se le impute la llegada tarde de la mañana.
export function resolverBloqueEntrada(
  bloques: BloqueHorario[],
  turnosYaFichados: FichajeTurno[],
  totalMinutos: number,
): BloqueHorario | null {
  const pendientes = bloques.filter((b) => !turnosYaFichados.includes(b.turno));
  if (pendientes.length === 0) return null;

  return pendientes.reduce((mejor, b) =>
    Math.abs(totalMinutos - horaAMinutos(b.entrada)) <
    Math.abs(totalMinutos - horaAMinutos(mejor.entrada))
      ? b
      : mejor,
  );
}

// Minutos de jornada esperada del día, sumando todos los bloques. Es la base
// para calcular horas extra: con doble turno, la jornada NO es salida − entrada.
export function minutosJornada(bloques: BloqueHorario[]): number {
  return bloques.reduce(
    (total, b) => total + Math.max(0, horaAMinutos(b.salida) - horaAMinutos(b.entrada)),
    0,
  );
}

export function horarioTurno(turno: FichajeTurno): { inicio: string; fin: string } {
  const { inicio, fin } = TURNO_HORAS[turno];
  const fmt = (h: number) => `${String(h).padStart(2, '0')}:00`;
  return { inicio: fmt(inicio), fin: fmt(fin) };
}

export function etiquetaTurno(turno: FichajeTurno): string {
  return turno === 'manana' ? 'Mañana' : 'Tarde';
}

export function etiquetaEstado(estado: FichajeEstado): string {
  return estado === 'puntual' ? 'Presente' : estado === 'tarde' ? 'Llegada tarde' : 'Ausente';
}
