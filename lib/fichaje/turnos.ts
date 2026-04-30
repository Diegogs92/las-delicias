import type { FichajeEstado, FichajeTurno } from '@/types/database';

// Zona horaria fija — las sucursales estan en Argentina.
export const TZ = 'America/Argentina/Buenos_Aires';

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
