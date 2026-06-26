import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

type AlicuotaDetalle = { rate?: number; baseImp?: number; importe?: number };

// GET /api/fanzolato/cierre-z?fecha=YYYY-MM-DD
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const fecha = searchParams.get('fecha');

  if (!fecha) {
    return NextResponse.json({ error: 'Se requiere el parámetro fecha.' }, { status: 400 });
  }

  const db = getSupabaseAdmin();

  const { data: facturas, error } = await (db as any)
    .from('fanzolato_facturas')
    .select('nro_cbte, importe_total, alicuota_iva, alicuotas_detalle, anulada')
    .eq('fecha_cbte', fecha)
    .eq('estado', 'emitida')
    .eq('tipo_cbte', 6); // solo Facturas B, excluye Notas de Crédito

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!facturas || facturas.length === 0) {
    return NextResponse.json({ primerTicket: null, ultimoTicket: null, sumaTickets: 0, alicuota105: 0, alicuota21: 0, facturasAnuladas: [] });
  }

  const facturasValidas   = (facturas as any[]).filter((f) => !f.anulada);
  const facturasAnuladas  = (facturas as any[])
    .filter((f) => f.anulada)
    .map((f) => ({ nro_cbte: f.nro_cbte, importe_total: Number(f.importe_total) }));

  if (facturasValidas.length === 0) {
    return NextResponse.json({ primerTicket: null, ultimoTicket: null, sumaTickets: 0, alicuota105: 0, alicuota21: 0, facturasAnuladas });
  }

  const nrosCbte = facturasValidas
    .map((f: any) => Number(f.nro_cbte))
    .filter((n: number) => Number.isFinite(n));

  const primerTicket = nrosCbte.length > 0 ? Math.min(...nrosCbte) : null;
  const ultimoTicket = nrosCbte.length > 0 ? Math.max(...nrosCbte) : null;
  const sumaTickets  = facturasValidas.reduce((sum: number, f: any) => sum + (Number(f.importe_total) || 0), 0);

  // El desglose por alícuota se toma del detalle persistido en cada factura al
  // emitirse (alicuotas_detalle), que ya está reconciliado contra importe_total
  // por construcción (ver lib/arca/calcularAlicuotas.ts). De esta forma la suma
  // de las alícuotas SIEMPRE coincide con el total facturado, sin recalcular
  // desde los ítems de la operación —cuyo subtotal puede diferir del importe
  // realmente facturado cuando el monto se carga a mano.
  let alicuota105 = 0;
  let alicuota21  = 0;

  for (const factura of facturasValidas) {
    const facturaTotal = Number(factura.importe_total) || 0;
    const detalle = Array.isArray(factura.alicuotas_detalle)
      ? (factura.alicuotas_detalle as AlicuotaDetalle[])
      : null;

    if (detalle && detalle.length > 0) {
      for (const a of detalle) {
        const rate  = Number(a.rate);
        const bruto = (Number(a.baseImp) || 0) + (Number(a.importe) || 0);
        if (rate === 21) alicuota21  += bruto;
        else             alicuota105 += bruto;
      }
      continue;
    }

    // Fallback para facturas antiguas sin desglose persistido: se imputa el
    // importe total a la alícuota única registrada (default 10,5%).
    const rateUnica = Number(factura.alicuota_iva);
    if (rateUnica === 21) alicuota21  += facturaTotal;
    else                  alicuota105 += facturaTotal;
  }

  return NextResponse.json({
    primerTicket,
    ultimoTicket,
    sumaTickets:      Math.round(sumaTickets  * 100) / 100,
    alicuota105:      Math.round(alicuota105  * 100) / 100,
    alicuota21:       Math.round(alicuota21   * 100) / 100,
    facturasAnuladas,
  });
}
