import { NextResponse } from 'next/server';
import { obtenerPeriodoDisponible } from '@/lib/server/despachoRepositorio';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Primer y ultimo dia con comprobantes cargados.
 *
 * La pantalla lo usa para arrancar mostrando todo lo importado en vez del mes
 * corriente. Devuelve desde/hasta en null cuando todavia no se importo nada.
 */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, periodo: await obtenerPeriodoDisponible() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo leer el período cargado.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
