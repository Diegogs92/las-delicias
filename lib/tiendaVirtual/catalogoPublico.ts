/**
 * Qué productos del catálogo se muestran en la tienda pública.
 *
 * Con Sanguchitos habilitado, las BANDEJAS DE SANDWICHES se piden desde
 * Sanguchitos (múltiplos de 8, turnos y envío), así no hay dos caminos para lo
 * mismo. El resto de la sección SANGUCHERIA (picadas, pizzas, etc.) sigue en la
 * tienda con sus propias reglas: no se piden de a 8 ni con pan.
 */

export const SECCION_SANGUCHERIA = 'SANGUCHERIA';

type ProductoCatalogo = { seccion: string; nombre?: string | null; categoria?: string | null };

export const esSeccionSangucheria = (seccion: string | null | undefined): boolean =>
  String(seccion ?? '').trim().toUpperCase() === SECCION_SANGUCHERIA;

/**
 * Bandeja de sandwiches, con los mismos criterios que usa la tienda para abrir
 * sus selectores: "N sabores a elección" dentro de la Sanguchería, o un
 * producto de la categoría "Bandeja de triples".
 */
export function esBandejaDeSandwiches(item: ProductoCatalogo): boolean {
  if (/bandeja\s*de\s*triples/i.test(item.categoria ?? '')) return true;
  return esSeccionSangucheria(item.seccion) && /sabor(?:es)?\s+a\s+elecci[óo]n/i.test(item.nombre ?? '');
}

export function filtrarCatalogoPublico<T extends ProductoCatalogo>(items: T[], sanguchitosHabilitado: boolean): T[] {
  if (!sanguchitosHabilitado) return items;
  return items.filter((item) => !esBandejaDeSandwiches(item));
}
