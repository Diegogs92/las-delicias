import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { solicitarCAE } from '@/lib/arca/wsfe';
import { buildQrUrl } from '@/lib/arca/qr';
import { CBTE_TIPO, type ArcaAmbiente } from '@/lib/arca/tipos';
import { calcularDesgloseAlicuotas } from '@/lib/arca/calcularAlicuotas';
import { hoyIsoLocal } from '@/lib/fechas';

export const dynamic = 'force-dynamic';

const AMBIENTE  = (process.env.ARCA_AMBIENTE ?? 'homo') as ArcaAmbiente;
const PTO_VTA   = 17;
const TIPO_CBTE = CBTE_TIPO.FACTURA_B;
const CUIT      = Number(process.env.ARCA_CUIT ?? '30715713639');

// Medios que no se facturan via ARCA (se manejan por otro canal)
const MEDIOS_NO_FACTURAR = new Set(['Factura A - Casa Central']);

// POST /api/fanzolato/facturas — emite una factura para una operación
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body?.operacion_id || body?.importe_total == null || !body?.medio_pago) {
    return NextResponse.json({ error: 'Faltan campos requeridos.' }, { status: 400 });
  }

  // Medios excluidos de ARCA (canal alterno)
  if (MEDIOS_NO_FACTURAR.has(body.medio_pago)) {
    return NextResponse.json({ facturado: false, motivo: 'medio_excluido' });
  }

  const importeTotal = Number(body.importe_total);
  // Fecha del comprobante para ARCA. DEBE ser el dia argentino: derivada de
  // UTC, toda factura emitida despues de las 21 hs salia fechada al dia
  // siguiente, en un documento fiscal.
  const fechaCbte    = hoyIsoLocal();

  const db          = getSupabaseAdmin();

  // Calcular desglose IVA leyendo los items de la operación.
  // Cada producto tiene su alícuota en fanzolato_productos.iva (10.5 o 21).
  const { alicuotas, importeNeto, importeIva } = await calcularDesgloseAlicuotas(
    db as any,
    body.operacion_id,
    importeTotal,
  );

  // Alícuota dominante para denormalización (sólo para reportes y compat).
  const alicuotaDominante = alicuotas.reduce((max, a) => a.baseImp > max.baseImp ? a : max).rate;

  // Crear registro en estado 'pendiente'
  const { data: factura, error: insertErr } = await (db as any)
    .from('fanzolato_facturas')
    .insert({
      operacion_id:      body.operacion_id,
      ambiente:          AMBIENTE,
      pto_vta:           PTO_VTA,
      tipo_cbte:         TIPO_CBTE,
      fecha_cbte:        fechaCbte,
      importe_neto:      importeNeto,
      importe_iva:       importeIva,
      importe_total:     importeTotal,
      alicuota_iva:      alicuotaDominante,
      alicuotas_detalle: alicuotas,
      medio_pago:        body.medio_pago,
      estado:            'pendiente',
    })
    .select()
    .single();

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  try {
    const resultado = await solicitarCAE({
      ambiente:      AMBIENTE,
      ptoVta:        PTO_VTA,
      tipoCbte:      TIPO_CBTE,
      fecha:         fechaCbte,
      importeTotal,
      importeNeto,
      importeIva,
      alicuotas,
    });

    const qrUrl = buildQrUrl({
      ver:        1,
      fecha:      fechaCbte,
      cuit:       CUIT,
      ptoVta:     PTO_VTA,
      tipoCmp:    TIPO_CBTE,
      nroCmp:     resultado.nroCbte,
      importe:    importeTotal,
      moneda:     'PES',
      ctz:        1,
      tipoDocRec: 99,
      nroDocRec:  0,
      tipoCodAut: 'E',
      codAut:     Number(resultado.cae),
    });

    // Formatear vencimiento CAE: YYYYMMDD → YYYY-MM-DD
    const v = resultado.caeVto;
    const caeVtoDate = `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;

    const { data: updated } = await (db as any)
      .from('fanzolato_facturas')
      .update({
        nro_cbte:  resultado.nroCbte,
        cae:       resultado.cae,
        cae_vto:   caeVtoDate,
        qr_data:   { url: qrUrl },
        estado:    'emitida',
      })
      .eq('id', factura.id)
      .select()
      .single();

    return NextResponse.json(updated, { status: 201 });

  } catch (err: any) {
    await (db as any)
      .from('fanzolato_facturas')
      .update({ estado: 'error', error_msg: String(err.message) })
      .eq('id', factura.id);

    const cause = err.cause ? ` | causa: ${String(err.cause)}` : '';
    console.error('[ARCA] Error al emitir factura:', err.message, cause);
    return NextResponse.json({ error: err.message + cause }, { status: 500 });
  }
}

// GET /api/fanzolato/facturas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD
export async function GET(request: Request) {
  const db = getSupabaseAdmin();
  const { searchParams } = new URL(request.url);
  const desde = searchParams.get('desde');
  const hasta = searchParams.get('hasta');

  let query = (db as any)
    .from('fanzolato_facturas')
    .select('*')
    .order('created_at', { ascending: false });

  if (desde) query = query.gte('fecha_cbte', desde);
  if (hasta) query = query.lte('fecha_cbte', hasta);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
