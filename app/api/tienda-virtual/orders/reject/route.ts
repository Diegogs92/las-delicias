import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_GESTIONAR_PEDIDOS_TIENDA } from '@/lib/server/permisos';
import { getOrderById, updateOrderById } from '@/lib/tiendaVirtualOrders';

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
