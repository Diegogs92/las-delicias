import { NextResponse, type NextRequest } from 'next/server';
import {
  assertSupabaseConfigured,
  downloadStoredMovimientos,
  generateMovimientosReport,
  normalizeDate,
} from '@/lib/reportes/movimientos';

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

  const { searchParams } = request.nextUrl;
  const targetDate = normalizeDate(searchParams.get('date'));
  const preferStored = searchParams.get('preferStored') === 'true';
  const persist = searchParams.get('persist') === 'true';

  let csvBuffer: Buffer | null = null;

  if (preferStored) {
    csvBuffer = await downloadStoredMovimientos(targetDate);
  }

  if (!csvBuffer) {
    const result = await generateMovimientosReport(targetDate, persist);
    csvBuffer = Buffer.from(result.csv, 'utf-8');
  }

  const filename = `movimientos-${targetDate}.csv`;

  return new NextResponse(csvBuffer as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
