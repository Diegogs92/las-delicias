import { NextResponse } from 'next/server';
import {
  crearCinta,
  finalizarCinta,
  guardarCierresZ,
  guardarLote,
  listarCintas,
} from '@/lib/server/despachoRepositorio';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Importacion de los reportes del controlador fiscal.
 *
 * El archivo NO se sube: la cinta de un mes son 38 MB y el body de una API
 * route en Vercel corta en 4,5 MB. El navegador descifra el PEM, lo parsea y
 * manda los tickets en lotes chicos. Esta ruta solo persiste.
 *
 * Acciones:
 *   iniciar   -> registra el archivo y devuelve el id de la importacion
 *   lote      -> guarda un lote de tickets (idempotente por numero fiscal)
 *   cierresZ  -> guarda los cierres Z de un reporte de auditoria
 *   finalizar -> cierra la importacion con sus totales
 */

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

interface Cuerpo {
  accion?: string;
  archivo?: string;
  cuit?: string;
  puntoVenta?: number;
  numeroSerie?: string;
  fechaDesde?: string;
  fechaHasta?: string;
  tipoReporte?: 'cinta' | 'auditoria';
  importadoPor?: string | null;
  cintaId?: string;
  tickets?: unknown[];
  cierres?: unknown[];
  ticketsLeidos?: number;
  importeTotal?: number;
}

const malPedido = (mensaje: string) =>
  NextResponse.json({ ok: false, error: mensaje }, { status: 400 });

export async function POST(request: Request) {
  try {
    const cuerpo = (await request.json().catch(() => null)) as Cuerpo | null;
    if (!cuerpo?.accion) return malPedido('Falta la accion.');

    if (cuerpo.accion === 'iniciar') {
      if (!FECHA.test(cuerpo.fechaDesde ?? '') || !FECHA.test(cuerpo.fechaHasta ?? '')) {
        return malPedido('El periodo del reporte es invalido.');
      }
      if (cuerpo.tipoReporte !== 'cinta' && cuerpo.tipoReporte !== 'auditoria') {
        return malPedido('Tipo de reporte desconocido.');
      }

      const cintaId = await crearCinta({
        archivo: cuerpo.archivo ?? 'sin nombre',
        cuit: cuerpo.cuit ?? '',
        puntoVenta: cuerpo.puntoVenta ?? 0,
        numeroSerie: cuerpo.numeroSerie ?? '',
        fechaDesde: cuerpo.fechaDesde as string,
        fechaHasta: cuerpo.fechaHasta as string,
        tipoReporte: cuerpo.tipoReporte,
        importadoPor: cuerpo.importadoPor ?? null,
      });

      return NextResponse.json({ ok: true, cintaId });
    }

    if (cuerpo.accion === 'lote') {
      if (!cuerpo.cintaId || !Array.isArray(cuerpo.tickets)) return malPedido('Lote invalido.');
      const guardados = await guardarLote(cuerpo.cintaId, cuerpo.puntoVenta ?? 0, cuerpo.tickets);
      return NextResponse.json({ ok: true, guardados });
    }

    if (cuerpo.accion === 'cierresZ') {
      if (!cuerpo.cintaId || !Array.isArray(cuerpo.cierres)) return malPedido('Cierres invalidos.');
      const guardados = await guardarCierresZ(
        cuerpo.cintaId,
        cuerpo.puntoVenta ?? 0,
        cuerpo.cierres
      );
      return NextResponse.json({ ok: true, guardados });
    }

    if (cuerpo.accion === 'finalizar') {
      if (!cuerpo.cintaId) return malPedido('Falta la importacion a cerrar.');
      await finalizarCinta(cuerpo.cintaId, cuerpo.ticketsLeidos ?? 0, cuerpo.importeTotal ?? 0);
      return NextResponse.json({ ok: true });
    }

    return malPedido('Accion desconocida.');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo importar el reporte.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

/** Historial de importaciones, para saber que periodos ya estan cargados. */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, cintas: await listarCintas() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo leer el historial.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
