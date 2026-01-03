/**
 * Funciones de utilidad para manejo de fechas en Reventa
 */

/**
 * Formatea una fecha a formato YYYY-MM-DD
 */
export function formatDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Formatea una fecha string a formato DD-MM-YYYY para mostrar
 */
export function formatDateDisplay(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const [year, month, day] = dateStr.split('-');
  if (!year || !month || !day) return dateStr;
  return `${day.padStart(2, '0')}-${month.padStart(2, '0')}-${year}`;
}

/**
 * Parsea un string de fecha YYYY-MM-DD a objeto Date
 */
export function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

/**
 * Formatea una fecha con día de la semana abreviado (ej: "lun. 22/12")
 */
export function formatAlertDateDisplay(dateString?: string | null): string {
  if (!dateString) return '-';
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;

  const fmt = new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });

  const parts = fmt.formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const weekdayClean = weekday.endsWith('.') ? weekday : `${weekday}.`;

  return `${weekdayClean} ${day}/${month}`;
}

/**
 * Obtiene todas las fechas del mes siguiente
 */
export function getNextMonthDates(): string[] {
  const today = new Date();
  const firstNext = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const firstNextYear = firstNext.getFullYear();
  const firstNextMonth = firstNext.getMonth();
  const lastDate = new Date(firstNextYear, firstNextMonth + 1, 0).getDate();

  const dates: string[] = [];
  for (let d = 1; d <= lastDate; d++) {
    const date = new Date(firstNextYear, firstNextMonth, d);
    dates.push(formatDate(date));
  }
  return dates;
}

/**
 * Obtiene todas las fechas del mes actual
 */
export function getCurrentMonthDates(): string[] {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const lastDate = new Date(year, month + 1, 0).getDate();

  const dates: string[] = [];
  for (let d = 1; d <= lastDate; d++) {
    const date = new Date(year, month, d);
    dates.push(formatDate(date));
  }
  return dates;
}

/**
 * Obtiene el rango del mes siguiente (desde, hasta, startDate)
 */
export function getNextMonthRange(): {
  desde: string;
  hasta: string;
  startDate: Date;
} | null {
  const dates = getNextMonthDates();
  if (!dates.length) return null;

  return {
    desde: dates[0]!,
    hasta: dates[dates.length - 1]!,
    startDate: parseDate(dates[0]!),
  };
}

/**
 * Obtiene el rango del mes actual (desde, hasta, startDate)
 */
export function getCurrentMonthRange(): {
  desde: string;
  hasta: string;
  startDate: Date;
} | null {
  const dates = getCurrentMonthDates();
  if (!dates.length) return null;

  return {
    desde: dates[0]!,
    hasta: dates[dates.length - 1]!,
    startDate: parseDate(dates[0]!),
  };
}

/**
 * Obtiene el nombre del mes siguiente en español capitalizado
 */
export function getNextMonthLabel(): string {
  const range = getNextMonthRange();
  if (!range) return 'mes siguiente';

  const mes = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(range.startDate);
  const mesCapitalizado = mes.charAt(0).toUpperCase() + mes.slice(1);
  return `${mesCapitalizado} ${range.startDate.getFullYear()}`;
}

/**
 * Obtiene el nombre del mes actual en español capitalizado
 */
export function getCurrentMonthLabel(): string {
  const range = getCurrentMonthRange();
  if (!range) return 'mes actual';

  const mes = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(range.startDate);
  const mesCapitalizado = mes.charAt(0).toUpperCase() + mes.slice(1);
  return `${mesCapitalizado} ${range.startDate.getFullYear()}`;
}

/**
 * Obtiene la fecha del día siguiente a una fecha dada
 */
export function getNextDay(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return formatDate(date);
}

/**
 * Verifica si una fecha está en el pasado
 */
export function isPastDate(dateStr: string): boolean {
  const date = parseDate(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date < today;
}

/**
 * Verifica si una fecha es hoy
 */
export function isToday(dateStr: string): boolean {
  const date = parseDate(dateStr);
  const today = new Date();
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  );
}

/**
 * Verifica si una fecha está en el mes próximo
 */
export function isNextMonth(dateStr: string): boolean {
  const date = parseDate(dateStr);
  const today = new Date();
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return (
    date.getFullYear() === nextMonth.getFullYear() &&
    date.getMonth() === nextMonth.getMonth()
  );
}
