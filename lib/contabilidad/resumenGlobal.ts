import { supabase } from '@/lib/supabase';
import { buildReventaResumen, getMonthRange } from '@/lib/reventa/resumen';
import { PEDIDOS_TABLE } from '@/lib/tiendaVirtualOrders';

/**
 * Fuente única del resumen global de Contabilidad.
 * Consolida ingresos y egresos de cada unidad de negocio para un mes dado y
 * calcula el total agregado. Cada unidad se resuelve por separado: si una falla,
 * las demás siguen mostrándose (queda marcada con `error`).
 */

export type UnidadNegocioId = 'fanzolato' | 'reventa' | 'despacho' | 'tienda_virtual';

export interface ResumenUnidad {
  id: UnidadNegocioId;
  nombre: string;
  ingresos: number;
  egresos: number;
  /** ingresos - egresos */
  total: number;
  /** false cuando la unidad no pudo resolverse (por error o sin fuente de datos). */
  disponible: boolean;
  error?: string;
}

export interface ResumenGlobal {
  unidades: ResumenUnidad[];
  totales: { ingresos: number; egresos: number; total: number };
}

const UNIDADES: Array<{ id: UnidadNegocioId; nombre: string }> = [
  { id: 'fanzolato', nombre: 'Fanzolato' },
  { id: 'reventa', nombre: 'Reventa' },
  { id: 'despacho', nombre: 'Despacho' },
  { id: 'tienda_virtual', nombre: 'Tienda virtual' },
];

const toNumber = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Fanzolato: operaciones de caja, ya vienen tipadas como ingreso/egreso. */
async function fanzolatoTotales(from: string, to: string) {
  const { data, error } = await (supabase as any)
    .from('fanzolato_operaciones')
    .select('tipo, importe, importe_redondeado, created_at')
    .gte('created_at', new Date(`${from}T00:00:00-03:00`).toISOString())
    .lte('created_at', new Date(`${to}T23:59:59.999-03:00`).toISOString());
  if (error) throw error;

  return ((data ?? []) as any[]).reduce(
    (acc, op) => {
      const importe = Math.abs(toNumber(op.importe_redondeado ?? op.importe));
      if (op.tipo === 'ingreso') acc.ingresos += importe;
      else if (op.tipo === 'egreso') acc.egresos += importe;
      return acc;
    },
    { ingresos: 0, egresos: 0 },
  );
}

/**
 * Reventa: ventas entregadas (cadetes + local) más las ventas mensuales
 * (`reventa_pagos_salon_historial`), contra los egresos realizados.
 */
async function reventaTotales(from: string, to: string) {
  const { summary } = await buildReventaResumen(from, to);
  return {
    ingresos: toNumber(summary.totalVendidoDinero) + toNumber(summary.ventasMenusuales),
    egresos: toNumber(summary.egresosTotales),
  };
}

/** Tienda virtual: pedidos confirmados, con el envío incluido en el cobro. */
async function tiendaVirtualTotales(from: string, to: string) {
  const { data, error } = await (supabase as any)
    .from(PEDIDOS_TABLE)
    .select('estado, total, costo_envio, created_at')
    .eq('estado', 'confirmada')
    .gte('created_at', new Date(`${from}T00:00:00-03:00`).toISOString())
    .lte('created_at', new Date(`${to}T23:59:59.999-03:00`).toISOString());
  if (error) throw error;

  const ingresos = ((data ?? []) as any[]).reduce(
    (acc, pedido) => acc + toNumber(pedido.total) + toNumber(pedido.costo_envio),
    0,
  );
  return { ingresos, egresos: 0 };
}

/**
 * Despacho: facturación fiscal del mostrador (controlador fiscal).
 *
 * Va por la API en vez de consultar Supabase directo porque la agregación la
 * hace Postgres (`despacho_resumen`) y esa RPC corre con service role — la
 * misma fuente que muestra la sección Despacho, así los números no divergen.
 * Los anulados ya quedan fuera de `facturacion`. No tiene egresos propios.
 */
async function despachoTotales(from: string, to: string) {
  const respuesta = await fetch(`/api/despacho/resumen?desde=${from}&hasta=${to}`);
  const payload = await respuesta.json();
  if (!payload?.ok) throw new Error(payload?.error ?? 'No se pudo cargar el resumen de Despacho.');
  const kpis = payload.resumen?.kpis ?? {};
  // Sin comprobantes en el período no es "facturó cero": es que todavía no se
  // importó la cinta testigo. Se marca no disponible para no ensuciar el total.
  return {
    ingresos: toNumber(kpis.facturacion),
    egresos: 0,
    disponible: toNumber(kpis.tickets) > 0,
  };
}

const CARGADORES: Record<
  UnidadNegocioId,
  (from: string, to: string) => Promise<{ ingresos: number; egresos: number; disponible?: boolean }>
> = {
  fanzolato: fanzolatoTotales,
  reventa: reventaTotales,
  despacho: despachoTotales,
  tienda_virtual: tiendaVirtualTotales,
};

export async function buildResumenGlobal(year: number, month: number): Promise<ResumenGlobal> {
  const { from, to } = getMonthRange(year, month);

  const resultados = await Promise.allSettled(
    UNIDADES.map(({ id }) => CARGADORES[id](from, to)),
  );

  const unidades: ResumenUnidad[] = UNIDADES.map(({ id, nombre }, index) => {
    const resultado = resultados[index];
    if (resultado.status === 'rejected') {
      console.error(`Error cargando el resumen de ${nombre}:`, resultado.reason);
      return {
        id,
        nombre,
        ingresos: 0,
        egresos: 0,
        total: 0,
        disponible: false,
        error: 'No se pudieron cargar los datos.',
      };
    }
    const { ingresos, egresos, disponible = true } = resultado.value;
    return {
      id,
      nombre,
      ingresos,
      egresos,
      total: ingresos - egresos,
      disponible,
    };
  });

  const totales = unidades.reduce(
    (acc, unidad) => {
      if (!unidad.disponible) return acc;
      acc.ingresos += unidad.ingresos;
      acc.egresos += unidad.egresos;
      acc.total += unidad.total;
      return acc;
    },
    { ingresos: 0, egresos: 0, total: 0 },
  );

  return { unidades, totales };
}
