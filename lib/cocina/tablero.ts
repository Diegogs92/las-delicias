import type { Pedido } from '@/types/database';

/** Las dos columnas que muestra la pantalla de cocina. */
export interface TableroCocina {
  enPreparacion: Pedido[];
  listos: Pedido[];
}

export interface LineaCocina {
  variedad: string;
  cantidad: number;
}

export interface GrupoPan {
  tipoPan: string | null;
  items: LineaCocina[];
}

export const contarSandwiches = (pedido: Pedido) =>
  (pedido.sandwiches ?? []).reduce((sum, item) => sum + Number(item.cantidad ?? 0), 0);

/**
 * Lineas del pedido agrupadas por tipo de pan, para leerlas de un vistazo en
 * la tablet. Suma las variedades repetidas dentro del mismo pan, respeta el
 * orden de carga y deja las lineas sin pan al final.
 */
export function lineasDeCocina(pedido: Pedido): GrupoPan[] {
  const grupos = new Map<string | null, Map<string, number>>();

  for (const sandwich of pedido.sandwiches ?? []) {
    const cantidad = Number(sandwich.cantidad ?? 0);
    if (!(cantidad > 0)) continue;
    const tipoPan = sandwich.tipo_pan?.trim() || null;
    const variedad = String(sandwich.variedad ?? '').trim() || 'Sin variedad';
    const items = grupos.get(tipoPan) ?? new Map<string, number>();
    items.set(variedad, (items.get(variedad) ?? 0) + cantidad);
    grupos.set(tipoPan, items);
  }

  const resultado: GrupoPan[] = [];
  for (const [tipoPan, items] of grupos) {
    resultado.push({
      tipoPan,
      items: Array.from(items, ([variedad, cantidad]) => ({ variedad, cantidad })),
    });
  }
  return resultado.sort((a, b) => Number(a.tipoPan === null) - Number(b.tipoPan === null));
}

/**
 * Paso optimista: el pedido sale de preparacion y entra al final de listos.
 * Si no esta en preparacion devuelve el mismo tablero, sin copiar.
 */
export function moverPedidoAListo(tablero: TableroCocina, id: string): TableroCocina {
  const pedido = tablero.enPreparacion.find((p) => p.id === id);
  if (!pedido) return tablero;
  return {
    enPreparacion: tablero.enPreparacion.filter((p) => p.id !== id),
    listos: [...tablero.listos, { ...pedido, estado_pedido: 'Listo para entregar' }],
  };
}

/** Identidad de que pedido esta en que columna; ignora el contenido. */
export function firmaTablero(tablero: TableroCocina): string {
  const ids = (lista: Pedido[]) => lista.map((p) => p.id).join(',');
  return `prep:${ids(tablero.enPreparacion)}|listo:${ids(tablero.listos)}`;
}
