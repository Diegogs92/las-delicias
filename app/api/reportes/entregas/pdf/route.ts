import { NextResponse, type NextRequest } from 'next/server';
import { assertSupabaseConfigured, generateEntregasReport, normalizeDate } from '@/lib/reportes/entregas';
import { generateEntregasPdf } from '@/lib/reportes/entregasPdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    assertSupabaseConfigured();
  } catch (error) {
    return NextResponse.json({ error: 'Supabase no estǭ configurado para generar el reporte.' }, { status: 500 });
  }

  const { searchParams } = request.nextUrl;
  const targetDate = normalizeDate(searchParams.get('date'));

  try {
    const report = await generateEntregasReport(targetDate);
    const pdfBuffer = await generateEntregasPdf(report);
    const filename = `reporte-entregas-${targetDate}.pdf`;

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
