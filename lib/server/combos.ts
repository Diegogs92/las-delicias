import {
  MAX_COMBOS_POR_PEDIDO,
  MENSAJE_LIMITE_COMBOS,
  contarCombos,
  esProductoCombo,
} from '@/lib/tiendaVirtual/combos';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

/**
 * Control de combos al crear un pedido de la tienda. Qué es cada ítem se decide
 * con la base, no con lo que manda el cliente. Solo servidor.
 */

type ItemPedido = { id: string; cantidad: number; nombre?: string | null; categoria?: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type VerificacionCombos = { ok: true; error?: undefined; status?: undefined } | { ok: false; status: 409 | 503; error: string };

async function buscarPorId(supabase: any, tabla: string, columnas: string, ids: string[]): Promise<any[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from(tabla).select(columnas).in('id', ids);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function verificarLimiteCombos(items: ItemPedido[], supabase?: any): Promise<VerificacionCombos> {
  let esCombo: Map<string, boolean>;
  try {
    const cliente = supabase ?? getSupabaseAdmin();
    const ids = [...new Set(items.map((item) => item.id).filter((id) => UUID.test(id)))];
    const [promos, productos] = await Promise.all([
      buscarPorId(cliente, 'tienda_virtual_promos', 'id', ids),
      // `*` porque `etiqueta` es una columna opcional.
      buscarPorId(cliente, 'tienda_virtual_productos', '*', ids),
    ]);
    esCombo = new Map<string, boolean>([
      ...productos.map((p): [string, boolean] => [String(p.id), esProductoCombo(p)]),
      ...promos.map((p): [string, boolean] => [String(p.id), true]),
    ]);
  } catch (error) {
    console.error('No se pudo verificar el límite de combos', error);
    return { ok: false, status: 503, error: 'No pudimos verificar los combos del pedido. Probá de nuevo en un momento.' };
  }

  // Un id que ya no está en la base se juzga por lo que dice el propio ítem.
  const total = items.reduce(
    (suma, item) => suma + contarCombos([item], (id) => esCombo.get(id) ?? esProductoCombo(item)),
    0
  );
  return total > MAX_COMBOS_POR_PEDIDO ? { ok: false, status: 409, error: MENSAJE_LIMITE_COMBOS } : { ok: true };
}
