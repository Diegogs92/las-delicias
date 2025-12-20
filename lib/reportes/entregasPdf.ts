import PDFDocument from 'pdfkit/js/pdfkit.standalone.js';
import type { EntregasReport, PedidoEntrega } from './entregas';
import { normalizeHoraRetiro } from '@/lib/pedidos/turnos';

type PdfDoc = InstanceType<typeof PDFDocument>;

const colors = {
  ink: '#0f172a',
  accent: '#d97706',
  muted: '#4b5563',
  grid: '#e5e7eb',
};

const formatNumber = (value: number) => new Intl.NumberFormat('es-AR').format(value);
const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

const formatTurno = (value: string | null) => {
  if (!value) return '-';
  const normalized = normalizeHoraRetiro(value);
  const upper = normalized.toUpperCase();

  if (upper.startsWith('09:00')) return 'MAÑANA';
  if (upper.startsWith('12:00')) return 'MEDIODIA';
  if (upper.startsWith('18:00')) return 'TARDE';

  if (upper.includes('MANANA') || upper.includes('MAÑANA')) return 'MAÑANA';
  if (upper.includes('MEDIO')) return 'MEDIODIA';
  if (upper.includes('TARDE')) return 'TARDE';

  return upper;
};

const drawSummaryCard = (
  doc: PdfDoc,
  opts: { x: number; y: number; title: string; value: string; caption?: string; width?: number }
) => {
  const { x, y, title, value, caption, width = 240 } = opts;
  const height = 62;

  doc.save();
  doc.roundedRect(x, y, width, height, 10).fillOpacity(0.08).fill(colors.accent).stroke(colors.grid);
  doc.fillOpacity(1);
  doc.fillColor(colors.muted).font('Helvetica-Bold').fontSize(9).text(title.toUpperCase(), x + 12, y + 10);
  doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(18).text(value, x + 12, y + 28);
  if (caption) {
    doc.fillColor(colors.muted).font('Helvetica').fontSize(9).text(caption, x + 12, y + 46);
  }
  doc.restore();
};

const drawTableSection = (doc: PdfDoc, opts: { title: string; rows: PedidoEntrega[] }) => {
  const { title, rows } = opts;
  const startX = doc.page.margins.left;
  const tableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const headers = ['Pedido', 'Cliente', 'Turno', 'Estado pago', 'Saldo restante'];
  const colWidths = [80, tableWidth - 80 - 90 - 120 - 110, 90, 120, 110];
  const lineHeight = 16;

  const renderHeader = (startY: number) => {
    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(12).text(title, startX, startY);
    let cursorY = startY + 18;
    doc.fillColor(colors.muted).font('Helvetica').fontSize(8);
    let cursorX = startX;
    headers.forEach((header, idx) => {
      doc.text(header.toUpperCase(), cursorX, cursorY, { width: colWidths[idx] });
      cursorX += colWidths[idx];
    });
    return cursorY + lineHeight;
  };

  const bottomLimit = () => doc.page.height - doc.page.margins.bottom;

  doc.save();
  let cursorY = renderHeader(doc.y);
  doc.font('Helvetica').fillColor(colors.ink).fontSize(9);

  if (rows.length === 0) {
    doc.fillColor(colors.muted).font('Helvetica-Oblique').text('Sin pedidos', startX, cursorY);
    doc.restore();
    doc.moveDown(2);
    return;
  }

  rows.forEach((row) => {
    if (cursorY + lineHeight > bottomLimit()) {
      doc.addPage();
      cursorY = renderHeader(doc.page.margins.top);
      doc.font('Helvetica').fillColor(colors.ink).fontSize(9);
    }

    let cursorX = startX;
    const saldoRestante = Math.max(Number(row.total ?? 0) - Number(row.sena ?? 0), 0);
    const muestraSaldo = !row.saldoRestantePagado && row.estadoPago !== 'Pagado totalmente';
    const values = [
      row.codigo,
      row.cliente,
      formatTurno(row.horaRetiro),
      row.estadoPago || '-',
      muestraSaldo ? formatCurrency(saldoRestante) : '-',
    ];
    values.forEach((value, idx) => {
      doc.text(String(value ?? ''), cursorX, cursorY, { width: colWidths[idx], ellipsis: true });
      cursorX += colWidths[idx];
    });

    cursorY += lineHeight;
  });

  doc.restore();
  doc.moveDown(1.5);
};

export const generateEntregasPdf = (report: EntregasReport) =>
  new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 32, layout: 'portrait' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica');

    doc.save();
    doc.fillColor(colors.accent).font('Helvetica-Bold').fontSize(24).text('Las Delicias', { align: 'left' });
    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(18).text('Reporte diario de entregas', {
      align: 'left',
    });
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(10).fillColor(colors.muted).text(`Fecha de entrega: ${report.date}`);
    doc.restore();
    doc.moveDown(1);

    const summaryY = doc.y;
    const summaryX = doc.x;
    drawSummaryCard(doc, {
      x: summaryX,
      y: summaryY,
      title: 'Pedidos a entregar',
      value: formatNumber(report.totalPedidos),
      caption: 'Total del día',
    });
    drawSummaryCard(doc, {
      x: summaryX + 270,
      y: summaryY,
      title: 'Pedidos con seña',
      value: formatNumber(report.pedidosSenados.length),
      caption: 'Con seña registrada',
    });
    drawSummaryCard(doc, {
      x: summaryX,
      y: summaryY + 80,
      title: 'Pagados completamente',
      value: formatNumber(report.pedidosPagados.length),
      caption: 'Saldo al día',
    });

    doc.moveDown(6);
    drawTableSection(doc, {
      title: `Pedidos con seña (${formatNumber(report.pedidosSenados.length)})`,
      rows: report.pedidosSenados,
    });
    drawTableSection(doc, {
      title: `Pedidos pagados completamente (${formatNumber(report.pedidosPagados.length)})`,
      rows: report.pedidosPagados,
    });

    doc.end();
  });
