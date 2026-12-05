/**
 * Límite de combos de la tienda virtual: reglas puras, compartidas por la
 * pantalla y la API.
 *
 * Son combos:
 *  - todas las promos del día (`tienda_virtual_promos`), y
 *  - los productos del catálogo que se llaman "Combo ..." o que tienen la
 *    categoría o la etiqueta de promo del día.
 *
 * El tope es sobre el TOTAL de unidades entre todos los combos del pedido.
 */

export const MAX_COMBOS_POR_PEDIDO = 2;
export const MENSAJE_LIMITE_COMBOS = `Podés llevar hasta ${MAX_COMBOS_POR_PEDIDO} combos por pedido.`;

type ProductoClasificable = {
  nombre?: string | null;
  categoria?: string | null;
  etiqueta?: string | null;
};

const normalizar = (texto: string | null | undefined) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();

const PROMO_DEL_DIA = /promos?\s+del\s+dia/;

export function esProductoCombo({ nombre, categoria, etiqueta }: ProductoClasificable): boolean {
  if (/^combos?\b/.test(normalizar(nombre))) return true;
  return PROMO_DEL_DIA.test(normalizar(categoria)) || PROMO_DEL_DIA.test(normalizar(etiqueta));
}

const positivas = (cantidad: unknown) => Math.max(0, Number(cantidad) || 0);

/** Unidades de combo en los ítems de un pedido. */
export function contarCombos(
  items: Array<{ id: string; cantidad: number }>,
  esCombo: (id: string) => boolean
): number {
  return items.reduce((total, item) => (esCombo(item.id) ? total + positivas(item.cantidad) : total), 0);
}

/**
 * Unidades de combo en el carrito. Las claves de `carrito` son
 * `productoId[__sabor[__pan]]`; todo lo que está en `carritoPromos` es combo.
 */
export function contarCombosEnCarrito(
  carrito: Record<string, number>,
  carritoPromos: Record<string, number>,
  productosCombo: Set<string>
): number {
  const delCatalogo = Object.entries(carrito).reduce(
    (total, [clave, cantidad]) => (productosCombo.has(clave.split('__')[0]) ? total + positivas(cantidad) : total),
    0
  );
  return Object.values(carritoPromos).reduce((total, cantidad) => total + positivas(cantidad), delCatalogo);
}

export const entranCombos = (enPedido: number, aAgregar = 1): boolean => enPedido + aAgregar <= MAX_COMBOS_POR_PEDIDO;
