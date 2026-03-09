import PDFDocument from 'pdfkit/js/pdfkit.standalone.js';

type PdfDoc = InstanceType<typeof PDFDocument>;

export interface EmpleadoReportRow {
  empleado: string;
  totalGenerado: number;
  totalDescontado: number;
  arrastreOtrosPeriodos?: number;
  pendienteDescontar?: number;
  faltasConCert: number;
  faltasSinCert: number;
  art: number;
  presentismo: 'SI' | 'NO';
  llegadasTarde: number;
  feriados: number;
  vacaciones: number;
  vacacionesDetalle?: string;
}

export interface EmpleadoReportTotals {
  totalGenerado: number;
  totalDescontado: number;
  arrastreOtrosPeriodos?: number;
  pendienteDescontar?: number;
  faltasConCert: number;
  faltasSinCert: number;
  art: number;
  llegadasTarde: number;
  feriados: number;
  vacaciones: number;
}

export interface EmpleadoReportRecord {
  empleado: string;
  fecha: string;
  tipo: string;
  detalle: string;
  monto?: number | null;
}

const colors = {
  ink: '#0f172a',
  muted: '#475569',
  grid: '#dbe1ea',
  headerBg: '#f8fafc',
  totalBg: '#f1f5f9',
  presentismoSiBg: '#dcfce7',
  presentismoSiInk: '#166534',
  presentismoNoBg: '#fee2e2',
  presentismoNoInk: '#991b1b',
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

const drawCell = (doc: PdfDoc, x: number, y: number, w: number, h: number, opts: {
  text: string;
  align?: 'left' | 'right' | 'center';
  bold?: boolean;
  bg?: string | null;
  size?: number;
  textColor?: string;
}) => {
  if (opts.bg) {
    doc.save();
    doc.rect(x, y, w, h).fill(opts.bg);
    doc.restore();
  }
  doc.rect(x, y, w, h).stroke(colors.grid);
  doc
    .fillColor(opts.textColor ?? colors.ink)
    .font(opts.bold ? 'Helvetica-Bold' : 'Helvetica')
    .fontSize(opts.size ?? 9)
    .text(opts.text, x + 4, y + 6, { width: w - 8, align: opts.align ?? 'left', ellipsis: true });
};

export const generateEmpleadosPdf = (params: {
  period: string;
  generatedAt: string;
  rows: EmpleadoReportRow[];
  totals: EmpleadoReportTotals;
  records?: EmpleadoReportRecord[];
  reportKind?: 'general' | 'total_liquidacion';
}) =>
  new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 24, layout: 'landscape' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { period, generatedAt, rows, totals, records = [], reportKind = 'general' } = params;
    const isTotalLiquidacionReport = reportKind === 'total_liquidacion';

    doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(16).text(
      isTotalLiquidacionReport ? 'Reporte total de liquidacion de personal' : 'Reporte general de personal'
    );
    doc.moveDown(0.2);
    doc.fillColor(colors.muted).font('Helvetica').fontSize(9).text(`Periodo: ${period} | Generado: ${generatedAt} | ${rows.length} empleados`);

    const tableX = doc.page.margins.left;
    let y = doc.y + 10;
    const rowH = 28;
    const headers = isTotalLiquidacionReport
      ? [
          'Empleado',
          'Total a descontar',
          'A descontar de otros periodos',
          'Descontado acumulado',
          'Pendiente de descontar',
        ]
      : [
          'Empleados',
          'Total generado',
          'Total descontado',
          'Faltas con certificado',
          'Faltas sin certificado',
          'ART',
          'Llegadas tarde',
          'Feriados',
          'Vacaciones tomadas',
          'Presentismo',
        ];
    const widths = isTotalLiquidacionReport
      ? [244, 130, 160, 130, 130]
      : [142, 74, 76, 64, 64, 34, 48, 48, 145, 57];

    // header row
    let x = tableX;
    headers.forEach((h, idx) => {
      drawCell(doc, x, y, widths[idx], rowH, { text: h, bold: true, bg: colors.headerBg, size: 8 });
      x += widths[idx];
    });
    y += rowH;

    const ensureRoom = (neededRows: number) => {
      const neededHeight = neededRows * rowH;
      const bottomLimit = doc.page.height - doc.page.margins.bottom;
      if (y + neededHeight <= bottomLimit) return;
      doc.addPage({ size: 'A4', margin: 24, layout: 'landscape' });
      y = doc.page.margins.top;
      let hx = tableX;
      headers.forEach((h, idx) => {
        drawCell(doc, hx, y, widths[idx], rowH, { text: h, bold: true, bg: colors.headerBg, size: 8 });
        hx += widths[idx];
      });
      y += rowH;
    };

    rows.forEach((row) => {
      ensureRoom(2); // ensure row + totals always fit together near end
      const values = isTotalLiquidacionReport
        ? [
            row.empleado,
            formatCurrency(row.totalGenerado),
            formatCurrency(Number(row.arrastreOtrosPeriodos || 0)),
            formatCurrency(row.totalDescontado),
            formatCurrency(Number(row.pendienteDescontar || 0)),
          ]
        : [
            row.empleado,
            formatCurrency(row.totalGenerado),
            formatCurrency(row.totalDescontado),
            String(row.faltasConCert),
            String(row.faltasSinCert),
            String(row.art),
            String(row.llegadasTarde),
            String(row.feriados),
            row.vacacionesDetalle || String(row.vacaciones),
            row.presentismo,
          ];

      let cx = tableX;
      values.forEach((value, idx) => {
        const isPresentismo = idx === values.length - 1;
        const align = idx === 0 ? 'left' : isTotalLiquidacionReport ? 'right' : isPresentismo ? 'center' : 'right';
        const isVacaciones = !isTotalLiquidacionReport && idx === 8;
        const presentismoBg =
          !isTotalLiquidacionReport && isPresentismo && value === 'SI'
            ? colors.presentismoSiBg
            : !isTotalLiquidacionReport && isPresentismo && value === 'NO'
              ? colors.presentismoNoBg
              : null;
        const presentismoInk =
          !isTotalLiquidacionReport && isPresentismo && value === 'SI'
            ? colors.presentismoSiInk
            : !isTotalLiquidacionReport && isPresentismo && value === 'NO'
              ? colors.presentismoNoInk
              : undefined;
        drawCell(doc, cx, y, widths[idx], rowH, {
          text: value,
          align,
          bold: idx > 0,
          size: isVacaciones ? 8 : 9,
          bg: presentismoBg,
          textColor: presentismoInk,
        });
        cx += widths[idx];
      });
      y += rowH;
    });

    // totals row with light gray background
    ensureRoom(1);
    const totalValues = isTotalLiquidacionReport
      ? [
          'Total general',
          formatCurrency(totals.totalGenerado),
          formatCurrency(Number(totals.arrastreOtrosPeriodos || 0)),
          formatCurrency(totals.totalDescontado),
          formatCurrency(Number(totals.pendienteDescontar || 0)),
        ]
      : [
          'Total general',
          formatCurrency(totals.totalGenerado),
          formatCurrency(totals.totalDescontado),
          String(totals.faltasConCert),
          String(totals.faltasSinCert),
          String(totals.art),
          String(totals.llegadasTarde),
          String(totals.feriados),
          String(totals.vacaciones),
          '-',
        ];

    let tx = tableX;
    totalValues.forEach((value, idx) => {
      const align = idx === 0 ? 'left' : idx === totalValues.length - 1 ? 'center' : 'right';
      drawCell(doc, tx, y, widths[idx], rowH, { text: value, align, bold: true, bg: colors.totalBg });
      tx += widths[idx];
    });
    y += rowH;

    if (!isTotalLiquidacionReport && records.length > 0) {
      const detailsHeaders = ['Empleado', 'Fecha', 'Tipo', 'Detalle', 'Monto'];
      const detailsWidths = [170, 80, 120, 300, 90];
      const detailsRowH = 24;
      const detailsSectionGap = 14;

      const drawDetailsHeader = () => {
        let hx = tableX;
        detailsHeaders.forEach((h, idx) => {
          drawCell(doc, hx, y, detailsWidths[idx], detailsRowH, { text: h, bold: true, bg: colors.headerBg, size: 8 });
          hx += detailsWidths[idx];
        });
        y += detailsRowH;
      };

      const drawDetailsSectionHeader = () => {
        y += detailsSectionGap;
        doc.fillColor(colors.ink).font('Helvetica-Bold').fontSize(13).text('Registros del periodo', tableX, y);
        y = doc.y + 8;
        drawDetailsHeader();
      };

      const ensureDetailsRowRoom = (neededRows: number) => {
        const neededHeight = neededRows * detailsRowH;
        const bottomLimit = doc.page.height - doc.page.margins.bottom;
        if (y + neededHeight <= bottomLimit) return;
        doc.addPage({ size: 'A4', margin: 24, layout: 'landscape' });
        y = doc.page.margins.top;
        drawDetailsSectionHeader();
      };

      const sectionNeededHeight = detailsSectionGap + 22 + 8 + detailsRowH;
      const bottomLimit = doc.page.height - doc.page.margins.bottom;
      if (y + sectionNeededHeight > bottomLimit) {
        doc.addPage({ size: 'A4', margin: 24, layout: 'landscape' });
        y = doc.page.margins.top;
      }
      drawDetailsSectionHeader();

      records.forEach((record) => {
        ensureDetailsRowRoom(1);
        const values = [
          record.empleado,
          record.fecha,
          record.tipo,
          record.detalle || '-',
          record.monto == null ? '-' : formatCurrency(Number(record.monto || 0)),
        ];
        let rx = tableX;
        values.forEach((value, idx) => {
          drawCell(doc, rx, y, detailsWidths[idx], detailsRowH, {
            text: value,
            align: idx === values.length - 1 ? 'right' : 'left',
            bold: idx === values.length - 1 && value !== '-',
          });
          rx += detailsWidths[idx];
        });
        y += detailsRowH;
      });
    }

    doc.end();
  });
