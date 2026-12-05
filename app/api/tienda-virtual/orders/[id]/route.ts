import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_ADMIN_TIENDA } from '@/lib/server/permisos';
import { deleteOrderById } from '@/lib/tiendaVirtualOrders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const params = await context.params;
    const orderId = String(params?.id || '').trim();
    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'ID de venta requerido.' }, { status: 400 });
    }

    const deleted = await deleteOrderById(orderId);
    if (!deleted) {
      return NextResponse.json({ ok: false, error: 'Venta no encontrada.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo eliminar la venta.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

