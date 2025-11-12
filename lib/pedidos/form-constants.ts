import type { MedioPago, TipoPan } from '@/types/database';
import type { VariedadNombre } from '@/lib/variedades';

// Tipos de pan disponibles
export const TIPOS_PAN: TipoPan[] = ['Miga blanco', 'Miga negro'];

// Medios de pago disponibles
export const MEDIOS_PAGO: MedioPago[] = [
  'Tarjeta de débito',
  'Tarjeta de crédito',
  'Transferencia',
  'QR',
  'Efectivo',
];

// Configuración de cantidades
export const MIN_CANTIDAD = 8;
export const MAX_CANTIDAD = 96;
export const STEP_CANTIDAD = 8;
export const OPCIONES_CANTIDAD = Array.from(
  { length: Math.floor((MAX_CANTIDAD - MIN_CANTIDAD) / STEP_CANTIDAD) + 1 },
  (_, index) => MIN_CANTIDAD + index * STEP_CANTIDAD
);

// Fechas especiales de retiro para 2025
export const FECHAS_RETIRO_ESPECIALES_2025 = [
  '2025-12-23',
  '2025-12-24',
  '2025-12-30',
  '2025-12-31',
] as const;

export const FECHA_RETIRO_LIBRE_DESDE = '2026-01-01';
export const FECHA_RETIRO_MINIMA_ABSOLUTA = FECHAS_RETIRO_ESPECIALES_2025[0];
export const FECHAS_RETIRO_ESPECIALES_SET = new Set<string>(FECHAS_RETIRO_ESPECIALES_2025);
export const MENSAJE_FECHA_NO_DISPONIBLE = 'La fecha seleccionada no está disponible para retiros.';

// Fechas de Navidad y Fin de Año
export const NAVIDAD_DATES = ['2025-12-23', '2025-12-24'] as const;
export const FIN_ANIO_DATES = ['2025-12-30', '2025-12-31'] as const;
export const NUEVO_ANIO_DESDE = '2026-01-01';

// Configuración de códigos
export const CODIGO_PAD_LENGTH = 6;
export const CODIGO_MAX_RETRIES = 5;

// Tipos de combo
export type ComboTipo = 'Surtidos' | 'Surtidos sin verduras';

export const COMBO_OPTIONS: { value: ComboTipo; label: string }[] = [
  { value: 'Surtidos', label: 'Surtidos' },
  { value: 'Surtidos sin verduras', label: 'Surtidos sin verduras' },
];

// Tipos de scope para códigos
export type CodigoScope =
  | 'navidad'
  | 'fin-anio'
  | 'nuevo-anio-adelante'
  | 'sin-scope';

// Interface para sandwiches en el formulario
export interface SandwichInput {
  id: string;
  variedad: VariedadNombre | '';
  tipo_pan: TipoPan | '';
  cantidad: number;
  precio_unitario: number;
  esCombo?: boolean;
}

// Interface para información de éxito
export interface PedidoSuccessInfo {
  esNuevo: boolean;
  pedidoId?: string;
  nombreCliente?: string;
  totalSandwiches?: number;
  codigo?: string | null;
}
