import { CODIGO_PAD_LENGTH, type CodigoScope } from './form-constants';
import { obtenerScopeCodigo } from './form-utils';

const PREFIJOS: Record<CodigoScope, string> = {
  navidad: 'NAV-',
  'fin-anio': 'FIN-',
  'nuevo-anio-adelante': 'AÑO-',
  'sin-scope': '',
};

/**
 * Prefijo del código de un pedido según su fecha de retiro. Es la misma tabla
 * que usa `hooks/useCodigoUnico.ts` en el formulario de empleados; está acá
 * para poder generar códigos desde el servidor sin depender de un hook.
 */
export const prefijoDeCodigo = (fechaRetiro?: string | null): string =>
  PREFIJOS[obtenerScopeCodigo(fechaRetiro)];

/** Código siguiente al último número usado dentro del mismo prefijo. */
export const armarCodigoPedido = (fechaRetiro: string, ultimoNumero: number): string =>
  `${prefijoDeCodigo(fechaRetiro)}${String(ultimoNumero + 1).padStart(CODIGO_PAD_LENGTH, '0')}`;
