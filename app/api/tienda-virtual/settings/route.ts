import { NextResponse } from 'next/server';
import { getTiendaVirtualSettings, setTiendaVirtualDeliveryCost } from '@/lib/tiendaVirtualSettings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
  try {
    const body = await request.json().catch(() => null);
    const deliveryCost = Math.max(0, Math.round(Number(body?.deliveryCost || 0)));
    const settings = await setTiendaVirtualDeliveryCost(deliveryCost);
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo guardar la configuracion.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
