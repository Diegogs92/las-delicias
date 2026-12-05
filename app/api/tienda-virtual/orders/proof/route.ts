import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_ADMIN_TIENDA } from '@/lib/server/permisos';
import { updateOrderById } from '@/lib/tiendaVirtualOrders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const body = await request.json().catch(() => null);
    const orderId = String(body?.orderId || '').trim();
    const monto = Number(body?.monto);
    const fileUrl = String(body?.fileUrl || '').trim();
    const fileType = String(body?.fileType || '').toLowerCase();

    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'orderId requerido.' }, { status: 400 });
    }
    if (!Number.isFinite(monto) || monto < 0) {
      return NextResponse.json({ ok: false, error: 'Monto invalido.' }, { status: 400 });
    }
    if (!fileUrl) {
      return NextResponse.json({ ok: false, error: 'Archivo de comprobante requerido.' }, { status: 400 });
    }
    if (fileType !== 'pdf' && fileType !== 'imagen') {
      return NextResponse.json({ ok: false, error: 'Tipo de archivo no valido.' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const updated = await updateOrderById(orderId, (prev) => ({
      ...prev,
      comprobanteRecibido: true,
      comprobanteMonto: Math.round(monto),
      comprobanteRecibidoAt: nowIso,
      comprobanteArchivoTipo: fileType as 'pdf' | 'imagen',
      comprobanteArchivoId: fileUrl,
      comprobanteArchivoUrl: fileUrl,
      estado: 'pendiente_comprobante',
    }));

    if (!updated) {
      return NextResponse.json({ ok: false, error: 'Pedido no encontrado.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, order: updated.order });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo registrar el comprobante.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

