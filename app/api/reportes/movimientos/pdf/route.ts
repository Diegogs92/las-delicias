import { NextResponse, type NextRequest } from 'next/server';
import { assertSupabaseConfigured, generateMovimientosReport, normalizeDate } from '@/lib/reportes/movimientos';
import { generateMovimientosPdf } from '@/lib/reportes/pdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    assertSupabaseConfigured();
  } catch (error) {
    return NextResponse.json({ error: 'Supabase no está configurado para generar el reporte.' }, { status: 500 });
  }

  const { searchParams } = request.nextUrl;
  const targetDate = normalizeDate(searchParams.get('date'));
  const persist = searchParams.get('persist') === 'true';

  try {
    const result = await generateMovimientosReport(targetDate, persist);
    const pdfBuffer = await generateMovimientosPdf(targetDate, result.rows);
    const filename = `reporte-movimientos-${targetDate}.pdf`;

    return new NextResponse(pdfBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error generando el PDF.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
