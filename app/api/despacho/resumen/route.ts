import { NextResponse } from 'next/server';
import { obtenerResumen } from '@/lib/server/despachoRepositorio';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Resumen del periodo. La agregacion la hace Postgres (despacho_resumen): un mes
 * son 21.000 tickets y no tiene sentido bajarlos al navegador para sumarlos.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const desde = searchParams.get('desde') ?? '';
    const hasta = searchParams.get('hasta') ?? '';

    if (!FECHA.test(desde) || !FECHA.test(hasta)) {
      return NextResponse.json(
        { ok: false, error: 'Hay que indicar el periodo (desde y hasta) en formato AAAA-MM-DD.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, resumen: await obtenerResumen(desde, hasta) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo cargar el resumen.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
