// Modelo serializable que el cliente arma desde lo que ve en pantalla y envía al
// endpoint de PDF. No importa PDFKit ni nada de server: es seguro en el cliente.

export type ResumenPdfTone = 'default' | 'positive' | 'negative';

export type ResumenPdfKpi = {
  label: string;
  value: string;
  hint?: string;
  tone?: ResumenPdfTone;
};

export type ResumenPdfSection = {
  titulo: string;
  /** Encabezados de columna. La primera se alinea a la izquierda, el resto a la derecha. */
  columns: string[];
  /** Cada fila es un arreglo de celdas ya formateadas (misma longitud que columns). */
  rows: string[][];
  /** Pesos relativos de ancho por columna. Si se omite: primera col peso 2, resto peso 1. */
  columnWidths?: number[];
  /** Texto a mostrar cuando no hay filas. */
  emptyLabel?: string;
  /** Índices (base 0) de filas a resaltar en negrita, típico de renglones de totales. */
  strongRows?: number[];
};

export type ResumenPdfModel = {
  /** Título principal, ej. "Contabilidad — Reventa". */
  titulo: string;
  /** Subtítulo de contexto, ej. "Julio 2026" o "Filtro: ingresos". */
  periodo: string;
  kpis?: ResumenPdfKpi[];
  secciones: ResumenPdfSection[];
  /** Nombre sugerido del archivo (sin extensión). */
  filename: string;
  orientation?: 'portrait' | 'landscape';
};
