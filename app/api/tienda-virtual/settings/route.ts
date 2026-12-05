import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_ADMIN_TIENDA } from '@/lib/server/permisos';
import { getTiendaVirtualSettings, setTiendaVirtualSettings } from '@/lib/tiendaVirtualSettings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET publico: la tienda lee alias, telefono, costo de envio y si esta encendida.
export async function GET() {
  try {
    const settings = await getTiendaVirtualSettings();
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo cargar la configuracion.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const body = await request.json().catch(() => null);
    const updates: Record<string, unknown> = {};
    if (body?.deliveryCost !== undefined) updates.deliveryCost = body.deliveryCost;
    if (body?.whatsappPhone !== undefined) updates.whatsappPhone = body.whatsappPhone;
    if (body?.transferAlias !== undefined) updates.transferAlias = body.transferAlias;
    if (body?.enabled !== undefined) updates.enabled = Boolean(body.enabled);
    const settings = await setTiendaVirtualSettings(updates);
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo guardar la configuracion.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
