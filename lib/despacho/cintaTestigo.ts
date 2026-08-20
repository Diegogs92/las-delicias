/**
 * Parseo de los reportes XML del controlador fiscal.
 *
 * Dos formatos distintos salen del mismo equipo:
 *  - Cinta Testigo Digital: el detalle ticket por ticket de un periodo.
 *  - Auditoria: los cierres Z, con los totales que la AFIP considera oficiales.
 *
 * Se parsea con indexOf + regex chica por bloque y no con DOMParser: la cinta
 * de un mes son 28 MB y 21.000 comprobantes, y armar el arbol completo en
 * memoria del navegador es tirar el equipo del local a la basura.
 */

export interface ItemDespacho {
  codigo: string;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  porcentajeIva: number;
  importeIva: number;
  importe: number;
}

export interface TicketDespacho {
  tipoComprobante: number;
  numero: number;
  fechaHora: string;
  importeTotal: number;
  anulado: boolean;
  codigoFormaPago: number | null;
  formaPago: string | null;
  cajero: string | null;
  ivaTotal: number;
  items: ItemDespacho[];
}

export interface CintaTestigo {
  cuit: string;
  puntoVenta: number;
  numeroSerie: string;
  fechaDesde: string;
  fechaHasta: string;
  codigoTipoInfRep: number | null;
  tickets: TicketDespacho[];
}

export interface CierreZ {
  numeroZ: number;
  fechaHora: string;
  fecha: string;
  cantidadComprobantes: number;
  totalGravado: number;
  totalNoGravado: number;
  totalExento: number;
  importeTotal: number;
  cantidadBloqueos: number;
}

export interface Auditoria {
  puntoVenta: number;
  cierres: CierreZ[];
}

const ENTIDADES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

function desescapar(texto: string): string {
  if (!texto.includes('&')) return texto;
  return texto.replace(/&(?:amp|lt|gt|quot|apos);/g, (e) => ENTIDADES[e]);
}

function tag(xml: string, nombre: string): string | null {
  const abre = `<${nombre}>`;
  const i = xml.indexOf(abre);
  if (i === -1) return null;
  const j = xml.indexOf(`</${nombre}>`, i);
  if (j === -1) return null;
  return desescapar(xml.slice(i + abre.length, j));
}

