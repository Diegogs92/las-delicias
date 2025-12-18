import PDFDocument from 'pdfkit/js/pdfkit.standalone.js';
import type { Movimiento } from './movimientos';

type BarItem = { label: string; value: number };
type PdfDoc = InstanceType<typeof PDFDocument>;

const colors = {
  ink: '#0f172a',
  accent: '#d97706',
  muted: '#4b5563',
  grid: '#e5e7eb',
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

const formatNumber = (value: number) => new Intl.NumberFormat('es-AR').format(value);

const formatTipo = (tipo: string) => (tipo === 'Sena' ? 'Señas' : tipo);

const summarize = (rows: Movimiento[]) => {
  const totalIngresos = rows.reduce((sum, row) => sum + Number(row.monto ?? 0), 0);
  const totalSena = rows.filter((row) => row.tipo === 'Sena').reduce((sum, row) => sum + Number(row.monto ?? 0), 0);
  const totalSaldo = rows.filter((row) => row.tipo === 'Saldo').reduce((sum, row) => sum + Number(row.monto ?? 0), 0);
  const pedidosUnicos = new Set(rows.map((row) => row.pedido)).size;

  const mediosMap = new Map<string, number>();
  const tiposMap = new Map<string, number>();

  rows.forEach((row) => {
    const medio = row.medio || 'Sin medio';
    mediosMap.set(medio, (mediosMap.get(medio) ?? 0) + Number(row.monto ?? 0));
    tiposMap.set(row.tipo, (tiposMap.get(row.tipo) ?? 0) + Number(row.monto ?? 0));
  });

  const toSortedItems = (map: Map<string, number>): BarItem[] =>
    Array.from(map.entries())
      .map(([label, value]) => ({ label: formatTipo(label), value }))
      .sort((a, b) => b.value - a.value);

  return {
    totalIngresos,
    totalSena,
    totalSaldo,
    pedidosUnicos,
    medios: toSortedItems(mediosMap),
    tipos: toSortedItems(tiposMap),
  };
};

const drawSummaryCard = (
  doc: PdfDoc,
  opts: { x: number; y: number; title: string; value: string; caption?: string; width?: number }
) => {
  const { x, y, title, value, caption, width = 240 } = opts;
  const height = 70;

  doc.save();
  doc.roundedRect(x, y, width, height, 10).fillOpacity(0.08).fill(colors.accent).stroke(colors.grid);
  doc.fillOpacity(1);
  doc.fillColor(colors.muted).font('Helvetica-Bold').fontSize(9).text(title.toUpperCase(), x + 12, y + 10);
  doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(18).text(value, x + 12, y + 28);
  if (caption) {
    doc.fillColor(colors.muted).font('Helvetica').fontSize(9).text(caption, x + 12, y + 48);
  }
  doc.restore();
};

const drawBarChart = (
  doc: PdfDoc,
  opts: { x: number; y: number; width: number; height: number; title: string; data: BarItem[] }
) => {
  const { x, y, width, height, title, data } = opts;
  const top = y + 18;
  const padding = 8;
  const usableHeight = height - 28;
  const barGap = 8;
  const barHeight = data.length > 0 ? (usableHeight - barGap * (data.length - 1)) / data.length : 0;
  const maxValue = Math.max(...data.map((d) => d.value), 1);

  doc.save();
  doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(12).text(title, x, y, { width });

  data.forEach((item, idx) => {
    const barY = top + idx * (barHeight + barGap);
    const barWidth = Math.max((item.value / maxValue) * (width - padding * 2), 3);
    doc.roundedRect(x + padding, barY, barWidth, barHeight, 4).fillOpacity(0.15).fill(colors.accent);
    doc.fillOpacity(1);
    doc.fillColor(colors.ink).font('Helvetica').fontSize(9).text(item.label, x + padding + 4, barY + 3, {
      width: width - padding * 2,
      ellipsis: true,
    });
    doc.fillColor(colors.muted)
      .font('Helvetica')
      .fontSize(8)
      .text(formatCurrency(item.value), x + padding + 4, barY + barHeight - 12, {
        width: width - padding * 2,
        ellipsis: true,
      });
  });

  doc.restore();
};

const drawTable = (doc: PdfDoc, opts: { x: number; y: number; width: number; rows: Movimiento[] }) => {
  const { x, y, width, rows } = opts;
  const headers = ['Tipo', 'Pedido', 'Cliente', 'Monto', 'Medio'];
  const colWidths = [60, 80, 200, 80, 110];
  const lineHeight = 16;

  const renderHeader = (startY: number) => {
    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(12).text('Detalle de movimientos', x, startY);

    let cursorY = startY + 18;
    doc.fillColor(colors.muted).font('Helvetica').fontSize(8);
    let cursorX = x;
    headers.forEach((header, idx) => {
      doc.text(header.toUpperCase(), cursorX, cursorY, { width: colWidths[idx] });
      cursorX += colWidths[idx];
    });

    return cursorY + lineHeight;
  };

  const bottomLimit = () => doc.page.height - doc.page.margins.bottom;

  doc.save();
  let cursorY = renderHeader(y);
  doc.font('Helvetica').fillColor(colors.ink).fontSize(9);

  rows.forEach((row) => {
    if (cursorY + lineHeight > bottomLimit()) {
      doc.addPage();
      cursorY = renderHeader(doc.page.margins.top);
      doc.font('Helvetica').fillColor(colors.ink).fontSize(9);
    }

    let cursorX = x;
    const values = [
      formatTipo(row.tipo),
      row.pedido,
      row.cliente,
      formatCurrency(Number(row.monto ?? 0)),
      row.medio,
    ];

    values.forEach((value, idx) => {
      doc.text(String(value ?? ''), cursorX, cursorY, { width: colWidths[idx], ellipsis: true });
      cursorX += colWidths[idx];
    });

    cursorY += lineHeight;
  });

  doc.restore();
};

export const generateMovimientosPdf = (date: string, rows: Movimiento[]) =>
  new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 32, layout: 'portrait' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica');

    const { totalIngresos, totalSena, totalSaldo, pedidosUnicos, medios, tipos } = summarize(rows);

    // Portada y resumen
    doc.save();
    doc.fillColor(colors.accent).font('Helvetica-Bold').fontSize(24).text('Las Delicias', { align: 'left' });
    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(18).text('Reporte diario de movimientos', {
      align: 'left',
    });
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(10).fillColor(colors.muted).text(`Generado para: ${date}`);
    doc.restore();
    doc.moveDown(1);

    const summaryY = doc.y;
    const summaryX = doc.x;
    drawSummaryCard(doc, {
      x: summaryX,
      y: summaryY,
      title: 'Ingresos totales',
      value: formatCurrency(totalIngresos),
      caption: 'Señas + saldos cobrados',
    });
    drawSummaryCard(doc, {
      x: summaryX + 270,
      y: summaryY,
      title: 'Señas cobradas',
      value: formatCurrency(totalSena),
      caption: `${formatNumber(rows.filter((r) => r.tipo === 'Sena').length)} movimientos`,
    });
    drawSummaryCard(doc, {
      x: summaryX,
      y: summaryY + 88,
      title: 'Saldos cobrados',
      value: formatCurrency(totalSaldo),
      caption: `${formatNumber(rows.filter((r) => r.tipo === 'Saldo').length)} movimientos`,
    });
    drawSummaryCard(doc, {
      x: summaryX + 270,
      y: summaryY + 88,
      title: 'Pedidos alcanzados',
      value: formatNumber(pedidosUnicos),
      caption: 'Únicos por código',
    });

    doc.moveDown(7);
    const chartTop = doc.y;
    drawBarChart(doc, {
      x: summaryX,
      y: chartTop,
      width: 260,
      height: 170,
      title: 'Ingresos por tipo',
      data: tipos.length ? tipos : [{ label: 'Sin datos', value: 0 }],
    });

    drawBarChart(doc, {
      x: summaryX + 280,
      y: chartTop,
      width: 260,
      height: 170,
      title: 'Medios de pago (ARS)',
      data: medios.length ? medios.slice(0, 6) : [{ label: 'Sin datos', value: 0 }],
    });

    // Página dedicada al detalle de movimientos
    doc.addPage();
    const tableStartX = doc.page.margins.left;
    const tableStartY = doc.y;
    const tableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    drawTable(doc, { x: tableStartX, y: tableStartY, width: tableWidth, rows });

    doc.end();
  });
