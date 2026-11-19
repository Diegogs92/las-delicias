import { MAX_CANTIDAD, MIN_CANTIDAD, STEP_CANTIDAD } from '@/lib/pedidos/form-constants';
import { MAX_LINEAS_SANGUCHITOS, type LineaSanguchitosEntrada } from './sanguchitos';

/**
 * Carrito de Sanguchitos: una línea por variedad y pan, como en el resto de la
 * tienda. La misma variedad en dos panes son dos líneas distintas. El orden de
 * las claves es el orden en que se agregaron.
 */
export type LineaSeleccion = { variedad: string; pan: string; cantidad: number };
export type SeleccionSanguchitos = Record<string, LineaSeleccion>;

export const claveLinea = (variedad: string, pan: string): string => `${variedad}__${pan}`;

/**
 * Agrega un paso (de a 8) a la línea de esa variedad y pan, creándola si no
 * existe. No crea líneas nuevas pasado el máximo ni pasa del máximo por línea.
 * Devuelve una selección nueva.
 */
export function agregarUnidades(seleccion: SeleccionSanguchitos, variedad: string, pan: string): SeleccionSanguchitos {
  const clave = claveLinea(variedad, pan);
  const actual = seleccion[clave];

  if (!actual) {
    if (Object.keys(seleccion).length >= MAX_LINEAS_SANGUCHITOS) return seleccion;
    return { ...seleccion, [clave]: { variedad, pan, cantidad: MIN_CANTIDAD } };
  }

  const nueva = actual.cantidad + STEP_CANTIDAD;
  if (nueva > MAX_CANTIDAD) return seleccion;
  return { ...seleccion, [clave]: { ...actual, cantidad: nueva } };
}

/**
 * Suma o resta un paso a una línea que ya está en el carrito. Al bajar del
 * mínimo la línea sale del pedido.
 */
export function cambiarCantidad(seleccion: SeleccionSanguchitos, clave: string, sentido: 1 | -1): SeleccionSanguchitos {
  const actual = seleccion[clave];
  if (!actual) return seleccion;

  const nueva = actual.cantidad + sentido * STEP_CANTIDAD;
  if (nueva > MAX_CANTIDAD) return seleccion;
  if (nueva < MIN_CANTIDAD) return quitarLinea(seleccion, clave);
  return { ...seleccion, [clave]: { ...actual, cantidad: nueva } };
}

export function quitarLinea(seleccion: SeleccionSanguchitos, clave: string): SeleccionSanguchitos {
  const { [clave]: _quitada, ...resto } = seleccion;
  return resto;
}

/** Líneas en el formato que valida y guarda el servidor. */
export function lineasDesdeSeleccion(seleccion: SeleccionSanguchitos): LineaSanguchitosEntrada[] {
  return Object.values(seleccion).map(({ variedad, pan, cantidad }) => ({
    variedad,
    tipoPan: pan,
    cantidad,
  }));
}

/** Unidades de una variedad sumando todos sus panes (para el "En tu carrito"). */
export function unidadesDeVariedad(seleccion: SeleccionSanguchitos, variedad: string): number {
  return Object.values(seleccion).reduce((acc, linea) => (linea.variedad === variedad ? acc + linea.cantidad : acc), 0);
}

/** Unidades, líneas y total (informativo: el servidor recalcula el real). */
export function totalesSeleccion(seleccion: SeleccionSanguchitos, precios: Record<string, number>) {
  let unidades = 0;
  let total = 0;
  const lineas = Object.values(seleccion);
  for (const { variedad, cantidad } of lineas) {
    unidades += cantidad;
    total += cantidad * (precios[variedad] ?? 0);
  }
  return { unidades, lineas: lineas.length, total };
}
