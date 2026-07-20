import { supabase } from '@/lib/supabase';

/**
 * Fuente única del resumen de Reventa y egresos.
 * Antes este cálculo vivía duplicado en app/reportes/page.tsx y app/reventa/page.tsx.
 * Lo usan: el reporte PDF (vía API), el panel de reportes y la subsección de Contabilidad.
 */

export interface ReventaResumen {
  totalVendidoProductos: number;
  totalVendidoDinero: number;
  totalVendidoCadetesDinero: number;
  totalVendidoLocalDinero: number;
  ventasMenusuales: number;
  egresosTotales: number;
  mercaderiaEntregadaProductos: number;
  mercaderiaEntregadaDinero: number;
  mercaderiaEntregadaFanzolatoDinero: number;
  mercaderiaEntregadaCantinaDinero: number;
  mercaderiaDevueltaProductos: number;
  mercaderiaDevueltaDinero: number;
  mercaderiaDevueltaFanzolatoDinero: number;
}

export interface ReventaEgresoConcepto {
  concepto: string;
  total: number;
}

export interface ReventaResumenResult {
  summary: ReventaResumen;
  egresosPorConcepto: ReventaEgresoConcepto[];
}

export interface ReventaVentaProducto {
  producto: string;
  unidad: string;
  cantidad: number;
  dinero: number;
}

const calcularTotalPedido = (pedido: any): number => {
  const totalItems = (pedido.items ?? []).reduce(
    (acc: number, item: any) =>
      acc + Number(item.cantidad ?? 0) * Number(item.reventa_productos?.precio ?? 0),
    0,
  );
  const totalPromos = (pedido.promos ?? []).reduce((acc: number, promo: any) => {
    const cantidad = Number(promo.cantidad ?? 0);
    const precioPromo = Number(promo.promocion?.precio ?? promo.promociones?.precio ?? 0);
    return acc + cantidad * precioPromo;
  }, 0);
  return totalItems + totalPromos;
};

/** Devuelve el rango {from, to} en YYYY-MM-DD para un mes (month: 1-12). */
export const getMonthRange = (year: number, month: number): { from: string; to: string } => {
  const lastDay = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
};

