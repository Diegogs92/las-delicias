import { NextResponse, type NextRequest } from 'next/server';
import { hoyIsoLocal } from '@/lib/fechas';
import {
  generateReventaPdf,
  type ReventaEgresoConcepto,
  type ReventaReportSummary,
} from '@/lib/reportes/reventaPdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const isFiniteNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

const sanitizeSummary = (summary: any): ReventaReportSummary => ({
  totalVendidoProductos: isFiniteNumber(summary?.totalVendidoProductos) ? summary.totalVendidoProductos : 0,
  totalVendidoDinero: isFiniteNumber(summary?.totalVendidoDinero) ? summary.totalVendidoDinero : 0,
  totalVendidoCadetesDinero: isFiniteNumber(summary?.totalVendidoCadetesDinero) ? summary.totalVendidoCadetesDinero : 0,
  totalVendidoLocalDinero: isFiniteNumber(summary?.totalVendidoLocalDinero) ? summary.totalVendidoLocalDinero : 0,
  ventasMenusuales: isFiniteNumber(summary?.ventasMenusuales) ? summary.ventasMenusuales : 0,
  egresosTotales: isFiniteNumber(summary?.egresosTotales) ? summary.egresosTotales : 0,
  mercaderiaEntregadaProductos: isFiniteNumber(summary?.mercaderiaEntregadaProductos) ? summary.mercaderiaEntregadaProductos : 0,
  mercaderiaEntregadaDinero: isFiniteNumber(summary?.mercaderiaEntregadaDinero) ? summary.mercaderiaEntregadaDinero : 0,
  mercaderiaEntregadaFanzolatoDinero: isFiniteNumber(summary?.mercaderiaEntregadaFanzolatoDinero)
    ? summary.mercaderiaEntregadaFanzolatoDinero
    : 0,
  mercaderiaEntregadaCantinaDinero: isFiniteNumber(summary?.mercaderiaEntregadaCantinaDinero)
    ? summary.mercaderiaEntregadaCantinaDinero
    : 0,
  mercaderiaDevueltaProductos: isFiniteNumber(summary?.mercaderiaDevueltaProductos) ? summary.mercaderiaDevueltaProductos : 0,
  mercaderiaDevueltaDinero: isFiniteNumber(summary?.mercaderiaDevueltaDinero) ? summary.mercaderiaDevueltaDinero : 0,
  mercaderiaDevueltaFanzolatoDinero: isFiniteNumber(summary?.mercaderiaDevueltaFanzolatoDinero)
    ? summary.mercaderiaDevueltaFanzolatoDinero
    : 0,
});

const sanitizeConceptos = (rows: any[]): ReventaEgresoConcepto[] =>
  rows
    .map((row) => ({
      concepto: String(row?.concepto ?? 'Sin concepto'),
      total: isFiniteNumber(row?.total) ? row.total : 0,
    }))
    .filter((row) => row.total !== 0);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const period = String(body?.period ?? '');
    const generatedAt = String(body?.generatedAt ?? '');
    const summary = sanitizeSummary(body?.summary);
    const egresosPorConcepto = sanitizeConceptos(Array.isArray(body?.egresosPorConcepto) ? body.egresosPorConcepto : []);

    const pdfBuffer = await generateReventaPdf({ period, generatedAt, summary, egresosPorConcepto });
    const filename = `reporte-reventa-${hoyIsoLocal()}.pdf`;

    return new NextResponse(pdfBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error generando el PDF de reventa.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
