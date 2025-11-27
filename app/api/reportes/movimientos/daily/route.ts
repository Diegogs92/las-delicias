import { NextResponse, type NextRequest } from 'next/server';
import { assertSupabaseConfigured, generateMovimientosReport, normalizeDate } from '@/lib/reportes/movimientos';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    assertSupabaseConfigured();
  } catch (error) {
    return NextResponse.json(
      { error: 'Supabase no está configurado para generar el reporte.' },
      { status: 500 }
    );
  }

  const targetDate = normalizeDate(request.nextUrl.searchParams.get('date'));
  const result = await generateMovimientosReport(targetDate, true);

  return NextResponse.json({
    date: result.date,
    movimientos: result.rows.length,
    pedidosConsultados: result.pedidosConsultados,
    storedPath: result.storedPath,
    signedUrl: result.signedUrl,
  });
}
