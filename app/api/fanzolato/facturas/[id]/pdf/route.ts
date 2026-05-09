import { NextResponse } from 'next/server';
import PDFDocument from 'pdfkit/js/pdfkit.standalone.js';
import QRCode from 'qrcode';
import SVGtoPDF from 'svg-to-pdfkit';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const FONT_REGULAR = 'Helvetica';
const FONT_BOLD    = 'Helvetica-Bold';

const formatMoney = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }).format(n);

const formatDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

type Item = { nombre: string; cantidad: number; unidad: string; precio_unitario: number; subtotal: number };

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

    // Traer items de la operación
    let items: Item[] = [];
    if (factura.operacion_id) {
      const { data: op } = await (db as any)
        .from('fanzolato_operaciones')
        .select('producto_nombre, cantidad, importe, items')
        .eq('id', factura.operacion_id)
        .single();

      if (op) {
        if (Array.isArray(op.items) && op.items.length > 0) {
          items = op.items as Item[];
        } else if (op.producto_nombre) {
          items = [{
            nombre:          op.producto_nombre,
            cantidad:        op.cantidad ?? 1,
            unidad:          'u',
            precio_unitario: Number(op.importe) / (op.cantidad ?? 1),
            subtotal:        Number(op.importe),
          }];
        }
      }
    }

    // Generar QR (SVG) antes de calcular la altura
    let qrSvg: string | null = null;
    if (factura.qr_data?.url) {
      qrSvg = await QRCode.toString(factura.qr_data.url, {
        type: 'svg',
        width: 120,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
    }

    // Altura dinámica: base fija + 14pt por ítem + espacio QR si aplica
    const alturaBase  = 310;
    const alturaItems = Math.max(items.length, 1) * 14;
    const alturaQr    = qrSvg ? 90 : 0;
    const altura      = alturaBase + alturaItems + alturaQr;

    const doc = new PDFDocument({ size: [226, altura], margin: 0, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    await new Promise<void>((resolve, reject) => {
      doc.on('end', resolve);
      doc.on('error', reject);

      const W      = 226;
      const margin = 12;
      const col    = W - margin * 2;
      let y        = 12;
      const lineH  = (h: number) => { y += h; };

      // ── Encabezado ───────────────────────────────────────────────────────────
      doc.font(FONT_BOLD).fontSize(11).fillColor('#0f172a')
        .text('PANIFICACIÓN LAS DELICIAS SRL', margin, y, { width: col, align: 'center' });
      lineH(14);

      doc.font(FONT_REGULAR).fontSize(8).fillColor('#4b5563')
        .text('CUIT: 30-71571363-9', margin, y, { width: col, align: 'center' });
      lineH(11);
      doc.text('IVA - Responsable Inscripto', margin, y, { width: col, align: 'center' });
      lineH(11);
      doc.text('Inicio de actividades: 17/03/2017', margin, y, { width: col, align: 'center' });
      lineH(11);
      doc.text('Fanzolato S/N esq. N. Avellaneda', margin, y, { width: col, align: 'center' });
      lineH(11);
      doc.text('Yerba Buena, Tucumán', margin, y, { width: col, align: 'center' });
      lineH(14);

      // ── Tipo comprobante ─────────────────────────────────────────────────────
      doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
      lineH(8);

      doc.font(FONT_BOLD).fontSize(13).fillColor('#0f172a')
        .text('FACTURA B', margin, y, { width: col, align: 'center' });
      lineH(16);

      const nroFormatted = `${String(factura.pto_vta).padStart(4, '0')}-${String(factura.nro_cbte).padStart(8, '0')}`;
      doc.font(FONT_REGULAR).fontSize(9).fillColor('#374151')
        .text(`N° ${nroFormatted}`, margin, y, { width: col, align: 'center' });
      lineH(11);
      doc.text(`Fecha: ${formatDate(factura.fecha_cbte)}`, margin, y, { width: col, align: 'center' });
      lineH(14);

      // ── Receptor ─────────────────────────────────────────────────────────────
      doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
      lineH(8);

      doc.font(FONT_REGULAR).fontSize(8).fillColor('#4b5563')
        .text('Consumidor Final', margin, y, { width: col, align: 'center' });
      lineH(14);

      // ── Productos ────────────────────────────────────────────────────────────
      doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
      lineH(7);

      doc.font(FONT_BOLD).fontSize(7.5).fillColor('#6b7280')
        .text('Descripción', margin, y, { width: col * 0.45 });
      doc.text('Cant.', margin + col * 0.45, y, { width: col * 0.15, align: 'right' });
      doc.text('P.Unit.', margin + col * 0.60, y, { width: col * 0.20, align: 'right' });
      doc.text('Subtotal', margin + col * 0.80, y, { width: col * 0.20, align: 'right' });
      lineH(10);

      doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.3).stroke();
      lineH(5);

      if (items.length > 0) {
        for (const item of items) {
          doc.font(FONT_REGULAR).fontSize(7.5).fillColor('#374151')
            .text(item.nombre, margin, y, { width: col * 0.45, ellipsis: true });
          doc.text(String(item.cantidad), margin + col * 0.45, y, { width: col * 0.15, align: 'right' });
          doc.text(formatMoney(item.precio_unitario), margin + col * 0.60, y, { width: col * 0.20, align: 'right' });
          doc.text(formatMoney(item.subtotal), margin + col * 0.80, y, { width: col * 0.20, align: 'right' });
          lineH(14);
        }
      } else {
        doc.font(FONT_REGULAR).fontSize(7.5).fillColor('#374151')
          .text('Varios', margin, y, { width: col * 0.45 });
        doc.text(formatMoney(Number(factura.importe_total)), margin + col * 0.80, y, { width: col * 0.20, align: 'right' });
        lineH(14);
      }

      // ── Total ────────────────────────────────────────────────────────────────
      doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#d1d5db').lineWidth(0.5).stroke();
      lineH(6);

      doc.font(FONT_BOLD).fontSize(11).fillColor('#0f172a')
        .text('TOTAL', margin, y, { width: col / 2 });
      doc.text(formatMoney(Number(factura.importe_total)), margin + col / 2, y, { width: col / 2, align: 'right' });
      lineH(16);

      // ── CAE ──────────────────────────────────────────────────────────────────
      doc.moveTo(margin, y).lineTo(W - margin, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
      lineH(8);

      doc.font(FONT_REGULAR).fontSize(7.5).fillColor('#4b5563')
        .text(`CAE: ${factura.cae}`, margin, y, { width: col });
      lineH(11);
      doc.text(`Vto. CAE: ${formatDate(factura.cae_vto)}`, margin, y, { width: col });
      lineH(14);

      // ── QR ───────────────────────────────────────────────────────────────────
      if (qrSvg) {
        doc.font(FONT_REGULAR).fontSize(7).fillColor('#6b7280')
          .text('Verificar en AFIP:', margin, y, { width: col, align: 'center' });
        lineH(10);
        const qrSize = 70;
        const qrX = (W - qrSize) / 2;
        SVGtoPDF(doc, qrSvg, qrX, y, { width: qrSize, height: qrSize, assumePt: false });
        lineH(qrSize + 6);
      }

      // ── Homo ─────────────────────────────────────────────────────────────────
      if (factura.ambiente === 'homo') {
        lineH(4);
        doc.font(FONT_BOLD).fontSize(7).fillColor('#dc2626')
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
