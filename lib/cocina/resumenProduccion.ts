/**
 * Resumen de lo que la cocina tiene que producir: suma los sándwiches de los
 * pedidos en preparación por tipo de pan y por variedad.
 */

type SandwichResumible = {
  cantidad?: number | null;
  variedad?: string | null;
  tipo_pan?: string | null;
};

export type VariedadResumen = { variedad: string; cantidad: number };
export type PanResumen = { tipoPan: string; total: number; variedades: VariedadResumen[] };
export type ResumenProduccion = { total: number; panes: PanResumen[] };

const SIN_PAN = 'Sin pan indicado';
const SIN_VARIEDAD = 'Sin variedad';

const limpiar = (texto: string | null | undefined, porDefecto: string): string =>
  String(texto ?? '').replace(/\s+/g, ' ').trim() || porDefecto;

/** De mayor a menor cantidad; a igual cantidad, alfabético. */
const porCantidad = (a: { n: number; nombre: string }, b: { n: number; nombre: string }) =>
  b.n - a.n || a.nombre.localeCompare(b.nombre, 'es');

export function resumirProduccion(
  pedidos: { sandwiches?: SandwichResumible[] | null }[]
): ResumenProduccion {
  const porPan = new Map<string, Map<string, number>>();
  let total = 0;

  for (const pedido of pedidos) {
    for (const s of pedido.sandwiches ?? []) {
      const cantidad = Number(s.cantidad ?? 0);
      if (!(cantidad > 0)) continue;
      const pan = limpiar(s.tipo_pan, SIN_PAN);
      const variedad = limpiar(s.variedad, SIN_VARIEDAD);
      const variedades = porPan.get(pan) ?? new Map<string, number>();
      variedades.set(variedad, (variedades.get(variedad) ?? 0) + cantidad);
      porPan.set(pan, variedades);
      total += cantidad;
    }
  }

  const panes: PanResumen[] = Array.from(porPan, ([tipoPan, variedadesMap]) => {
    const variedades = Array.from(variedadesMap, ([variedad, cantidad]) => ({ variedad, cantidad })).sort((a, b) =>
      porCantidad({ n: a.cantidad, nombre: a.variedad }, { n: b.cantidad, nombre: b.variedad })
    );
    return { tipoPan, total: variedades.reduce((s, v) => s + v.cantidad, 0), variedades };
  }).sort((a, b) => porCantidad({ n: a.total, nombre: a.tipoPan }, { n: b.total, nombre: b.tipoPan }));

  return { total, panes };
}
