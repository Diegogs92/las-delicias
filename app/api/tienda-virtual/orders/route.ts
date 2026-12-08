import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_BORRAR_HISTORIAL_TIENDA, ROLES_VER_PEDIDOS_TIENDA } from '@/lib/server/permisos';
import {
  assertStockDisponible,
  clearOrders,
  createOrder,
  listOrderIds,
  listOrders,
  StockNoDisponibleError,
  type TiendaOrder,
} from '@/lib/tiendaVirtualOrders';
import { ensureSixDigitOrderId } from '@/lib/tiendaVirtualOrderId';
import { franjaValidaParaFecha, getFranja, horarioDeEntregaCompleto } from '@/lib/tiendaVirtual/franjas';
import { fetchFeriados } from '@/lib/tiendaVirtual/feriados';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { fetchPreciosVigentes } from '@/lib/server/pedidosSanguchitos';
import { verificarCupo } from '@/lib/server/capacidad';
import { verificarLimiteCombos } from '@/lib/server/combos';
import { SANGUCHITOS_HABILITADO } from '@/lib/tiendaVirtual/featureFlags';
import { ordenDesdePedido, validarPedidoSanguchitos } from '@/lib/tiendaVirtual/sanguchitos';
import { getTiendaVirtualSettings } from '@/lib/tiendaVirtualSettings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function crearOrdenSanguchitos(entrada: unknown) {
  // Los precios salen siempre de `variedad_precios` (activo, destino 'pedidos'):
  // los que mande el cliente se ignoran.
  // Lo mismo con el envio: modalidad, zona, turno Manana, dias sin envio y
  // costo se validan aca. El costo sale de la configuracion de la tienda.
  const [precios, settings] = await Promise.all([fetchPreciosVigentes(), getTiendaVirtualSettings()]);
  const validado = validarPedidoSanguchitos(entrada, precios, undefined, { costoEnvio: settings.deliveryCost });
  if (!validado.ok) {
    return NextResponse.json({ ok: false, error: validado.error }, { status: 400 });
  }

  const existingIds = new Set(await listOrderIds());
  const orderId = ensureSixDigitOrderId((entrada as { id?: string }).id, existingIds);
  const order = ordenDesdePedido(validado.pedido, { id: orderId, creadoEn: new Date().toISOString() });

  // Cupo de producción (día y franja del turno): se controla lo más cerca posible del alta.
  const cupo = await verificarCupo(validado.pedido.fechaRetiro, validado.pedido.turno, validado.pedido.totalUnidades);
  if (!cupo.ok) {
    return NextResponse.json({ ok: false, error: cupo.error }, { status: cupo.status });
  }

  await createOrder(order);
  return NextResponse.json({ ok: true, order });
}

