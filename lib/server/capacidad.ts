import {
  categoriasPorVariedadDesdeFilas,
  contarUnidadesProduccion,
  evaluarCupo,
  getCapacidadPorFecha,
  mensajeCupoNoVerificado,
  unidadesRestantes,
  type DisponibilidadCupo,
} from '@/lib/capacidad';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { PEDIDOS_TABLE, PEDIDO_ITEMS_TABLE } from '@/lib/tiendaVirtualOrders';

/**
 * Cupo de producción usado por fecha. Solo servidor (cliente admin).
 *
 * Cuenta:
 *  - los sándwiches de `pedidos` con ese `fecha_retiro` (sin Picadas, Bocaditos
 *    ni cancelados), y
 *  - los Sanguchitos online de ese día no rechazados que todavía no tienen
 *    pedido real (`pedido_real_id` NULL). Con pedido real ya cuentan en
 *    `pedidos`, así que no se suman dos veces.
 */

const TAMANO_PAGINA = 1000;
const ESTADOS_SIN_PRODUCCION = ['cancelado', 'anulado'];

/**
 * Trae todas las filas de una consulta. Supabase corta cada respuesta (1000 por
 * defecto, o menos si se configuró): se avanza por lo recibido hasta que venga
 * una página vacía.
 */
async function traerTodo(consulta: () => any): Promise<any[]> {
  const filas: any[] = [];
  for (;;) {
    const { data, error } = await consulta()
      .order('id', { ascending: true })
      .range(filas.length, filas.length + TAMANO_PAGINA - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return filas;
    filas.push(...data);
  }
}

async function contarUnidadesUsadas(fecha: string, supabase: any): Promise<number> {
  // Los online en espera se leen ANTES que `pedidos`: si una aprobación ocurre
  // en el medio, a lo sumo se cuenta dos veces por un instante, nunca cero.
  const enEspera = await traerTodo(() =>
    supabase
      .from(PEDIDOS_TABLE)
      .select(`id, ${PEDIDO_ITEMS_TABLE}(cantidad)`)
      .eq('tipo', 'sanguchitos')
      .eq('fecha_retiro', fecha)
      .neq('estado', 'rechazada')
      .is('pedido_real_id', null)
  );

  const [pedidos, variedades] = await Promise.all([
    traerTodo(() =>
      supabase.from('pedidos').select('id, estado_pedido, sandwiches(cantidad, variedad)').eq('fecha_retiro', fecha)
    ),
    traerTodo(() => supabase.from('variedad_precios').select('variedad, categoria').eq('activo', true)),
  ]);

  const categorias = categoriasPorVariedadDesdeFilas(variedades);

  const delLocal = pedidos
    .filter((p) => !ESTADOS_SIN_PRODUCCION.includes(String(p.estado_pedido ?? '').trim().toLowerCase()))
    .reduce((total, p) => total + contarUnidadesProduccion(p.sandwiches, categorias), 0);

  const online = enEspera
    .flatMap((orden) => orden[PEDIDO_ITEMS_TABLE] ?? [])
    .reduce((total: number, item: any) => total + Number(item.cantidad ?? 0), 0);

  return delLocal + online;
}

/** `null` = la fecha no tiene cupo (no se consulta nada). Tira si no se puede calcular. */
export async function calcularDisponibilidad(fecha: string, supabase?: any): Promise<DisponibilidadCupo | null> {
  const capacidad = getCapacidadPorFecha(fecha);
  if (capacidad == null) return null;
  const usadas = await contarUnidadesUsadas(fecha, supabase ?? getSupabaseAdmin());
  return { fecha, capacidad, usadas, restantes: unidadesRestantes(capacidad, usadas) };
}

export type VerificacionCupo = { ok: true; error?: undefined; status?: undefined } | { ok: false; status: 409 | 503; error: string };

/** ¿Se puede tomar un pedido online de `unidades`? Ante la duda, no. */
export async function verificarCupo(fecha: string, unidades: number, supabase?: any): Promise<VerificacionCupo> {
  let disponibilidad: DisponibilidadCupo | null;
  try {
    disponibilidad = await calcularDisponibilidad(fecha, supabase);
  } catch (error) {
    console.error('No se pudo calcular el cupo de producción', fecha, error);
    return { ok: false, status: 503, error: mensajeCupoNoVerificado(fecha) };
  }
  if (!disponibilidad) return { ok: true };

  const evaluacion = evaluarCupo({ fecha, restantes: disponibilidad.restantes, unidades });
  if (evaluacion.estado === 'disponible') return { ok: true };
  return { ok: false, status: 409, error: evaluacion.mensaje };
}
