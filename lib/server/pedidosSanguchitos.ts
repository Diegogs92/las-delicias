import { toTitleCase } from '@/lib/format';
import { armarCodigoPedido, prefijoDeCodigo } from '@/lib/pedidos/codigo';
import { CODIGO_MAX_RETRIES } from '@/lib/pedidos/form-constants';
import { isCodigoDuplicateError, parseCodigoNumber } from '@/lib/pedidos/form-utils';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import {
  armarFilasPedido,
  pedidoDesdeOrden,
  preciosVigentesDesdeFilas,
  sufijoTelefono,
  telefonosCoinciden,
  decidirAprobacion,
  type PedidoSanguchitosValidado,
} from '@/lib/tiendaVirtual/sanguchitos';
import { updateOrderById, type TiendaOrder } from '@/lib/tiendaVirtualOrders';
import { hoyIsoLocal } from '@/lib/fechas';

/**
 * Operaciones de servidor de los pedidos de Sanguchitos: precios vigentes,
 * cliente y alta del pedido real en `pedidos` + `sandwiches`. Las reglas
 * viven en lib/tiendaVirtual/sanguchitos.ts; esto es solo el acceso a datos.
 */

/** `variedad -> precio` de lo que se puede pedir hoy (activo, destino 'pedidos'). */
export async function fetchPreciosVigentes(): Promise<Record<string, number>> {
  const supabase = getSupabaseAdmin() as any;
  const { data, error } = await supabase
    .from('variedad_precios')
    .select('variedad, precio, activo, categoria, destino')
    .eq('activo', true)
    .eq('destino', 'pedidos');
  if (error) throw new Error(error.message);
  return preciosVigentesDesdeFilas((data || []) as any[]);
}

async function buscarCliente(supabase: any, telefono: string): Promise<string | null> {
  const sufijo = sufijoTelefono(telefono);
  if (!sufijo) return null;
  // El telefono se guarda como lo tipeo quien lo cargo (con espacios, guiones,
  // con o sin 54), asi que no se compara por igualdad en SQL: se traen los que
  // contienen los ultimos 4 digitos y se comparan normalizados en codigo.
  const { data, error } = await supabase
    .from('clientes')
    .select('id, telefono, created_at')
    .ilike('telefono', `%${sufijo}%`)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  const coincidente = ((data || []) as any[]).find((c) => telefonosCoinciden(String(c.telefono ?? ''), telefono));
  return coincidente ? String(coincidente.id) : null;
}

/** Busca al cliente por telefono y, si no existe, lo crea. */
export async function buscarOCrearCliente(nombre: string, telefono: string): Promise<string> {
  const supabase = getSupabaseAdmin() as any;

  const existente = await buscarCliente(supabase, telefono);
  if (existente) return existente;

  const { data, error } = await supabase
    .from('clientes')
    .insert([{ apellido_nombre: toTitleCase(nombre), telefono }])
    .select('id')
    .single();

  if (error || !data) {
    // Otro aprobador pudo crearlo entre la busqueda y el alta: se vuelve a buscar.
    const reintento = await buscarCliente(supabase, telefono);
    if (reintento) return reintento;
    throw new Error(error?.message || 'No se pudo crear el cliente.');
  }
  return String(data.id);
}

async function siguienteCodigo(supabase: any, fechaRetiro: string): Promise<string> {
  const prefijo = prefijoDeCodigo(fechaRetiro);
  const { data, error } = await supabase
    .from('pedidos')
    .select('codigo')
    .like('codigo', `${prefijo}%`)
    .order('codigo', { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  const ultimo = parseCodigoNumber(data?.[0]?.codigo) ?? 0;
  return armarCodigoPedido(fechaRetiro, ultimo);
}

/**
 * Crea el pedido real. Si falla el insert de `sandwiches` se borra la cabecera
 * (igual que `PedidoForm`) para no dejar un pedido vacio en la cocina.
 */
export async function crearPedidoReal(
  pedido: PedidoSanguchitosValidado,
  opciones: { clienteId: string; empleadoId?: string | null }
): Promise<{ pedidoId: string; codigo: string }> {
  const supabase = getSupabaseAdmin() as any;
  const hoy = hoyIsoLocal();

  let intentos = 0;
  let cabecera: { id: string; codigo: string } | null = null;

  while (!cabecera) {
    intentos += 1;
    try {
      const codigo = await siguienteCodigo(supabase, pedido.fechaRetiro);
      const { pedido: fila } = armarFilasPedido(pedido, {
        clienteId: opciones.clienteId,
        codigo,
        hoy,
        empleadoId: opciones.empleadoId,
      });
      const { data, error } = await supabase.from('pedidos').insert(fila).select('id, codigo').single();
      if (error || !data) throw error ?? new Error('No se pudo crear el pedido.');
      cabecera = { id: String(data.id), codigo: String(data.codigo) };
    } catch (error) {
      if (isCodigoDuplicateError(error) && intentos < CODIGO_MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, 100 * intentos));
        continue;
      }
      throw error instanceof Error ? error : new Error((error as any)?.message || 'No se pudo crear el pedido.');
    }
  }

  const { sandwiches } = armarFilasPedido(pedido, {
    clienteId: opciones.clienteId,
    codigo: cabecera.codigo,
    hoy,
  });
  const { error: sandwichesError } = await supabase
    .from('sandwiches')
    .insert(sandwiches.map((s) => ({ ...s, pedido_id: cabecera!.id })));

  if (sandwichesError) {
    await supabase.from('pedidos').delete().eq('id', cabecera.id);
    throw new Error(sandwichesError.message);
  }

  return { pedidoId: cabecera.id, codigo: cabecera.codigo };
}

