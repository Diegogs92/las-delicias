'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, FileText, BarChart2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

type CompDataPoint = {
  label: string;
  totalVendido: number;
  mercaderiaEntregada: number;
  egresosTotales: number;
};

const formatMiles = (v: number) =>
  v >= 1_000_000
    ? `$${(v / 1_000_000).toFixed(1)}M`
    : v >= 1_000
    ? `$${(v / 1_000).toFixed(0)}k`
    : `$${v}`;

const formatCurrencyTooltip = (v: number) =>
  `$${Number(v).toLocaleString('es-AR')}`;

const todayISO = new Date().toISOString().split('T')[0];

const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;


const weekStart = (() => {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toIso(d);
})();

const weekEnd = (() => {
  const d = new Date(weekStart);
  d.setDate(d.getDate() + 6);
  return toIso(d);
})();

export default function ReportesPage() {
  const { isAdmin, isReader } = useAuth();
  const canView = isAdmin || isReader;
  const router = useRouter();
  const [date, setDate] = useState(todayISO);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isWorkingMov, setIsWorkingMov] = useState(false);
  const [isWorkingEnt, setIsWorkingEnt] = useState(false);
  const [isWorkingRev, setIsWorkingRev] = useState(false);
  const [revFrom, setRevFrom] = useState(weekStart);
  const [revTo, setRevTo] = useState(weekEnd);
  const [compMode, setCompMode] = useState<'mensual' | 'anual' | null>(null);
  const [compData, setCompData] = useState<CompDataPoint[]>([]);
  const [loadingComp, setLoadingComp] = useState(false);

  const disableMovimientos = useMemo(() => !date || isWorkingMov, [date, isWorkingMov]);
  const disableEntregas = useMemo(() => !date || isWorkingEnt, [date, isWorkingEnt]);
  const disableReventa = useMemo(() => !revFrom || !revTo || isWorkingRev, [revFrom, revTo, isWorkingRev]);

  const printBlob = async (response: Response) => {
    if (!response.ok) {
      const details = await response.text();
      throw new Error(details || 'No se pudo generar el reporte.');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.src = url;
    document.body.appendChild(iframe);

    const cleanup = () => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      URL.revokeObjectURL(url);
    };

    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(cleanup, 4000);
      }
    };
    setTimeout(cleanup, 30000);
  };

  const calcularTotalPedido = (pedido: any) => {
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

  const buildReventaResumenPeriodo = async (from: string, to: string) => {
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

    const pedidos = (pedidosData ?? []) as any[];
    const devoluciones = (devolucionesData ?? []) as any[];
    const egresos = (egresosData ?? []) as any[];

    let totalVendidoProductos = 0;
    let totalVendidoDinero = 0;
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
    totalVendidoDinero = totalVendidoCadetesDinero + totalVendidoLocalDinero;
    const mercaderiaEntregadaDinero = mercaderiaEntregadaFanzolatoDinero + mercaderiaEntregadaCantinaDinero;

    const mercaderiaDevueltaProductos = devoluciones.reduce((acc: number, item: any) => acc + Number(item.cantidad ?? 0), 0);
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
  };

  const buildComparacionData = async (mode: 'mensual' | 'anual'): Promise<CompDataPoint[]> => {
    const now = new Date();
    let from: string, to: string;

    if (mode === 'mensual') {
      const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
      from = toIso(start);
      to = toIso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    } else {
      from = `${now.getFullYear() - 2}-01-01`;
      to = `${now.getFullYear()}-12-31`;
    }

    const pedidoSelect =
      'fecha_entrega, entregado, cadete_id, monto_pagado, cliente:reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';

    const [pedidosRes, egresosRes] = await Promise.all([
      (supabase as any).from('reventa_pedidos_dia').select(pedidoSelect).gte('fecha_entrega', from).lte('fecha_entrega', to),
      (supabase as any).from('reventa_egresos').select('fecha, monto, egreso_realizado').gte('fecha', from).lte('fecha', to),
    ]);
    if (pedidosRes.error) throw pedidosRes.error;
    if (egresosRes.error) throw egresosRes.error;

    const getKey = (dateStr: string) => {
      const d = new Date(dateStr + 'T00:00:00');
      return mode === 'mensual'
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        : String(d.getFullYear());
    };

    const vendidoMap: Record<string, number> = {};
    const mercaderiaMap: Record<string, number> = {};
    const egresosMap: Record<string, number> = {};

    (pedidosRes.data ?? []).forEach((pedido: any) => {
      if (!pedido.entregado) return;
      const key = getKey(pedido.fecha_entrega);
      const dinero = Number(pedido.monto_pagado ?? calcularTotalPedido(pedido));
      vendidoMap[key] = (vendidoMap[key] ?? 0) + dinero;
      const nombre = String(pedido.cliente?.nombre ?? '').trim().toLowerCase();
      if (nombre === 'fanzolato' || nombre === 'cantina') {
        mercaderiaMap[key] = (mercaderiaMap[key] ?? 0) + dinero;
      }
    });

    (egresosRes.data ?? []).forEach((egreso: any) => {
      const realizado = egreso.egreso_realizado === true || egreso.egreso_realizado == null;
      if (!realizado) return;
      const key = getKey(egreso.fecha);
      egresosMap[key] = (egresosMap[key] ?? 0) + Number(egreso.monto ?? 0);
    });

    const allKeys = Array.from(new Set([...Object.keys(vendidoMap), ...Object.keys(egresosMap)])).sort();

    return allKeys.map((key) => {
      const label =
        mode === 'mensual'
          ? new Date(key + '-01T00:00:00').toLocaleDateString('es-AR', { month: 'short', year: '2-digit' }).toUpperCase()
          : key;
      return {
        label,
        totalVendido: vendidoMap[key] ?? 0,
        mercaderiaEntregada: mercaderiaMap[key] ?? 0,
        egresosTotales: egresosMap[key] ?? 0,
      };
    });
  };

  const [compModalOpen, setCompModalOpen] = useState(false);

  const handleComparacion = async (mode: 'mensual' | 'anual') => {
    setCompMode(mode);
    setCompModalOpen(true);
    setCompData([]);
    setLoadingComp(true);
    setError(null);
    try {
      const data = await buildComparacionData(mode);
      setCompData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar comparación.');
    } finally {
      setLoadingComp(false);
    }
  };

  const triggerMovimientosDownload = async () => {
    if (!date) return;
    setIsWorkingMov(true);
    setError(null);
    setStatus(null);
    try {
      const params = new URLSearchParams({ date, persist: 'true' });
      const response = await fetch(`/api/reportes/movimientos/pdf?${params.toString()}`);
      await printBlob(response);
      setStatus('Reporte de movimientos enviado a impresión.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar el reporte.');
    } finally {
      setIsWorkingMov(false);
    }
  };

  const triggerEntregasDownload = async () => {
    if (!date) return;
    setIsWorkingEnt(true);
    setError(null);
    setStatus(null);
    try {
      const params = new URLSearchParams({ date });
      const response = await fetch(`/api/reportes/entregas/pdf?${params.toString()}`);
      await printBlob(response);
      setStatus('Reporte de entregas enviado a impresión.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar el reporte.');
    } finally {
      setIsWorkingEnt(false);
    }
  };

  const triggerReventaDownload = async () => {
    setIsWorkingRev(true);
    setError(null);
    setStatus(null);
    try {
      const range = { from: revFrom, to: revTo };
      if (range.from > range.to) throw new Error('La fecha desde no puede ser mayor que la fecha hasta.');

      const { summary, egresosPorConcepto } = await buildReventaResumenPeriodo(range.from, range.to);
      const period = `${new Date(`${range.from}T00:00:00`).toLocaleDateString('es-AR')} - ${new Date(`${range.to}T00:00:00`).toLocaleDateString('es-AR')}`;

      const response = await fetch('/api/reportes/reventa/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          period,
          generatedAt: new Date().toLocaleString('es-AR'),
          summary,
          egresosPorConcepto,
        }),
      });

      await printBlob(response);
      setStatus('Reporte de reventa enviado a impresión.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar el reporte de reventa.');
    } finally {
      setIsWorkingRev(false);
    }
  };

  if (!canView) {
    return (
      <div className="max-w-3xl mx-auto mt-10 card">
        <p className="text-lg font-semibold text-primary-dark dark:text-white">
          Solo administrador, desarrollador o lector puede ver esta sección de reportes.
        </p>
      </div>
    );
  }

  return (
    <div className="app-module max-w-7xl mx-auto space-y-4">
      <header className="module-hero space-y-1">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-primary dark:text-dark-accent" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Reportes</h1>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Centraliza reportes diarios y de reventa en una sola sección.
        </p>
      </header>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Sanguchitos</h2>
          <label className="flex flex-col">
            <span className="mb-1 text-xs font-semibold text-primary-dark dark:text-white">Fecha objetivo</span>
            <input type="date" value={date} max={todayISO} onChange={(e) => setDate(e.target.value)} className="input-field" />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              disabled={disableMovimientos}
              onClick={() => void triggerMovimientosDownload()}
              className="btn-primary w-full inline-flex items-center justify-center gap-2"
            >
              <FileText className="w-4 h-4" />
              {isWorkingMov ? 'Generando...' : 'Imprimir movimientos'}
            </button>
            <button
              disabled={disableEntregas}
              onClick={() => void triggerEntregasDownload()}
              className="btn-primary w-full inline-flex items-center justify-center gap-2"
            >
              <FileText className="w-4 h-4" />
              {isWorkingEnt ? 'Generando...' : 'Imprimir entregas'}
            </button>
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Reventa</h2>

          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex flex-col">
                <span className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Desde</span>
                <input type="date" value={revFrom} onChange={(e) => setRevFrom(e.target.value)} className="input-field" />
              </label>
              <label className="flex flex-col">
                <span className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Hasta</span>
                <input type="date" value={revTo} onChange={(e) => setRevTo(e.target.value)} className="input-field" />
              </label>
            </div>
            <button
              disabled={disableReventa}
              onClick={() => void triggerReventaDownload()}
              className="btn-secondary mt-2 inline-flex items-center gap-2"
            >
              <CalendarDays className="h-4 w-4" />
              {isWorkingRev ? 'Generando...' : 'Imprimir reporte'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700 space-y-2">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Comparación</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleComparacion('mensual')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                Mensual
              </button>
              <button
                type="button"
                onClick={() => void handleComparacion('anual')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                Anual
              </button>
            </div>
          </div>
        </section>
      </div>

      <section className="card space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Empleados</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Los reportes de empleados se mantienen en su módulo original y también están accesibles desde acá.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => router.push(`/empleados?openPrintReport=from-reportes-${Date.now()}`)}
            className="btn-primary inline-flex items-center gap-2"
          >
            <FileText className="h-4 w-4" />
            Imprimir reporte empleados
          </button>
        </div>
      </section>

      <div className="space-y-2">
        {status && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-900/30 dark:text-emerald-200">
            {status}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-900/30 dark:text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Modal comparación */}
      {compModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCompModalOpen(false)}
        >
          <div
            className="relative w-full max-w-3xl rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-primary dark:text-dark-accent" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Comparación {compMode === 'mensual' ? 'mensual' : 'anual'} — Reventa
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleComparacion('mensual')}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                    compMode === 'mensual'
                      ? 'border-primary bg-primary/10 text-primary dark:border-dark-accent dark:text-dark-accent'
                      : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'
                  }`}
                >
                  Mensual
                </button>
                <button
                  type="button"
                  onClick={() => void handleComparacion('anual')}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                    compMode === 'anual'
                      ? 'border-primary bg-primary/10 text-primary dark:border-dark-accent dark:text-dark-accent'
                      : 'border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400'
                  }`}
                >
                  Anual
                </button>
                <button
                  type="button"
                  onClick={() => setCompModalOpen(false)}
                  className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-5">
              {loadingComp ? (
                <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  Cargando datos...
                </div>
              ) : compData.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  Sin datos para el período.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <div style={{ minWidth: Math.max(500, compData.length * 80) }}>
                    <ResponsiveContainer width="100%" height={320}>
                      <BarChart data={compData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tickFormatter={formatMiles} tick={{ fontSize: 11 }} width={60} />
                        <Tooltip
                          formatter={(value: number) => formatCurrencyTooltip(value)}
                          contentStyle={{ fontSize: 12 }}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="totalVendido" name="Total vendido" fill="#16a34a" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="mercaderiaEntregada" name="Mercadería entregada" fill="#4ade80" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="egresosTotales" name="Egresos totales" fill="#dc2626" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