// GET y DELETE son del panel (con sesion). POST queda publico: es el checkout del cliente.
export async function GET(request: Request) {
  const sesion = requerirSesion(request, ROLES_VER_PEDIDOS_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const rows = await listOrders();
    return NextResponse.json({ ok: true, orders: rows.map((row) => row.order) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudieron cargar los pedidos.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);

    // Los Sanguchitos tienen su propio contrato: el cliente manda variedad, pan,
    // cantidad, retiro y modo de pago, y el servidor recalcula todo lo demas.
    if (body?.order?.tipo === 'sanguchitos') {
      if (!SANGUCHITOS_HABILITADO) {
        return NextResponse.json({ ok: false, error: 'Los pedidos de sanguchitos no están disponibles.' }, { status: 404 });
      }
      return await crearOrdenSanguchitos(body.order);
    }

    const input = body?.order as Partial<TiendaOrder> | undefined;

    if (!input || !Array.isArray(input.items) || input.items.length === 0) {
      return NextResponse.json({ ok: false, error: 'Pedido invalido.' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const total = Math.round(Number(input.total || 0));
    const totalUnidades = Math.round(Number(input.totalUnidades || 0));
    const clienteNombre = String(input.clienteNombre || '').trim();
    const modalidadEntrega = input.modalidadEntrega === 'delivery' ? 'delivery' : 'takeaway';
    const medioPago =
      modalidadEntrega === 'delivery'
        ? 'transferencia'
        : input.medioPago === 'efectivo'
          ? 'efectivo'
          : 'transferencia';
    const sucursal = input.sucursal === 'don_bosco' ? 'don_bosco' : 'fanzolato';
    const direccionEntrega = modalidadEntrega === 'delivery' ? String(input.direccionEntrega || '').trim() : '';
    const ubicacionPin = modalidadEntrega === 'delivery' ? String(input.ubicacionPin || '').trim() : '';
    const costoEnvio =
      modalidadEntrega === 'delivery' ? Math.max(0, Math.round(Number(input.costoEnvio || 0))) : 0;

    if (!clienteNombre) {
      return NextResponse.json({ ok: false, error: 'Nombre del cliente requerido.' }, { status: 400 });
    }
    if (modalidadEntrega === 'delivery' && !direccionEntrega) {
      return NextResponse.json(
        { ok: false, error: 'Para delivery indica una direccion.' },
        { status: 400 }
      );
    }
    if (modalidadEntrega === 'delivery' && medioPago === 'efectivo') {
      return NextResponse.json(
        { ok: false, error: 'Efectivo solo esta disponible para retiro en sucursal.' },
        { status: 400 }
      );
    }

    const fechaPedido = input.fechaPedido ? String(input.fechaPedido) : null;
    const franjaHoraria = getFranja(input.franjaHoraria)?.id ?? null;

    if (modalidadEntrega === 'delivery' && !horarioDeEntregaCompleto(modalidadEntrega, fechaPedido, franjaHoraria)) {
      return NextResponse.json(
        { ok: false, error: 'Para delivery elegi la fecha y el horario de entrega.' },
        { status: 400 }
      );
    }

    if (franjaHoraria && !fechaPedido) {
      return NextResponse.json(
        { ok: false, error: 'Elegi una fecha para el horario seleccionado.' },
        { status: 400 }
      );
    }

    // Que la franja exista no alcanza: hay que ver si corre ESE dia. Un domingo
    // o un feriado no tienen franjas de tarde. Es la unica validacion que
    // necesita ir a la BD, asi que solo se consulta si hay franja que validar.
    if (franjaHoraria && fechaPedido) {
      const feriados = await fetchFeriados(getSupabaseAdmin(), fechaPedido);
      if (!franjaValidaParaFecha(franjaHoraria, fechaPedido, feriados, modalidadEntrega)) {
        return NextResponse.json(
          { ok: false, error: 'Ese horario no esta disponible para la fecha elegida.' },
          { status: 400 }
        );
      }
    }

    const existingIds = new Set(await listOrderIds());
    const orderId = ensureSixDigitOrderId(input.id, existingIds);

    const order: TiendaOrder = {
      id: orderId,
      createdAt: String(input.createdAt || nowIso),
      total,
      costoEnvio,
      totalUnidades,
      canal: 'manual',
      clienteNombre,
      modalidadEntrega,
      medioPago,
      sucursal,
      direccionEntrega: direccionEntrega || null,
      ubicacionPin: ubicacionPin || null,
      estado: 'pendiente_comprobante',
      comprobanteRecibido: false,
      comprobanteMonto: null,
      comprobanteRecibidoAt: null,
      comprobanteArchivoTipo: null,
      comprobanteArchivoId: null,
      comprobanteArchivoUrl: null,
      confirmadoAt: null,
      nota: input.nota ? String(input.nota).trim() : null,
      fechaPedido,
      franjaHoraria,
      tipo: 'tienda',
      clienteTelefono: null,
      pedidoRealId: null,
      fechaRetiro: null,
      horaRetiro: null,
      modoPago: null,
      montoSena: null,
      items: input.items.map((item) => ({
        id: String(item.id || ''),
        nombre: String(item.nombre || ''),
        precio: Math.round(Number(item.precio || 0)),
        cantidad: Math.round(Number(item.cantidad || 0)),
        subtotal: Math.round(Number(item.subtotal || 0)),
        ...(item.unidadDeVenta ? { unidadDeVenta: String(item.unidadDeVenta) } : {}),
        ...(item.categoria ? { categoria: String(item.categoria) } : {}),
      })),
    };

    const combos = await verificarLimiteCombos(order.items);
    if (!combos.ok) {
      return NextResponse.json({ ok: false, error: combos.error }, { status: combos.status });
    }

    // Ultima linea antes de guardar: la UI ya bloquea los productos sin stock,
    // pero el carrito pudo armarse antes de que se apagara la disponibilidad.
    await assertStockDisponible(order);

    await createOrder(order);
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    if (error instanceof StockNoDisponibleError) {
      return NextResponse.json({ ok: false, error: error.message, productos: error.productos }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : 'No se pudo guardar el pedido.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const sesion = requerirSesion(request, ROLES_BORRAR_HISTORIAL_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    await clearOrders();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo limpiar el historial.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
