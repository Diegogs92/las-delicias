import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { PEDIDOS_TABLE } from '@/lib/tiendaVirtualOrders';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_CONTABILIDAD } from '@/lib/server/permisos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const toNumber = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * Ingresos de la tienda virtual para el resumen global de Contabilidad:
 * pedidos confirmados, con el envio incluido. Antes se leia la tabla desde el
 * navegador con la anon key; ahora la tabla no es legible sin service role.
 */
export async function GET(request: Request) {
  const sesion = requerirSesion(request, ROLES_CONTABILIDAD);
  if (sesion instanceof NextResponse) return sesion;

  try {
    const { searchParams } = new URL(request.url);
    const desde = searchParams.get('desde') ?? '';
    const hasta = searchParams.get('hasta') ?? '';
    if (!FECHA.test(desde) || !FECHA.test(hasta)) {
      return NextResponse.json({ ok: false, error: 'Rango de fechas invalido.' }, { status: 400 });
    }

    const { data, error } = await (getSupabaseAdmin() as any)
      .from(PEDIDOS_TABLE)
      .select('total, costo_envio')
      .eq('estado', 'confirmada')
      .gte('created_at', new Date(`${desde}T00:00:00-03:00`).toISOString())
      .lte('created_at', new Date(`${hasta}T23:59:59.999-03:00`).toISOString());
    if (error) throw new Error(error.message);

    const ingresos = ((data ?? []) as any[]).reduce(
      (acc, pedido) => acc + toNumber(pedido.total) + toNumber(pedido.costo_envio),
      0
    );
    return NextResponse.json({ ok: true, ingresos });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudieron calcular los totales.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
