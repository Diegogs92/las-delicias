import { extraerXmlDesdeCms } from './cms';
import { parsearAuditoria, parsearCintaTestigo, type TicketDespacho } from './cintaTestigo';

/**
 * Orquesta la importacion de un .PEM del controlador fiscal desde el navegador.
 *
 * Por que el trabajo pesado corre en el cliente y no en el servidor: la cinta
 * de un mes son 38 MB y 21.000 comprobantes. El body de una API route en
 * Vercel corta en 4,5 MB y la funcion tiene timeout, asi que subir el archivo
 * entero no es una opcion. El navegador descifra, parsea y manda los tickets
 * en lotes chicos; el servidor solo persiste.
 */

/**
 * Tickets por request. Cada ticket ronda los 350 bytes de JSON, asi que 1.000
 * son ~350 KB: lejos del limite y con pocos viajes.
 */
export const TAM_LOTE = 1000;

export type Transporte = (cuerpo: Record<string, unknown>) => Promise<{
  ok: boolean;
  error?: string;
  cintaId?: string;
  guardados?: number;
}>;

export interface Archivo {
  nombre: string;
  contenido: string;
}

export interface OpcionesImportar {
  enviar: Transporte;
  importadoPor?: string | null;
  onProgreso?: (avance: { hechos: number; total: number }) => void;
}

export interface ResultadoImportacion {
  archivo: string;
  tipoReporte: 'cinta' | 'auditoria';
  puntoVenta: number;
  periodo: { desde: string; hasta: string };
  tickets: number;
  anulados: number;
  cierresZ: number;
  importeTotal: number;
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}

async function pedir(enviar: Transporte, cuerpo: Record<string, unknown>) {
  const respuesta = await enviar(cuerpo);
  if (!respuesta?.ok) {
    throw new Error(respuesta?.error ?? 'El servidor rechazo la importacion.');
  }
  return respuesta;
}

/** Deja el ticket con los nombres que espera la funcion de la base. */
function aPayload(t: TicketDespacho) {
  return {
    numero: t.numero,
    tipoComprobante: t.tipoComprobante,
    fechaHora: t.fechaHora,
    importeTotal: t.importeTotal,
    ivaTotal: t.ivaTotal,
    anulado: t.anulado,
    codigoFormaPago: t.codigoFormaPago,
    formaPago: t.formaPago,
    cajero: t.cajero,
    items: t.items.map((i) => ({
      codigo: i.codigo,
      descripcion: i.descripcion,
      cantidad: i.cantidad,
      precioUnitario: i.precioUnitario,
      porcentajeIva: i.porcentajeIva,
      importeIva: i.importeIva,
      importe: i.importe,
    })),
  };
}

export async function importarReporte(
  archivo: Archivo,
  { enviar, importadoPor = null, onProgreso }: OpcionesImportar
): Promise<ResultadoImportacion> {
  const xml = extraerXmlDesdeCms(archivo.contenido);
  const esAuditoria = xml.includes('comprobantes_auditoria');

  if (esAuditoria) {
    const auditoria = parsearAuditoria(xml);
    const fechas = auditoria.cierres.map((z) => z.fecha).sort();
    const desde = fechas[0] ?? new Date().toISOString().slice(0, 10);
    const hasta = fechas[fechas.length - 1] ?? desde;

    const { cintaId } = await pedir(enviar, {
      accion: 'iniciar',
      archivo: archivo.nombre,
      cuit: '',
      puntoVenta: auditoria.puntoVenta,
      numeroSerie: '',
      fechaDesde: desde,
      fechaHasta: hasta,
      tipoReporte: 'auditoria',
      importadoPor,
    });

    if (auditoria.cierres.length > 0) {
      await pedir(enviar, {
        accion: 'cierresZ',
        cintaId,
        puntoVenta: auditoria.puntoVenta,
        cierres: auditoria.cierres,
      });
    }

    const importeTotal = redondear(auditoria.cierres.reduce((a, z) => a + z.importeTotal, 0));
    await pedir(enviar, {
      accion: 'finalizar',
      cintaId,
      ticketsLeidos: auditoria.cierres.length,
      importeTotal,
    });
    onProgreso?.({ hechos: auditoria.cierres.length, total: auditoria.cierres.length });

    return {
      archivo: archivo.nombre,
      tipoReporte: 'auditoria',
      puntoVenta: auditoria.puntoVenta,
      periodo: { desde, hasta },
      tickets: 0,
      anulados: 0,
      cierresZ: auditoria.cierres.length,
      importeTotal,
    };
  }

  const cinta = parsearCintaTestigo(xml);
  const { cintaId } = await pedir(enviar, {
    accion: 'iniciar',
    archivo: archivo.nombre,
    cuit: cinta.cuit,
    puntoVenta: cinta.puntoVenta,
    numeroSerie: cinta.numeroSerie,
    fechaDesde: cinta.fechaDesde,
    fechaHasta: cinta.fechaHasta,
    tipoReporte: 'cinta',
    importadoPor,
  });

  const total = cinta.tickets.length;
  for (let i = 0; i < total; i += TAM_LOTE) {
    const lote = cinta.tickets.slice(i, i + TAM_LOTE);
    await pedir(enviar, {
      accion: 'lote',
      cintaId,
      puntoVenta: cinta.puntoVenta,
      tickets: lote.map(aPayload),
    });
    onProgreso?.({ hechos: Math.min(i + TAM_LOTE, total), total });
  }

  const importeTotal = redondear(cinta.tickets.reduce((a, t) => a + t.importeTotal, 0));
  await pedir(enviar, {
    accion: 'finalizar',
    cintaId,
    ticketsLeidos: total,
    importeTotal,
  });

  return {
    archivo: archivo.nombre,
    tipoReporte: 'cinta',
    puntoVenta: cinta.puntoVenta,
    periodo: { desde: cinta.fechaDesde, hasta: cinta.fechaHasta },
    tickets: total,
    anulados: cinta.tickets.filter((t) => t.anulado).length,
    cierresZ: 0,
    importeTotal,
  };
}