export async function buildReventaResumen(from: string, to: string): Promise<ReventaResumenResult> {
  const pedidoSelect =
    'id, fecha_entrega, entregado, cadete_id, monto_pagado, cliente:reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';

  const { data: pedidosData, error: pedidosError } = await (supabase as any)
    .from('reventa_pedidos_dia')
    .select(pedidoSelect)
    .gte('fecha_entrega', from)
    .lte('fecha_entrega', to);
  if (pedidosError) throw pedidosError;

  const { data: devolucionesData, error: devolucionesError } = await (supabase as any)
    .from('reventa_pedido_movimientos')
    .select('id, fecha_entrega, tipo, cantidad, precio_unitario, subtotal, cliente:reventa_clientes(nombre)')
    .eq('tipo', 'devolucion')
    .gte('fecha_entrega', from)
    .lte('fecha_entrega', to);
  if (devolucionesError) throw devolucionesError;

  let { data: egresosData, error: egresosError } = await (supabase as any)
    .from('reventa_egresos')
    .select('id, fecha, concepto, monto, egreso_realizado, cadete_id')
    .gte('fecha', from)
    .lte('fecha', to);

  if (egresosError) {
    const fallback = await (supabase as any)
      .from('reventa_egresos')
      .select('id, fecha, concepto, monto, cadete_id')
      .gte('fecha', from)
      .lte('fecha', to);
    egresosError = fallback.error;
    egresosData = fallback.data;
  }
  if (egresosError) throw egresosError;

  const { data: salonData } = await (supabase as any)
    .from('reventa_pagos_salon_historial')
    .select('monto_pagado')
    .gte('mes', from)
    .lte('mes', to);

  const pedidos = (pedidosData ?? []) as any[];
  const devoluciones = (devolucionesData ?? []) as any[];
  const egresos = (egresosData ?? []) as any[];
  const ventasMenusuales = ((salonData ?? []) as any[]).reduce(
    (a: number, r: any) => a + Number(r.monto_pagado ?? 0),
    0,
  );

  let totalVendidoProductos = 0;
  let totalVendidoCadetesDinero = 0;
  let totalVendidoLocalDinero = 0;
  let mercaderiaEntregadaProductos = 0;
  let mercaderiaEntregadaFanzolatoDinero = 0;
  let mercaderiaEntregadaCantinaDinero = 0;

  pedidos.forEach((pedido) => {
    const qtyItems = (pedido.items ?? []).reduce((acc: number, item: any) => acc + Number(item.cantidad ?? 0), 0);
    const qtyPromos = (pedido.promos ?? []).reduce((acc: number, promo: any) => acc + Number(promo.cantidad ?? 0), 0);
    const productos = qtyItems + qtyPromos;
    const dineroCalculado = calcularTotalPedido(pedido);
    const dinero = Number(pedido.monto_pagado ?? dineroCalculado);
    const clienteNombre = String(pedido.cliente?.nombre ?? '').trim().toLowerCase();
    const esCadete = Boolean(pedido.cadete_id);

    totalVendidoProductos += productos;
    if (pedido.entregado && esCadete) {
      totalVendidoCadetesDinero += Number(pedido.monto_pagado ?? 0);
    }
    if (pedido.entregado && !esCadete) {
      totalVendidoLocalDinero += dinero;
    }

    if (pedido.entregado) {
      mercaderiaEntregadaProductos += productos;
      if (clienteNombre === 'fanzolato') mercaderiaEntregadaFanzolatoDinero += dinero;
      if (clienteNombre === 'cantina') mercaderiaEntregadaCantinaDinero += dinero;
    }
  });
  const totalVendidoDinero = totalVendidoCadetesDinero + totalVendidoLocalDinero;
  const mercaderiaEntregadaDinero = mercaderiaEntregadaFanzolatoDinero + mercaderiaEntregadaCantinaDinero;

  const mercaderiaDevueltaProductos = devoluciones.reduce(
    (acc: number, item: any) => acc + Number(item.cantidad ?? 0),
    0,
  );
  const mercaderiaDevueltaDinero = devoluciones.reduce((acc: number, item: any) => {
    const subtotal = Number(item.subtotal ?? Number(item.precio_unitario ?? 0) * Number(item.cantidad ?? 0));
    return acc + (Number.isFinite(subtotal) ? subtotal : 0);
  }, 0);
  const mercaderiaDevueltaFanzolatoDinero = devoluciones.reduce((acc: number, item: any) => {
    const clienteNombre = String(item.cliente?.nombre ?? '').trim().toLowerCase();
    if (clienteNombre !== 'fanzolato') return acc;
    const subtotal = Number(item.subtotal ?? Number(item.precio_unitario ?? 0) * Number(item.cantidad ?? 0));
    return acc + (Number.isFinite(subtotal) ? subtotal : 0);
  }, 0);

  const egresosPorConceptoMap = new Map<string, number>();
  let egresosTotales = 0;
  egresos.forEach((egreso) => {
    const realizado = egreso.egreso_realizado === true || egreso.egreso_realizado == null;
    if (!realizado) return;
    const monto = Number(egreso.monto ?? 0);
    if (!Number.isFinite(monto) || monto === 0) return;
    const concepto = String(egreso.concepto ?? 'Sin concepto').trim() || 'Sin concepto';
    egresosPorConceptoMap.set(concepto, (egresosPorConceptoMap.get(concepto) ?? 0) + monto);
    egresosTotales += monto;
  });

  const egresosPorConcepto = Array.from(egresosPorConceptoMap.entries())
    .map(([concepto, total]) => ({ concepto, total }))
    .sort((a, b) => b.total - a.total);

  return {
    summary: {
      totalVendidoProductos,
      totalVendidoDinero,
      totalVendidoCadetesDinero,
      totalVendidoLocalDinero,
      ventasMenusuales,
      egresosTotales,
      mercaderiaEntregadaProductos,
      mercaderiaEntregadaDinero,
      mercaderiaEntregadaFanzolatoDinero,
      mercaderiaEntregadaCantinaDinero,
      mercaderiaDevueltaProductos,
      mercaderiaDevueltaDinero,
      mercaderiaDevueltaFanzolatoDinero,
    },
    egresosPorConcepto,
  };
}

/** Cantidad y dinero vendido por producto (pedidos entregados) en un rango de fechas libre. */
export async function buildVentasPorProducto(from: string, to: string): Promise<ReventaVentaProducto[]> {
  const { data, error } = await (supabase as any)
    .from('reventa_pedidos_dia')
    .select(
      'entregado, fecha_entrega, items:reventa_pedido_items(cantidad, unidad, reventa_productos(nombre, precio))',
    )
    .eq('entregado', true)
    .gte('fecha_entrega', from)
    .lte('fecha_entrega', to);
  if (error) throw error;

  const acumulado = new Map<string, { producto: string; unidad: string; cantidad: number; dinero: number }>();
  ((data ?? []) as any[]).forEach((pedido) => {
    (pedido.items ?? []).forEach((item: any) => {
      const nombre = String(item.reventa_productos?.nombre ?? 'Sin producto').trim() || 'Sin producto';
      const unidad = String(item.unidad ?? 'un').trim().toLowerCase() || 'un';
      const cantidad = Number(item.cantidad ?? 0);
      const precio = Number(item.reventa_productos?.precio ?? 0);
      const key = `${nombre}|${unidad}`;
      const prev = acumulado.get(key) ?? { producto: nombre, unidad, cantidad: 0, dinero: 0 };
      prev.cantidad += cantidad;
      prev.dinero += cantidad * precio;
      acumulado.set(key, prev);
    });
  });

  return Array.from(acumulado.values()).sort((a, b) => b.cantidad - a.cantidad);
}
