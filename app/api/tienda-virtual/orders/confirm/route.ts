import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_GESTIONAR_PEDIDOS_TIENDA } from '@/lib/server/permisos';
import { discountStockForOrder, getOrderById, getOrderPayableTotal, updateOrderById } from '@/lib/tiendaVirtualOrders';
import { aprobarOrdenSanguchitos } from '@/lib/server/pedidosSanguchitos';
import { decidirAprobacion } from '@/lib/tiendaVirtual/sanguchitos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const sesion = requerirSesion(request, ROLES_GESTIONAR_PEDIDOS_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const body = await request.json().catch(() => null);
    const orderId = String(body?.orderId || '').trim();
    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'orderId requerido.' }, { status: 400 });
    }

    const order = await getOrderById(orderId);
    if (!order) {
      return NextResponse.json({ ok: false, error: 'Pedido no encontrado.' }, { status: 404 });
    }

    // Un Sanguchito no toca el stock de la tienda. Si es para las fiestas
    // (23, 24, 30 y 31 de diciembre), al aprobarlo se crea el pedido real
    // (pedidos + sandwiches) para la cocina; si no, queda solo en la tienda.
    if (order.tipo === 'sanguchitos') {
      const decision = decidirAprobacion(order);
      if (decision === 'bloqueada') {
        return NextResponse.json(
          { ok: false, error: 'El pedido fue rechazado y no se puede aprobar.' },
          { status: 400 }
        );
      }
      if (decision === 'ya_aprobada') {
        return NextResponse.json({
          ok: true,
          order,
          pedidoId: order.pedidoRealId,
          soloTienda: !order.pedidoRealId,
          faltantes: [],
        });
      }
      // El comprobante llega por WhatsApp, no al sitio: quien aprueba es quien lo
      // verificó en el chat, así que no se exige un archivo subido.
      // Quien aprueba sale de la sesion; el body queda como respaldo.
      const empleadoId = sesion.employeeId || String(body?.empleadoId || '').trim() || null;
      const aprobado = await aprobarOrdenSanguchitos(order, { empleadoId });
      return NextResponse.json({
        ok: true,
        order: aprobado.order,
        pedidoId: aprobado.pedidoId,
        codigo: aprobado.codigo,
        soloTienda: Boolean(aprobado.soloTienda),
        faltantes: [],
      });
    }
    if (order.estado === 'confirmada') {
      return NextResponse.json({ ok: true, order });
    }
    if (order.modalidadEntrega === 'delivery' && order.medioPago === 'efectivo') {
      return NextResponse.json(
        { ok: false, error: 'Efectivo no es valido para pedidos con delivery.' },
        { status: 400 }
      );
    }
    // Falta de stock no bloquea: el pedido ya existe y tiene que poder cerrarse.
    // Se devuelve como aviso para que el panel lo muestre.
    const { faltantes } = await discountStockForOrder(order);
    const nowIso = new Date().toISOString();
    const updated = await updateOrderById(order.id, (prev) => ({
      ...prev,
      estado: 'confirmada',
      confirmadoAt: nowIso,
    }));

    if (!updated) {
      return NextResponse.json({ ok: false, error: 'No se pudo actualizar el pedido.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, order: updated.order, faltantes });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo confirmar el pedido.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