function num(xml: string, nombre: string): number {
  const valor = tag(xml, nombre);
  if (valor === null) return 0;
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

/** Recorre cada bloque <nombre>...</nombre> sin cortar el string entero. */
function* bloques(xml: string, nombre: string, desde = 0, hasta = xml.length) {
  const abre = `<${nombre}>`;
  const cierra = `</${nombre}>`;
  let pos = desde;
  while (pos < hasta) {
    const i = xml.indexOf(abre, pos);
    if (i === -1 || i >= hasta) return;
    const j = xml.indexOf(cierra, i);
    if (j === -1 || j >= hasta) return;
    yield xml.slice(i + abre.length, j);
    pos = j + cierra.length;
  }
}

/**
 * El cajero no tiene campo propio: la registradora lo imprime como ultima
 * linea del texto de transparencia fiscal, alineado a la derecha.
 */
function extraerCajero(textoLibre3: string | null): string | null {
  if (!textoLibre3) return null;
  const lineas = textoLibre3
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const ultima = lineas[lineas.length - 1];
  return ultima && /^[A-Z0-9 ._-]{1,20}$/i.test(ultima) ? ultima : null;
}

function parsearItem(xml: string): ItemDespacho {
  return {
    codigo: tag(xml, 'codigo') ?? '',
    descripcion: tag(xml, 'descripcion') ?? '',
    cantidad: num(xml, 'cantidad'),
    precioUnitario: num(xml, 'precioUnitario'),
    porcentajeIva: num(xml, 'porcentajeIVA'),
    importeIva: num(xml, 'importeIVA'),
    importe: num(xml, 'importeItem'),
  };
}

function parsearTicket(xml: string, tipoComprobante: number): TicketDespacho {
  const anulado = (tag(xml, 'anulado') ?? '').toUpperCase() === 'S';

  const items: ItemDespacho[] = [];
  const iItems = xml.indexOf('<arrayItems>');
  if (iItems !== -1) {
    for (const item of bloques(xml, 'item', iItems, xml.indexOf('</arrayItems>', iItems))) {
      items.push(parsearItem(item));
    }
  }

  let ivaTotal = 0;
  const iIva = xml.indexOf('<arraySubtotalesIVA>');
  if (iIva !== -1) {
    const fin = xml.indexOf('</arraySubtotalesIVA>', iIva);
    for (const sub of bloques(xml, 'subtotalIVA', iIva, fin)) ivaTotal += num(sub, 'importe');
  }

  const iPago = xml.indexOf('<arrayFormasPago>');
  const primerPago =
    iPago === -1
      ? null
      : (bloques(xml, 'formaPago', iPago, xml.indexOf('</arrayFormasPago>', iPago)).next().value ??
        null);

  return {
    tipoComprobante,
    numero: num(xml, 'numeroComprobante'),
    fechaHora: tag(xml, 'fechaHoraEmision') ?? '',
    importeTotal: num(xml, 'importeTotal'),
    anulado,
    codigoFormaPago: primerPago ? num(primerPago, 'codigoFormaPago') : null,
    formaPago: primerPago ? tag(primerPago, 'textoLibre') : null,
    cajero: extraerCajero(tag(xml, 'textoLibre3')),
    ivaTotal: Math.round(ivaTotal * 100) / 100,
    items,
  };
}

export function parsearCintaTestigo(xml: string): CintaTestigo {
  if (!xml.includes('cintaTestigoDigital')) {
    throw new Error('El archivo no es una cinta testigo digital del controlador fiscal.');
  }

  const tickets: TicketDespacho[] = [];
  for (const grupo of bloques(xml, 'grupoComprobantes')) {
    const tipo = num(grupo, 'codigoTipoComprobante');
    for (const detalle of bloques(grupo, 'detalleComprobante')) {
      tickets.push(parsearTicket(detalle, tipo));
    }
  }

  const tipoInf = tag(xml, 'codigoTipoInfRep');

  return {
    cuit: tag(xml, 'cuitEmisor') ?? '',
    puntoVenta: num(xml, 'numeroPuntoVenta'),
    numeroSerie: tag(xml, 'numeroSerieCF') ?? '',
    fechaDesde: (tag(xml, 'fechaDesde') ?? '').slice(0, 10),
    fechaHasta: (tag(xml, 'fechaHasta') ?? '').slice(0, 10),
    codigoTipoInfRep: tipoInf ? Number(tipoInf) : null,
    tickets,
  };
}

export function parsearAuditoria(xml: string): Auditoria {
  if (!xml.includes('comprobantes_auditoria') && !xml.includes('tns:auditoria')) {
    throw new Error('El archivo no es un reporte de auditoria del controlador fiscal.');
  }

  const cierres: CierreZ[] = [];
  for (const porFecha of bloques(xml, 'cierreZFecha')) {
    const fechaHora = tag(porFecha, 'fechaHoraEmisionCierreZ') ?? '';
    for (const z of bloques(porFecha, 'cierreZ')) {
      cierres.push({
        numeroZ: num(z, 'numeroZ'),
        fechaHora,
        fecha: fechaHora.slice(0, 10),
        cantidadComprobantes: num(z, 'cantidadComprobantesFiscales'),
        totalGravado: num(z, 'totalGravadoComprobantesFiscales'),
        totalNoGravado: num(z, 'totalNoGravadoComprobantesFiscales'),
        totalExento: num(z, 'totalExentoComprobantesFiscales'),
        importeTotal: num(z, 'importeTotalComprobantesFiscales'),
        cantidadBloqueos: num(z, 'cantidadBloqueos'),
      });
    }
  }

  return { puntoVenta: num(xml, 'numeroPuntoVenta'), cierres };
}
