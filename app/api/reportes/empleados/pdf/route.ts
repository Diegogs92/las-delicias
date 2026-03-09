import { NextResponse, type NextRequest } from 'next/server';
import {
  generateEmpleadosPdf,
  type EmpleadoReportRow,
  type EmpleadoReportTotals,
  type EmpleadoReportRecord,
} from '@/lib/reportes/empleadosPdf';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const isFiniteNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);

const sanitizeRow = (row: any): EmpleadoReportRow => ({
  empleado: String(row?.empleado ?? ''),
  totalGenerado: isFiniteNumber(row?.totalGenerado) ? row.totalGenerado : 0,
  totalDescontado: isFiniteNumber(row?.totalDescontado) ? row.totalDescontado : 0,
  arrastreOtrosPeriodos: isFiniteNumber(row?.arrastreOtrosPeriodos) ? row.arrastreOtrosPeriodos : 0,
  pendienteDescontar: isFiniteNumber(row?.pendienteDescontar) ? row.pendienteDescontar : 0,
  faltasConCert: isFiniteNumber(row?.faltasConCert) ? row.faltasConCert : 0,
  faltasSinCert: isFiniteNumber(row?.faltasSinCert) ? row.faltasSinCert : 0,
  art: isFiniteNumber(row?.art) ? row.art : 0,
  presentismo: row?.presentismo === 'SI' ? 'SI' : 'NO',
  llegadasTarde: isFiniteNumber(row?.llegadasTarde) ? row.llegadasTarde : 0,
  feriados: isFiniteNumber(row?.feriados) ? row.feriados : 0,
  vacaciones: isFiniteNumber(row?.vacaciones) ? row.vacaciones : 0,
  vacacionesDetalle: String(row?.vacacionesDetalle ?? ''),
});

const sanitizeTotals = (totals: any): EmpleadoReportTotals => ({
  totalGenerado: isFiniteNumber(totals?.totalGenerado) ? totals.totalGenerado : 0,
  totalDescontado: isFiniteNumber(totals?.totalDescontado) ? totals.totalDescontado : 0,
  arrastreOtrosPeriodos: isFiniteNumber(totals?.arrastreOtrosPeriodos) ? totals.arrastreOtrosPeriodos : 0,
  pendienteDescontar: isFiniteNumber(totals?.pendienteDescontar) ? totals.pendienteDescontar : 0,
  faltasConCert: isFiniteNumber(totals?.faltasConCert) ? totals.faltasConCert : 0,
  faltasSinCert: isFiniteNumber(totals?.faltasSinCert) ? totals.faltasSinCert : 0,
  art: isFiniteNumber(totals?.art) ? totals.art : 0,
  llegadasTarde: isFiniteNumber(totals?.llegadasTarde) ? totals.llegadasTarde : 0,
  feriados: isFiniteNumber(totals?.feriados) ? totals.feriados : 0,
  vacaciones: isFiniteNumber(totals?.vacaciones) ? totals.vacaciones : 0,
});

const sanitizeRecord = (record: any): EmpleadoReportRecord => ({
  empleado: String(record?.empleado ?? ''),
  fecha: String(record?.fecha ?? ''),
  tipo: String(record?.tipo ?? ''),
  detalle: String(record?.detalle ?? ''),
  monto: isFiniteNumber(record?.monto) ? record.monto : null,
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const reportKind = body?.reportKind === 'total_liquidacion' ? 'total_liquidacion' : 'general';
    const period = String(body?.period ?? '');
    const generatedAt = String(body?.generatedAt ?? '');
    const rowsInput = Array.isArray(body?.rows) ? body.rows : [];
    const rows = rowsInput.map(sanitizeRow);
    const totals = sanitizeTotals(body?.totals);
    const recordsInput = Array.isArray(body?.records) ? body.records : [];
    const records = recordsInput.map(sanitizeRecord);

    const pdfBuffer = await generateEmpleadosPdf({ period, generatedAt, rows, totals, records, reportKind });
    const filename = `reporte-personal-${new Date().toISOString().slice(0, 10)}.pdf`;

    return new NextResponse(pdfBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error generando el PDF de empleados.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
