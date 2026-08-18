import { NextResponse } from 'next/server';
import { discountStockForOrder, getOrderById, getOrderPayableTotal, updateOrderById } from '@/lib/tiendaVirtualOrders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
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
