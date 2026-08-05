import { supabase } from '@/lib/supabase';
import { TZ } from '@/lib/fechas';

/**
 * Fuente única de las estadísticas de Fanzolato.
 * Antes este cálculo vivía sólo dentro de app/fanzolato/page.tsx (fetchEstadisticas).
 * Lo usan: la pestaña Estadísticas de Fanzolato y la subsección de Contabilidad.
 */

export interface FanzolatoResumen {
  promedioVentaDia: number;
  medioMasUsado: string | null;
  medioMasUsadoCount: number;
  productoMasVendido: string | null;
  productoMasVendidoCantidad: number;
  totalVentas: number;
  diasConVentas: number;
}

export interface FanzolatoVentaProducto {
  producto: string;
  unidad: string;
  cantidad: number;
  dinero: number;
}

export async function buildFanzolatoResumen(desde: string, hasta: string): Promise<FanzolatoResumen> {
  const tz = TZ;

  const { data, error } = await (supabase as any)
    .from('fanzolato_operaciones')
    .select('tipo, subtipo, medio, medio2, importe, importe_redondeado, items, created_at')
    .gte('created_at', new Date(`${desde}T00:00:00-03:00`).toISOString())
    .lte('created_at', new Date(`${hasta}T23:59:59.999-03:00`).toISOString());

  if (error) throw error;

  const ventas = ((data ?? []) as any[]).filter((o) => o.tipo === 'ingreso' && o.subtipo === 'venta');

  // Promedio por día
  const ventasPorDia = new Map<string, number>();
  ventas.forEach((o) => {
    const f = new Date(o.created_at).toLocaleDateString('sv-SE', { timeZone: tz });
    const imp = Number(o.importe_redondeado ?? o.importe);
    ventasPorDia.set(f, (ventasPorDia.get(f) ?? 0) + imp);
  });
  const diasConVentas = ventasPorDia.size;
  const totalVentas = Array.from(ventasPorDia.values()).reduce((s, v) => s + v, 0);

  // Medio más usado
  const medioCount = new Map<string, number>();
  ventas.forEach((o) => medioCount.set(o.medio, (medioCount.get(o.medio) ?? 0) + 1));
  const medioTop = [...medioCount.entries()].sort((a, b) => b[1] - a[1])[0];

  // Producto más vendido
  const prodCount = new Map<string, number>();
  ventas
    .filter((o) => o.items?.length > 0)
    .forEach((o) => {
      (o.items as any[]).forEach((item) => {
        prodCount.set(item.nombre, (prodCount.get(item.nombre) ?? 0) + Number(item.cantidad));
      });
    });
  const prodTop = [...prodCount.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    promedioVentaDia: diasConVentas > 0 ? totalVentas / diasConVentas : 0,
    medioMasUsado: medioTop?.[0] ?? null,
    medioMasUsadoCount: medioTop?.[1] ?? 0,
    productoMasVendido: prodTop?.[0] ?? null,
    productoMasVendidoCantidad: prodTop?.[1] ?? 0,
    totalVentas,
    diasConVentas,
  };
}

/** Cantidad y dinero vendido por producto (operaciones de ingreso) en un rango de fechas libre. */
export async function buildVentasPorProductoFanzolato(
  desde: string,
  hasta: string,
): Promise<FanzolatoVentaProducto[]> {
  const { data, error } = await (supabase as any)
    .from('fanzolato_operaciones')
    .select('tipo, subtipo, items, created_at')
    .gte('created_at', new Date(`${desde}T00:00:00-03:00`).toISOString())
    .lte('created_at', new Date(`${hasta}T23:59:59.999-03:00`).toISOString());

  if (error) throw error;

  const ventas = ((data ?? []) as any[]).filter((o) => o.tipo === 'ingreso' && o.subtipo === 'venta');

  const acumulado = new Map<string, { producto: string; unidad: string; cantidad: number; dinero: number }>();
  ventas
    .filter((o) => o.items?.length > 0)
    .forEach((o) => {
      (o.items as any[]).forEach((item) => {
        const nombre = String(item.nombre ?? 'Sin producto').trim() || 'Sin producto';
        const unidad = String(item.unidad ?? 'u').trim().toLowerCase() || 'u';
        const cantidad = Number(item.cantidad ?? 0);
        const dinero = Number(item.subtotal ?? cantidad * Number(item.precio_unitario ?? 0));
        const key = `${nombre}|${unidad}`;
        const prev = acumulado.get(key) ?? { producto: nombre, unidad, cantidad: 0, dinero: 0 };
        prev.cantidad += cantidad;
        prev.dinero += Number.isFinite(dinero) ? dinero : 0;
        acumulado.set(key, prev);
      });
    });

  return Array.from(acumulado.values()).sort((a, b) => b.cantidad - a.cantidad);
}
