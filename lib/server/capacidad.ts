import {
  armarDisponibilidad,
  categoriasPorVariedadDesdeFilas,
  contarUnidadesProduccion,
  evaluarCupoFranja,
  franjaDeHora,
  getCapacidadPorFecha,
  mensajeCupoNoVerificado,
  type DisponibilidadCupo,
  type UsoCupo,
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
 *
 * Cada pedido se asigna a una franja por su `hora_retiro` (antes de las 15
 * mañana, desde las 15 tarde). Los que no tienen hora o no se entiende quedan
 * en `sinHorario`: suman al día y ocupan las dos franjas (ver armarDisponibilidad).
 */

const TAMANO_PAGINA = 1000;
const ESTADOS_SIN_PRODUCCION = ['cancelado', 'anulado'];

/**
 * Trae todas las filas de una consulta. Supabase corta cada respuesta (1000 por
 * defecto, o menos si se configuró): se avanza por lo recibido hasta que venga
 * una página vacía.
 */
async function traerTodo(consulta: () => any, columnaOrden = 'id'): Promise<any[]> {
  const filas: any[] = [];
  for (;;) {
    const { data, error } = await consulta()
      .order(columnaOrden, { ascending: true })
      .range(filas.length, filas.length + TAMANO_PAGINA - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return filas;
    filas.push(...data);
  }
}

/** Suma `unidades` en la franja de `hora` (o en `sinHorario` si no se entiende). */
function sumarEnFranja(uso: UsoCupo, hora: string | null | undefined, unidades: number) {
  uso[franjaDeHora(hora) ?? 'sinHorario'] += unidades;
}

async function contarUnidadesUsadas(fecha: string, supabase: any): Promise<UsoCupo> {
  // Los online en espera se leen ANTES que `pedidos`: si una aprobación ocurre
  // en el medio, a lo sumo se cuenta dos veces por un instante, nunca cero.
  const enEspera = await traerTodo(() =>
    supabase
      .from(PEDIDOS_TABLE)
      .select(`id, hora_retiro, ${PEDIDO_ITEMS_TABLE}(cantidad)`)
      .eq('tipo', 'sanguchitos')
      .eq('fecha_retiro', fecha)
      .neq('estado', 'rechazada')
      .is('pedido_real_id', null)
  );

  const [pedidos, variedades] = await Promise.all([
    traerTodo(() =>
      supabase
        .from('pedidos')
        .select('id, hora_retiro, estado_pedido, sandwiches(cantidad, variedad)')
        .eq('fecha_retiro', fecha)
    ),
    // `variedad_precios` no tiene `id`: su clave es `variedad`.
    traerTodo(() => supabase.from('variedad_precios').select('variedad, categoria').eq('activo', true), 'variedad'),
  ]);

  const categorias = categoriasPorVariedadDesdeFilas(variedades);
  const uso: UsoCupo = { manana: 0, tarde: 0, sinHorario: 0 };

  for (const p of pedidos) {
    if (ESTADOS_SIN_PRODUCCION.includes(String(p.estado_pedido ?? '').trim().toLowerCase())) continue;
    sumarEnFranja(uso, p.hora_retiro, contarUnidadesProduccion(p.sandwiches, categorias));
  }

  for (const orden of enEspera) {
    const unidades = (orden[PEDIDO_ITEMS_TABLE] ?? []).reduce(
      (total: number, item: any) => total + Number(item.cantidad ?? 0),
      0
    );
    sumarEnFranja(uso, orden.hora_retiro, unidades);
  }

  return uso;
}

/**
 * Cupo del día y de cada franja. `null` = la fecha no tiene cupo (no se
 * consulta nada). Tira si no se puede calcular.
 */
export async function calcularDisponibilidad(fecha: string, supabase?: any): Promise<DisponibilidadCupo | null> {
  if (getCapacidadPorFecha(fecha) == null) return null;
  const uso = await contarUnidadesUsadas(fecha, supabase ?? getSupabaseAdmin());
  return armarDisponibilidad(fecha, uso);
}

export type VerificacionCupo = { ok: true; error?: undefined; status?: undefined } | { ok: false; status: 409 | 503; error: string };

/**
 * ¿Se puede tomar un pedido online de `unidades` para el `turno` elegido?
 * Controla el día y la franja del turno (sin turno reconocible, las dos).
 * Ante la duda, no.
 */
export async function verificarCupo(
  fecha: string,
  turno: string | null | undefined,
  unidades: number,
  supabase?: any
): Promise<VerificacionCupo> {
  let disponibilidad: DisponibilidadCupo | null;
  try {
    disponibilidad = await calcularDisponibilidad(fecha, supabase);
  } catch (error) {
    console.error('No se pudo calcular el cupo de producción', fecha, error);
    return { ok: false, status: 503, error: mensajeCupoNoVerificado(fecha) };
  }
  if (!disponibilidad) return { ok: true };

  const evaluacion = evaluarCupoFranja({ disponibilidad, franja: franjaDeHora(turno), unidades });
  if (evaluacion.estado === 'disponible') return { ok: true };
  return { ok: false, status: 409, error: evaluacion.mensaje };
}
