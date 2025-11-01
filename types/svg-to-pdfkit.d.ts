declare module 'svg-to-pdfkit' {
  import type PDFDocument from 'pdfkit';

  type SvgToPdfOptions = {
    assumePt?: boolean;
    continue?: boolean;
    width?: number;
    height?: number;
  } & Record<string, unknown>;

  export default function svgToPdf(
    doc: PDFDocument,
    svg: string,
    x: number,
    y: number,
    options?: SvgToPdfOptions
  ): PDFDocument;
}