export type ResultadoAprobacion = {
  order: TiendaOrder;
  pedidoId?: string;
  codigo?: string;
  yaConfirmada: boolean;
  /** Fecha fuera de las fiestas: se aprobó sin crear pedido de cocina. */
  soloTienda?: boolean;
};

/**
 * Aprueba una orden de Sanguchitos: crea el pedido real y despues la marca
 * confirmada guardando el id del pedido (`pedidoRealId`).
 *
 * Es recuperable e idempotente: una orden confirmada SIN pedido real quedo a
 * medias y un reintento crea el pedido; una con pedido real no crea nada. Si
 * dos empleados aprueban a la vez, el bloqueo optimista de `updateOrderById`
 * deja ganar a uno y el otro borra el pedido que acababa de crear.
 */
export async function aprobarOrdenSanguchitos(
  order: TiendaOrder,
  opciones: { empleadoId?: string | null } = {}
): Promise<ResultadoAprobacion> {
  const decision = decidirAprobacion(order);
  if (decision === 'bloqueada') throw new Error('El pedido fue rechazado y no se puede aprobar.');
  if (decision === 'ya_aprobada') {
    return { order, pedidoId: order.pedidoRealId ?? undefined, yaConfirmada: true, soloTienda: !order.pedidoRealId };
  }
  if (decision === 'solo_tienda') {
    // Fuera de las fiestas el pedido no entra a cocina: solo se confirma en la tienda.
    const nowIso = new Date().toISOString();
    const confirmada = await updateOrderById(order.id, (prev) => {
      if (prev.estado === 'rechazada') throw new Error('El pedido fue rechazado y no se puede aprobar.');
      if (prev.estado === 'confirmada') return prev;
      return { ...prev, estado: 'confirmada', confirmadoAt: nowIso };
    });
    if (!confirmada) throw new Error('No se pudo actualizar el pedido.');
    return { order: confirmada.order, yaConfirmada: false, soloTienda: true };
  }

  const datos = pedidoDesdeOrden(order);
  if (!datos.ok) throw new Error(datos.error);

  const clienteId = await buscarOCrearCliente(datos.pedido.clienteNombre, datos.pedido.telefono);
  const real = await crearPedidoReal(datos.pedido, { clienteId, empleadoId: opciones.empleadoId });

  const nowIso = new Date().toISOString();
  let ganoOtro = false;
  let guardada: Awaited<ReturnType<typeof updateOrderById>> = null;
  try {
    guardada = await updateOrderById(order.id, (prev) => {
      if (prev.estado === 'rechazada') throw new Error('El pedido fue rechazado y no se puede aprobar.');
      if (prev.estado === 'confirmada' && prev.pedidoRealId) {
        ganoOtro = true;
        return prev;
      }
      ganoOtro = false;
      return { ...prev, estado: 'confirmada', confirmadoAt: nowIso, pedidoRealId: real.pedidoId };
    });
    if (!guardada) throw new Error('No se pudo actualizar el pedido.');
  } catch (error) {
    await borrarPedidoReal(real.pedidoId);
    throw error;
  }

  if (ganoOtro) {
    await borrarPedidoReal(real.pedidoId);
    return { order: guardada.order, pedidoId: guardada.order.pedidoRealId ?? undefined, yaConfirmada: true };
  }
  return { order: guardada.order, pedidoId: real.pedidoId, codigo: real.codigo, yaConfirmada: false };
}

/** Limpieza de mejor esfuerzo: si falla, no tapa el error original que la causo. */
async function borrarPedidoReal(pedidoId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin() as any;
    await supabase.from('sandwiches').delete().eq('pedido_id', pedidoId);
    await supabase.from('pedidos').delete().eq('id', pedidoId);
  } catch (error) {
    console.error('No se pudo limpiar el pedido real', pedidoId, error);
  }
}
