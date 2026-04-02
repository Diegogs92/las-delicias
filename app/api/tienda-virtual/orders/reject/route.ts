import { NextResponse } from 'next/server';
import { listOrders, updateOrderById } from '@/lib/tiendaVirtualOrders';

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
    if (order.estado === 'rechazada') {
      return NextResponse.json({ ok: true, order });
    }

    const updated = await updateOrderById(order.id, (prev) => ({
      ...prev,
      estado: 'rechazada',
    }));

    if (!updated) {
      return NextResponse.json({ ok: false, error: 'No se pudo actualizar el pedido.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, order: updated.order });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo rechazar el pedido.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
