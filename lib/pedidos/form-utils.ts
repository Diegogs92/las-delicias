import {
  FECHAS_RETIRO_ESPECIALES_SET,
  FECHA_RETIRO_LIBRE_DESDE,
  NAVIDAD_DATES,
  FIN_ANIO_DATES,
  NUEVO_ANIO_DESDE,
  type CodigoScope,
  type SandwichInput,
} from './form-constants';

// Utilidades de errores de Supabase
type SupabaseErrorLike = {
  message?: string;
  details?: string;
  hint?: string;
};

export const buildErrorFingerprint = (error: unknown): string => {
  if (!error) return '';
  if (typeof error === 'string') {
    return error.toLowerCase();
  }
  if (typeof error === 'object') {
    const { message, details, hint } = error as SupabaseErrorLike;
    return [message, details, hint].filter(Boolean).join(' ').toLowerCase();
  }
  return '';
};

export const isCodigoDuplicateError = (error: unknown): boolean => {
  const fingerprint = buildErrorFingerprint(error);
  return fingerprint.includes('idx_pedidos_codigo') || fingerprint.includes('duplicate key value');
};

// Utilidades de fechas
export const toDateFromInputValue = (value?: string | null): Date | null => {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const formatDateToISO = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const sumarDias = (fecha: string, dias: number): string => {
  const date = toDateFromInputValue(fecha);
  if (!date) return fecha;
  date.setDate(date.getDate() + dias);
  return formatDateToISO(date);
};

// Validación de fechas de retiro
export const esFechaRetiroPermitida = (fecha?: string | null): boolean => {
  if (!fecha) return false;
  if (fecha >= FECHA_RETIRO_LIBRE_DESDE) return true;
  return FECHAS_RETIRO_ESPECIALES_SET.has(fecha);
};

export const obtenerProximaFechaPermitida = (fechaReferencia?: string | null): string => {
  const hoy = formatDateToISO(new Date());
  const fechaBase = fechaReferencia && fechaReferencia >= hoy ? fechaReferencia : hoy;

  for (const fecha of Array.from(FECHAS_RETIRO_ESPECIALES_SET).sort()) {
    if (fecha >= fechaBase) return fecha;
  }

  return FECHA_RETIRO_LIBRE_DESDE;
};

// Scope de códigos según fecha
export const obtenerScopeCodigo = (fecha?: string | null): CodigoScope => {
  if (!fecha) return 'sin-scope';

  if (NAVIDAD_DATES.includes(fecha as typeof NAVIDAD_DATES[number])) {
    return 'navidad';
  }

  if (FIN_ANIO_DATES.includes(fecha as typeof FIN_ANIO_DATES[number])) {
    return 'fin-anio';
  }

  if (fecha >= NUEVO_ANIO_DESDE) {
    return 'nuevo-anio-adelante';
  }

  return 'sin-scope';
};

// Parseo de códigos
export const parseCodigoNumber = (codigo?: string | null): number | null => {
  if (!codigo || typeof codigo !== 'string') return null;
  const match = codigo.match(/(\d+)$/);
  return match ? parseInt(match[1], 10) : null;
};

// Normalización de teléfono
export const normalizarTelefono = (value: string): string => value.replace(/\D/g, '');

// Creación de sandwich vacío
export const crearSandwichVacio = (): SandwichInput => ({
  id: crypto.randomUUID(),
  variedad: '',
  tipo_pan: '',
  cantidad: 8,
  precio_unitario: 0,
  esCombo: false,
});
