import PDFDocument from 'pdfkit/js/pdfkit.standalone.js';
import type { ResumenPdfKpi, ResumenPdfModel, ResumenPdfSection } from './resumenPdfModel';
import { formatearInstanteAR } from '@/lib/fechas';

type PdfDoc = InstanceType<typeof PDFDocument>;

const colors = {
  ink: '#0f172a',
  accent: '#d97706',
  muted: '#4b5563',
  grid: '#e5e7eb',
  positive: '#047857',
  negative: '#be123c',
};

const toneColor = (tone: ResumenPdfKpi['tone']) =>
  tone === 'positive' ? colors.positive : tone === 'negative' ? colors.negative : colors.ink;

const usableWidth = (doc: PdfDoc) => doc.page.width - doc.page.margins.left - doc.page.margins.right;
const bottomLimit = (doc: PdfDoc) => doc.page.height - doc.page.margins.bottom;

/**
 * Trunca el texto con "…" para que entre en maxWidth con la fuente/tamaño actual.
 * PDFKit ignora lineBreak:false en algunos casos, así que lo resolvemos en JS.
 */
const fitText = (doc: PdfDoc, text: string, maxWidth: number): string => {
  if (maxWidth <= 0 || doc.widthOfString(text) <= maxWidth) return text;
  const ell = '…';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (doc.widthOfString(text.slice(0, mid) + ell) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo).trimEnd() + ell;
};

const drawKpiCard = (
  doc: PdfDoc,
  opts: { x: number; y: number; width: number; kpi: ResumenPdfKpi }
) => {
  const { x, y, width, kpi } = opts;
  const height = 62;

  const innerWidth = width - 20;

  doc.save();
  doc.roundedRect(x, y, width, height, 8).fillOpacity(0.07).fill(colors.accent).stroke(colors.grid);
  doc.fillOpacity(1);

  doc.fillColor(colors.muted).font('Helvetica-Bold').fontSize(8);
  doc.text(fitText(doc, kpi.label.toUpperCase(), innerWidth), x + 10, y + 9, { lineBreak: false });

  // El valor busca entrar completo achicando la fuente (15 → 10) antes de truncar.
  doc.fillColor(toneColor(kpi.tone)).font('Helvetica-Bold');
  let valueSize = 15;
  doc.fontSize(valueSize);
  while (valueSize > 10 && doc.widthOfString(kpi.value) > innerWidth) {
    valueSize -= 1;
    doc.fontSize(valueSize);
  }
  doc.text(fitText(doc, kpi.value, innerWidth), x + 10, y + 24 + (15 - valueSize) / 2, { lineBreak: false });

  if (kpi.hint) {
    doc.fillColor(colors.muted).font('Helvetica').fontSize(8);
    doc.text(fitText(doc, kpi.hint, innerWidth), x + 10, y + 44, { lineBreak: false });
  }
  doc.restore();
};

const drawKpiGrid = (doc: PdfDoc, kpis: ResumenPdfKpi[]) => {
  if (kpis.length === 0) return;
  const width = usableWidth(doc);
  const perRow = kpis.length >= 4 ? 4 : kpis.length >= 2 ? Math.min(kpis.length, 3) : 1;
  const gap = 10;
  const cardWidth = (width - gap * (perRow - 1)) / perRow;
  const cardHeight = 62;
  const x0 = doc.page.margins.left;
  let y = doc.y;

  kpis.forEach((kpi, idx) => {
    const col = idx % perRow;
    if (col === 0 && idx > 0) y += cardHeight + gap;
    if (col === 0 && y + cardHeight > bottomLimit(doc)) {
      doc.addPage();
      y = doc.y;
    }
    drawKpiCard(doc, { x: x0 + col * (cardWidth + gap), y, width: cardWidth, kpi });
  });

  doc.y = y + cardHeight;
};

const computeColWidths = (section: ResumenPdfSection, total: number): number[] => {
  const count = section.columns.length;
  const weights =
    section.columnWidths && section.columnWidths.length === count
      ? section.columnWidths
      : Array.from({ length: count }, (_, i) => (i === 0 ? 2 : 1));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => (w / sum) * total);
};

const drawSection = (doc: PdfDoc, section: ResumenPdfSection) => {
  const x0 = doc.page.margins.left;
  const width = usableWidth(doc);
  const colWidths = computeColWidths(section, width);
  const lineHeight = 16;

  const cellX = (idx: number) => x0 + colWidths.slice(0, idx).reduce((a, b) => a + b, 0);

  const renderHeader = (startY: number) => {
    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(12).text(section.titulo, x0, startY, { width });
    let cursorY = startY + 18;
    doc.fillColor(colors.muted).font('Helvetica-Bold').fontSize(8);
    section.columns.forEach((col, idx) => {
      doc.text(col.toUpperCase(), cellX(idx), cursorY, {
        width: colWidths[idx] - 4,
        align: idx === 0 ? 'left' : 'right',
      });
    });
    cursorY += 6;
    doc
      .moveTo(x0, cursorY + 8)
      .lineTo(x0 + width, cursorY + 8)
      .strokeColor(colors.grid)
      .stroke();
    return cursorY + lineHeight;
  };

  doc.save();
  // Espacio para al menos el encabezado + una fila.
  if (doc.y + 18 + lineHeight * 2 > bottomLimit(doc)) doc.addPage();
  let cursorY = renderHeader(doc.y);

  if (section.rows.length === 0) {
    doc
      .font('Helvetica')
      .fillColor(colors.muted)
      .fontSize(9)
      .text(section.emptyLabel ?? 'Sin datos en el período.', x0, cursorY, { width, align: 'center' });
    cursorY += lineHeight;
  } else {
    const strongSet = new Set(section.strongRows ?? []);
    const cellPadV = 5;
    section.rows.forEach((row, rowIdx) => {
      const strong = strongSet.has(rowIdx);
      doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fillColor(colors.ink).fontSize(9);
      // Altura real de la fila: la celda que más líneas ocupe manda.
      const rowHeight =
        Math.max(
          lineHeight - cellPadV,
          ...section.columns.map((_, idx) =>
            doc.heightOfString(String(row[idx] ?? ''), { width: colWidths[idx] - 4 })
          )
        ) + cellPadV;
      if (cursorY + rowHeight > bottomLimit(doc)) {
        doc.addPage();
        cursorY = renderHeader(doc.page.margins.top);
        doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fillColor(colors.ink).fontSize(9);
      }
      section.columns.forEach((_, idx) => {
        doc.text(String(row[idx] ?? ''), cellX(idx), cursorY, {
          width: colWidths[idx] - 4,
          align: idx === 0 ? 'left' : 'right',
        });
      });
      cursorY += rowHeight;
    });
  }

  doc.restore();
  doc.y = cursorY + 12;
};

export const generateResumenPdf = (model: ResumenPdfModel) =>
  new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 32, layout: model.orientation ?? 'portrait' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica');

    // Encabezado
    doc.fillColor(colors.accent).font('Helvetica-Bold').fontSize(22).text('Las Delicias');
    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(16).text(model.titulo);
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(10).fillColor(colors.muted).text(model.periodo);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(colors.muted)
      .text(`Generado: ${formatearInstanteAR(new Date())}`);
    doc.moveDown(1);

    if (model.kpis && model.kpis.length > 0) {
      drawKpiGrid(doc, model.kpis);
      doc.moveDown(1);
    }

    model.secciones.forEach((section) => drawSection(doc, section));

    doc.end();
  });
