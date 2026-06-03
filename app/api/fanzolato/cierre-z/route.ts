import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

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
    .select('nro_cbte, importe_total, operacion_id, anulada')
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

  // Traer las operaciones correspondientes en lote
  const operacionIds = facturasValidas.map((f: any) => f.operacion_id).filter(Boolean);
  const operacionesMap = new Map<string, any>();

  if (operacionIds.length > 0) {
    const { data: ops } = await (db as any)
      .from('fanzolato_operaciones')
      .select('id, items, producto_nombre, importe')
      .in('id', operacionIds);

    for (const op of (ops ?? [])) {
      operacionesMap.set(op.id, op);
    }
  }

  // Recolectar nombres únicos de productos para obtener sus tasas IVA
  const uniqueNombres = new Set<string>();
  for (const op of operacionesMap.values()) {
    if (Array.isArray(op.items) && op.items.length > 0) {
      for (const item of op.items) {
        if (item.nombre) uniqueNombres.add(item.nombre);
      }
    } else if (op.producto_nombre) {
      uniqueNombres.add(op.producto_nombre);
    }
  }

  const ivaMap = new Map<string, number>();
  if (uniqueNombres.size > 0) {
    const { data: prods } = await (db as any)
      .from('fanzolato_productos')
      .select('nombre, iva')
      .in('nombre', [...uniqueNombres]);

    for (const p of (prods ?? [])) {
      ivaMap.set(p.nombre, Number(p.iva ?? 10.5));
    }
  }

  // Calcular totales solo con facturas válidas (no anuladas)
  const nrosCbte = facturasValidas
    .map((f: any) => Number(f.nro_cbte))
    .filter((n: number) => Number.isFinite(n));

  const primerTicket = nrosCbte.length > 0 ? Math.min(...nrosCbte) : null;
  const ultimoTicket = nrosCbte.length > 0 ? Math.max(...nrosCbte) : null;
  const sumaTickets  = facturasValidas.reduce((sum: number, f: any) => sum + (Number(f.importe_total) || 0), 0);

  let alicuota105 = 0;
  let alicuota21  = 0;

  for (const factura of facturasValidas) {
    const op           = operacionesMap.get(factura.operacion_id);
    const facturaTotal = Number(factura.importe_total) || 0;

    if (!op) {
      alicuota105 += facturaTotal;
      continue;
    }

    const items =
      Array.isArray(op.items) && op.items.length > 0
        ? op.items
        : op.producto_nombre
          ? [{ nombre: op.producto_nombre, subtotal: Number(op.importe) }]
          : null;

    if (!items) {
      alicuota105 += facturaTotal;
      continue;
    }

    for (const item of items) {
      const rate     = ivaMap.get(item.nombre) ?? 10.5;
      const subtotal = Number(item.subtotal) || 0;
      if (rate === 21) alicuota21  += subtotal;
      else             alicuota105 += subtotal;
    }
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
