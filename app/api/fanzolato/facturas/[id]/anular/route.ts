import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { solicitarCAE } from '@/lib/arca/wsfe';
import { buildQrUrl } from '@/lib/arca/qr';
import { CBTE_TIPO, type ArcaAmbiente } from '@/lib/arca/tipos';

export const dynamic = 'force-dynamic';

const CUIT = Number(process.env.ARCA_CUIT ?? '30715713639');

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = getSupabaseAdmin();

    const { data: original, error } = await (db as any)
      .from('fanzolato_facturas')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !original) {
      return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 });
    }
    if (original.estado !== 'emitida') {
      return NextResponse.json({ error: 'Solo se pueden anular facturas emitidas' }, { status: 400 });
    }
    if (original.anulada) {
      return NextResponse.json({ error: 'La factura ya fue anulada' }, { status: 400 });
    }

    const ambiente  = original.ambiente as ArcaAmbiente;
    const fechaHoy  = new Date().toISOString().slice(0, 10);

    const resultado = await solicitarCAE({
      ambiente,
      ptoVta:       original.pto_vta,
      tipoCbte:     CBTE_TIPO.NOTA_CREDITO_B,
      fecha:        fechaHoy,
      importeTotal: Number(original.importe_total),
      importeNeto:  Number(original.importe_neto),
      importeIva:   Number(original.importe_iva),
      cbteAsoc: {
        tipo:   original.tipo_cbte,
        ptoVta: original.pto_vta,
        nro:    original.nro_cbte,
      },
    });

    const qrUrl = buildQrUrl({
      ver:        1,
      fecha:      fechaHoy,
      cuit:       CUIT,
      ptoVta:     original.pto_vta,
      tipoCmp:    CBTE_TIPO.NOTA_CREDITO_B,
      nroCmp:     resultado.nroCbte,
      importe:    Number(original.importe_total),
      moneda:     'PES',
      ctz:        1,
      tipoDocRec: 99,
      nroDocRec:  0,
      tipoCodAut: 'E',
      codAut:     Number(resultado.cae),
    });

    const v = resultado.caeVto;
    const caeVtoDate = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;

    // Crear registro de la Nota de Crédito B
    const { data: nc, error: ncErr } = await (db as any)
      .from('fanzolato_facturas')
      .insert({
        operacion_id:        original.operacion_id,
        ambiente,
        pto_vta:             original.pto_vta,
        tipo_cbte:           CBTE_TIPO.NOTA_CREDITO_B,
        nro_cbte:            resultado.nroCbte,
        cae:                 resultado.cae,
        cae_vto:             caeVtoDate,
        fecha_cbte:          fechaHoy,
        importe_neto:        original.importe_neto,
        importe_iva:         original.importe_iva,
        importe_total:       original.importe_total,
        medio_pago:          original.medio_pago,
        estado:              'emitida',
        qr_data:             { url: qrUrl },
        original_factura_id: original.id,
      })
      .select()
      .single();

    if (ncErr) throw new Error(ncErr.message);

    // Marcar la factura original como anulada
    await (db as any)
      .from('fanzolato_facturas')
      .update({ anulada: true })
      .eq('id', original.id);

    return NextResponse.json(nc, { status: 201 });

  } catch (err: any) {
    console.error('[ARCA] Error al anular factura:', err?.message);
    return NextResponse.json({ error: err?.message ?? 'Error al anular' }, { status: 500 });
  }
}
