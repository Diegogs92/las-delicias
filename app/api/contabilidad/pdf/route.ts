import { NextResponse, type NextRequest } from 'next/server';
import { generateResumenPdf } from '@/lib/contabilidad/resumenPdf';
import type { ResumenPdfModel } from '@/lib/contabilidad/resumenPdfModel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const isValidModel = (model: any): model is ResumenPdfModel =>
  model &&
  typeof model.titulo === 'string' &&
  typeof model.periodo === 'string' &&
  typeof model.filename === 'string' &&
  Array.isArray(model.secciones);

export async function POST(request: NextRequest) {
  let model: unknown;
  try {
    model = await request.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido.' }, { status: 400 });
  }

  if (!isValidModel(model)) {
    return NextResponse.json({ error: 'Modelo de reporte inválido.' }, { status: 400 });
  }

  try {
    const pdfBuffer = await generateResumenPdf(model);
    return new NextResponse(pdfBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${model.filename}.pdf"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error generando el PDF.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
