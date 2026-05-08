import { NextResponse } from 'next/server';
import PDFDocument from 'pdfkit/js/pdfkit.standalone.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const fontRegularPath = path.join(process.cwd(), 'public', 'OpenSans-Regular.ttf');
const fontBoldPath    = path.join(process.cwd(), 'public', 'OpenSans-SemiBold.ttf');

let cachedRegular: Buffer | null = null;
let cachedBold: Buffer | null = null;

type PdfDoc = InstanceType<typeof PDFDocument>;

const registerFonts = (doc: PdfDoc) => {
  try {
    if (!cachedRegular) cachedRegular = readFileSync(fontRegularPath);
    if (!cachedBold)    cachedBold    = readFileSync(fontBoldPath);
    doc.registerFont('Regular', cachedRegular);
    doc.registerFont('Bold',    cachedBold);
  } catch {
    doc.registerFont('Regular', 'Helvetica');
    doc.registerFont('Bold',    'Helvetica-Bold');
  }
};

const formatMoney = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }).format(n);

const formatDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
  const { id } = await params;
  const db = getSupabaseAdmin();
  const { data: factura, error } = await (db as any)
    .from('fanzolato_facturas')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !factura) {
    return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 });
  }

  if (factura.estado !== 'emitida') {
    return NextResponse.json({ error: 'La factura no está emitida' }, { status: 400 });
  }

  const doc = new PDFDocument({ size: [226, 400], margin: 0, autoFirstPage: true });
  registerFonts(doc);

  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));

  await new Promise<void>((resolve, reject) => {
    doc.on('end', resolve);
    doc.on('error', reject);

    const W = 226;
    const margin = 12;
    const col = W - margin * 2;
    let y = 12;

    const lineH = (h: number) => { y += h; };

    // ── Encabezado ─────────────────────────────────────────────────────────────
    doc.font('Bold').fontSize(11).fillColor('#0f172a')
      .text('PANIFICACIÓN LAS DELICIAS SRL', margin, y, { width: col, align: 'center' });
    lineH(14);

    doc.font('Regular').fontSize(8).fillColor('#4b5563')
      .text('CUIT: 30-71571363-9', margin, y, { width: col, align: 'center' });
    lineH(11);
    doc.text('Resp. Inscripto — IVA', margin, y, { width: col, align: 'center' });
    lineH(11);
    doc.text('Fanzolato S/N esq. N. Avellaneda', margin, y, { width: col, align: 'center' });
    lineH(11);
    doc.text('Yerba Buena, Tucumán', margin, y, { width: col, align: 'center' });
    lineH(16);

    // ── Tipo comprobante ────────────────────────────────────────────────────────
    doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    lineH(8);

    doc.font('Bold').fontSize(13).fillColor('#0f172a')
      .text('FACTURA B', margin, y, { width: col, align: 'center' });
    lineH(16);

    const nroFormatted = `${String(factura.pto_vta).padStart(4, '0')}-${String(factura.nro_cbte).padStart(8, '0')}`;
    doc.font('Regular').fontSize(9).fillColor('#374151')
      .text(`N° ${nroFormatted}`, margin, y, { width: col, align: 'center' });
    lineH(11);
    doc.text(`Fecha: ${formatDate(factura.fecha_cbte)}`, margin, y, { width: col, align: 'center' });
    lineH(16);

    // ── Receptor ────────────────────────────────────────────────────────────────
    doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    lineH(8);

    doc.font('Regular').fontSize(8).fillColor('#4b5563')
      .text('Consumidor Final', margin, y, { width: col });
    lineH(16);

    // ── Importes ────────────────────────────────────────────────────────────────
    doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    lineH(8);

    const row = (label: string, value: string, bold = false) => {
      doc.font(bold ? 'Bold' : 'Regular').fontSize(9).fillColor('#374151')
        .text(label, margin, y, { width: col / 2 });
      doc.font(bold ? 'Bold' : 'Regular').fontSize(9).fillColor('#0f172a')
        .text(value, margin + col / 2, y, { width: col / 2, align: 'right' });
      y += 13;
    };

    row('Subtotal (sin IVA)', formatMoney(Number(factura.importe_neto)));
    row('IVA 21%',            formatMoney(Number(factura.importe_iva)));
    lineH(2);
    doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#d1d5db').lineWidth(0.5).stroke();
    lineH(4);
    row('TOTAL', formatMoney(Number(factura.importe_total)), true);
    lineH(8);

    // ── CAE ─────────────────────────────────────────────────────────────────────
    doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    lineH(8);

    doc.font('Regular').fontSize(7.5).fillColor('#4b5563')
      .text(`CAE: ${factura.cae}`, margin, y, { width: col });
    lineH(11);
    doc.text(`Vto. CAE: ${formatDate(factura.cae_vto)}`, margin, y, { width: col });
    lineH(14);

    // ── QR ──────────────────────────────────────────────────────────────────────
    if (factura.qr_data?.url) {
      doc.font('Regular').fontSize(7).fillColor('#6b7280')
        .text('Verificar en:', margin, y, { width: col, align: 'center' });
      lineH(10);
      doc.font('Regular').fontSize(6).fillColor('#3b82f6')
        .text(factura.qr_data.url, margin, y, { width: col, align: 'center', link: factura.qr_data.url });
      lineH(12);
    }

    // ── Ambiente homo ────────────────────────────────────────────────────────────
    if (factura.ambiente === 'homo') {
      lineH(4);
      doc.font('Bold').fontSize(7).fillColor('#dc2626')
        .text('⚠ COMPROBANTE DE PRUEBA — NO VÁLIDO', margin, y, { width: col, align: 'center' });
    }

    doc.end();
  });

  const pdfBuffer = Buffer.concat(chunks);
  const nroFormatted = `${String(factura.pto_vta).padStart(4, '0')}-${String(factura.nro_cbte).padStart(8, '0')}`;

  return new NextResponse(pdfBuffer as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type':        'application/pdf',
      'Content-Disposition': `inline; filename="factura-b-${nroFormatted}.pdf"`,
    },
  });
  } catch (err: any) {
    console.error('[PDF Factura] Error:', err?.message ?? err);
    return NextResponse.json({ error: err?.message ?? 'Error generando el PDF' }, { status: 500 });
  }
}
