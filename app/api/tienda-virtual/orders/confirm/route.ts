import { NextResponse } from 'next/server';
import { discountStockForOrder, getOrderPayableTotal, listOrders, updateOrderById } from '@/lib/tiendaVirtualOrders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const orderId = String(body?.orderId || '').trim();
    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'orderId requerido.' }, { status: 400 });
    }

    const orders = await listOrders();
    const found = orders.find((row) => row.order.id === orderId);
    if (!found) {
      return NextResponse.json({ ok: false, error: 'Pedido no encontrado.' }, { status: 404 });
    }

    const order = found.order;
    if (order.estado === 'confirmada') {
      return NextResponse.json({ ok: true, order });
    }
    if (order.modalidadEntrega === 'delivery' && order.medioPago === 'efectivo') {
      return NextResponse.json(
        { ok: false, error: 'Efectivo no es valido para pedidos con delivery.' },
        { status: 400 }
      );
    }
    const requiereComprobante = order.medioPago !== 'efectivo';
    if (requiereComprobante) {
      if (!order.comprobanteRecibido) {
        return NextResponse.json(
          { ok: false, error: 'El comprobante todavia no fue cargado.' },
          { status: 400 }
        );
      }

      const proofAmount = order.comprobanteMonto == null ? null : Math.round(order.comprobanteMonto);
      if (proofAmount == null || proofAmount !== getOrderPayableTotal(order)) {
        return NextResponse.json(
          { ok: false, error: 'El monto del comprobante no coincide con el total del pedido.' },
          { status: 400 }
        );
      }
    }

    await discountStockForOrder(order);
    const nowIso = new Date().toISOString();
    const updated = await updateOrderById(order.id, (prev) => ({
      ...prev,
      estado: 'confirmada',
      confirmadoAt: nowIso,
    }));

    if (!updated) {
      return NextResponse.json({ ok: false, error: 'No se pudo actualizar el pedido.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, order: updated.order });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo confirmar el pedido.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
