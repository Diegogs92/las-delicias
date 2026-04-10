import PDFDocument from 'pdfkit/js/pdfkit.standalone.js';

type PdfDoc = InstanceType<typeof PDFDocument>;

export interface ReventaReportSummary {
  totalVendidoProductos: number;
  totalVendidoDinero: number;
  totalVendidoCadetesDinero: number;
  totalVendidoLocalDinero: number;
  ventasMenusuales: number;
  egresosTotales: number;
  mercaderiaEntregadaProductos: number;
  mercaderiaEntregadaDinero: number;
  mercaderiaEntregadaFanzolatoDinero: number;
  mercaderiaEntregadaCantinaDinero: number;
  mercaderiaDevueltaProductos: number;
  mercaderiaDevueltaDinero: number;
  mercaderiaDevueltaFanzolatoDinero: number;
}

export interface ReventaEgresoConcepto {
  concepto: string;
  total: number;
}

const colors = {
  ink: '#0f172a',
  muted: '#475569',
  grid: '#dbe1ea',
  headerBg: '#f8fafc',
  totalVendidoBg: '#dcfce7',
  totalVendidoInk: '#166534',
  egresosTotalesBg: '#fee2e2',
  egresosTotalesInk: '#991b1b',
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

const formatPercent = (ratio: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(ratio);

const drawCell = (
  doc: PdfDoc,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { text: string; align?: 'left' | 'right' | 'center'; bold?: boolean; bg?: string | null; size?: number; color?: string }
) => {
  if (opts.bg) {
    doc.save();
    doc.rect(x, y, w, h).fill(opts.bg);
    doc.restore();
  }
  doc.rect(x, y, w, h).stroke(colors.grid);
  doc
    .fillColor(opts.color ?? colors.ink)
    .font(opts.bold ? 'Helvetica-Bold' : 'Helvetica')
    .fontSize(opts.size ?? 9)
    .text(opts.text, x + 5, y + 7, { width: w - 10, align: opts.align ?? 'left', ellipsis: true });
};

export const generateReventaPdf = (params: {
  period: string;
  generatedAt: string;
  summary: ReventaReportSummary;
  egresosPorConcepto: ReventaEgresoConcepto[];
}) =>
  new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 28 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { period, generatedAt, summary, egresosPorConcepto } = params;
    const devueltoSobreEntregadoFanzolato =
      summary.mercaderiaEntregadaFanzolatoDinero > 0
        ? summary.mercaderiaDevueltaFanzolatoDinero / summary.mercaderiaEntregadaFanzolatoDinero
        : 0;

    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(16).text('Reporte de Reventa y egresos');
    doc.moveDown(0.2);
    doc.fillColor(colors.muted).font('Helvetica').fontSize(9).text(`Periodo: ${period} | Generado: ${generatedAt}`);

    let y = doc.y + 14;
    const x = doc.page.margins.left;
    const rowH = 28;
    const widths = [365, 130];

    const rows = [
      ['  - Entregado por cadetes', formatCurrency(summary.totalVendidoCadetesDinero)],
      ['  - Entregado en local', formatCurrency(summary.totalVendidoLocalDinero)],
      ['  - Clientes mensuales', formatCurrency(summary.ventasMenusuales ?? 0)],
      ['Total vendido', formatCurrency(summary.totalVendidoDinero + (summary.ventasMenusuales ?? 0))],
      ['  - Mercaderia entregada a Fanzolato', formatCurrency(summary.mercaderiaEntregadaFanzolatoDinero)],
      ['  - Mercaderia entregada a Cantina', formatCurrency(summary.mercaderiaEntregadaCantinaDinero)],
      ['Total mercaderia entregada', formatCurrency(summary.mercaderiaEntregadaDinero)],
      [
        `  - Mercaderia devuelta por Fanzolato (${formatPercent(devueltoSobreEntregadoFanzolato)})`,
        formatCurrency(summary.mercaderiaDevueltaFanzolatoDinero),
      ],
    ];

    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(12).text('Reventa', x, y - 18);
    drawCell(doc, x, y, widths[0], rowH, { text: 'Concepto', bold: true, bg: colors.headerBg });
    drawCell(doc, x + widths[0], y, widths[1], rowH, { text: 'Dinero', bold: true, bg: colors.headerBg, align: 'right' });
    y += rowH;

    rows.forEach((row) => {
      const isTotalVendido = row[0] === 'Total vendido';
      const isTotalMercaderiaEntregada = row[0] === 'Total mercaderia entregada';
      const isGreenRow = isTotalVendido || isTotalMercaderiaEntregada;
      const bg = isGreenRow ? colors.totalVendidoBg : undefined;
      const color = isGreenRow ? colors.totalVendidoInk : undefined;
      drawCell(doc, x, y, widths[0], rowH, { text: row[0], bold: true, bg, color });
      drawCell(doc, x + widths[0], y, widths[1], rowH, { text: row[1], align: 'right', bold: true, bg, color });
      y += rowH;
    });

    y += 18;
    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(12).text('Egresos', x, y);
    y += 10;

    const conceptWidths = [365, 130];
    drawCell(doc, x, y, conceptWidths[0], rowH, { text: 'Concepto', bold: true, bg: colors.headerBg });
    drawCell(doc, x + conceptWidths[0], y, conceptWidths[1], rowH, { text: 'Total', bold: true, bg: colors.headerBg, align: 'right' });
    y += rowH;

    if (egresosPorConcepto.length === 0) {
      drawCell(doc, x, y, conceptWidths[0] + conceptWidths[1], rowH, { text: 'Sin egresos en el periodo.', align: 'center' });
      y += rowH;
    } else {
      egresosPorConcepto.forEach((item) => {
        if (y + rowH > doc.page.height - doc.page.margins.bottom) {
          doc.addPage({ size: 'A4', margin: 28 });
          y = doc.page.margins.top;
          drawCell(doc, x, y, conceptWidths[0], rowH, { text: 'Concepto', bold: true, bg: colors.headerBg });
          drawCell(doc, x + conceptWidths[0], y, conceptWidths[1], rowH, { text: 'Total', bold: true, bg: colors.headerBg, align: 'right' });
          y += rowH;
        }
        drawCell(doc, x, y, conceptWidths[0], rowH, { text: item.concepto, bold: true });
        drawCell(doc, x + conceptWidths[0], y, conceptWidths[1], rowH, { text: formatCurrency(item.total), align: 'right', bold: true });
        y += rowH;
      });
    }
    if (y + rowH > doc.page.height - doc.page.margins.bottom) {
      doc.addPage({ size: 'A4', margin: 28 });
      y = doc.page.margins.top;
      drawCell(doc, x, y, conceptWidths[0], rowH, { text: 'Concepto', bold: true, bg: colors.headerBg });
      drawCell(doc, x + conceptWidths[0], y, conceptWidths[1], rowH, { text: 'Total', bold: true, bg: colors.headerBg, align: 'right' });
      y += rowH;
    }
    drawCell(doc, x, y, conceptWidths[0], rowH, {
      text: 'Egresos totales',
      bold: true,
      bg: colors.egresosTotalesBg,
      color: colors.egresosTotalesInk,
    });
    drawCell(doc, x + conceptWidths[0], y, conceptWidths[1], rowH, {
      text: formatCurrency(summary.egresosTotales),
      align: 'right',
      bold: true,
      bg: colors.egresosTotalesBg,
      color: colors.egresosTotalesInk,
    });

    doc.end();
  });
