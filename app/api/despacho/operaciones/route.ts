import { NextResponse } from 'next/server';
import { obtenerFiltros, obtenerOperaciones } from '@/lib/server/despachoRepositorio';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Tope duro de filas por pedido: nadie mira 500 comprobantes de una. */
const MAX_POR_PAGINA = 200;

/**
 * Listado de comprobantes, uno por uno.
 *
 * Todo el filtrado y la paginacion los resuelve Postgres: un mes son 21.000
 * filas y bajarlas al navegador para filtrarlas ahi no es una opcion.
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

    if (searchParams.get('filtros') === '1') {
      return NextResponse.json({ ok: true, filtros: await obtenerFiltros(desde, hasta) });
    }

    const porPagina = Math.min(
      Math.max(Number(searchParams.get('porPagina')) || 50, 1),
      MAX_POR_PAGINA
    );
    const pagina = Math.max(Number(searchParams.get('pagina')) || 1, 1);
    const numeroCrudo = searchParams.get('numero');
    const numero = numeroCrudo && /^\d+$/.test(numeroCrudo) ? Number(numeroCrudo) : null;
    const anulados = searchParams.get('anulados');

    const operaciones = await obtenerOperaciones({
      desde,
      hasta,
      limite: porPagina,
      offset: (pagina - 1) * porPagina,
      numero,
      departamento: searchParams.get('departamento') || null,
      cajero: searchParams.get('cajero') || null,
      soloAnulados: anulados === 'si' ? true : anulados === 'no' ? false : null,
    });

    return NextResponse.json({ ok: true, pagina, porPagina, operaciones });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudieron cargar las operaciones.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
