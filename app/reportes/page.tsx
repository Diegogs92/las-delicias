'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, FileText } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import Link from 'next/link';

const todayISO = new Date().toISOString().split('T')[0];
const now = new Date();
const monthNames = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const getMonthRange = (year: number, month: number) => {
  const from = new Date(year, month, 1);
  const to = new Date(year, month + 1, 0);
  return { from: toIso(from), to: toIso(to) };
};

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
  const { isAdmin } = useAuth();
  const [date, setDate] = useState(todayISO);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isWorkingMov, setIsWorkingMov] = useState(false);
  const [isWorkingEnt, setIsWorkingEnt] = useState(false);
  const [isWorkingRev, setIsWorkingRev] = useState(false);
  const [revFrom, setRevFrom] = useState(weekStart);
  const [revTo, setRevTo] = useState(weekEnd);
  const [revMonth, setRevMonth] = useState(now.getMonth());
  const [revYear, setRevYear] = useState(now.getFullYear());

  const disableMovimientos = useMemo(() => !date || isWorkingMov, [date, isWorkingMov]);
  const disableEntregas = useMemo(() => !date || isWorkingEnt, [date, isWorkingEnt]);
  const disableReventaSemanal = useMemo(() => !revFrom || !revTo || isWorkingRev, [revFrom, revTo, isWorkingRev]);
  const disableReventaMensual = useMemo(() => isWorkingRev, [isWorkingRev]);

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
      'id, fecha_entrega, entregado, monto_pagado, items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';

    const { data: pedidosData, error: pedidosError } = await (supabase as any)
      .from('reventa_pedidos_dia')
      .select(pedidoSelect)
      .gte('fecha_entrega', from)
      .lte('fecha_entrega', to);
    if (pedidosError) throw pedidosError;

    const { data: devolucionesData, error: devolucionesError } = await (supabase as any)
      .from('reventa_pedido_movimientos')
      .select('id, fecha_entrega, tipo, cantidad, precio_unitario, subtotal')
      .eq('tipo', 'devolucion')
      .gte('fecha_entrega', from)
      .lte('fecha_entrega', to);
    if (devolucionesError) throw devolucionesError;

    let { data: egresosData, error: egresosError } = await (supabase as any)
      .from('reventa_egresos')
      .select('id, fecha, concepto, monto, egreso_realizado')
      .gte('fecha', from)
      .lte('fecha', to);

    if (egresosError) {
      const fallback = await (supabase as any)
        .from('reventa_egresos')
        .select('id, fecha, concepto, monto')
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
    let mercaderiaEntregadaProductos = 0;
    let mercaderiaEntregadaDinero = 0;

    pedidos.forEach((pedido) => {
      const qtyItems = (pedido.items ?? []).reduce((acc: number, item: any) => acc + Number(item.cantidad ?? 0), 0);
      const qtyPromos = (pedido.promos ?? []).reduce((acc: number, promo: any) => acc + Number(promo.cantidad ?? 0), 0);
      const productos = qtyItems + qtyPromos;
      const dineroCalculado = calcularTotalPedido(pedido);
      const dinero = Number(pedido.monto_pagado ?? dineroCalculado);

      totalVendidoProductos += productos;
      totalVendidoDinero += dinero;

      if (pedido.entregado) {
        mercaderiaEntregadaProductos += productos;
        mercaderiaEntregadaDinero += dinero;
      }
    });

    const mercaderiaDevueltaProductos = devoluciones.reduce((acc: number, item: any) => acc + Number(item.cantidad ?? 0), 0);
    const mercaderiaDevueltaDinero = devoluciones.reduce((acc: number, item: any) => {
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
        egresosTotales,
        mercaderiaEntregadaProductos,
        mercaderiaEntregadaDinero,
        mercaderiaDevueltaProductos,
        mercaderiaDevueltaDinero,
      },
      egresosPorConcepto,
    };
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

  const triggerReventaDownload = async (mode: 'semanal' | 'mensual') => {
    setIsWorkingRev(true);
    setError(null);
    setStatus(null);
    try {
      const range = mode === 'mensual' ? getMonthRange(revYear, revMonth) : { from: revFrom, to: revTo };
      if (range.from > range.to) throw new Error('La fecha desde no puede ser mayor que la fecha hasta.');

      const { summary, egresosPorConcepto } = await buildReventaResumenPeriodo(range.from, range.to);
      const period =
        mode === 'mensual'
          ? `${monthNames[revMonth]} ${revYear}`
          : `${new Date(`${range.from}T00:00:00`).toLocaleDateString('es-AR')} - ${new Date(`${range.to}T00:00:00`).toLocaleDateString('es-AR')}`;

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
      setStatus(`Reporte de reventa (${mode}) enviado a impresión.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar el reporte de reventa.');
    } finally {
      setIsWorkingRev(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto mt-10 card">
        <p className="text-lg font-semibold text-primary-dark dark:text-white">
          Solo el administrador puede ver esta sección de reportes.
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
            <p className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Reporte semanal</p>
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
              disabled={disableReventaSemanal}
              onClick={() => void triggerReventaDownload('semanal')}
              className="btn-secondary mt-2 inline-flex items-center gap-2"
            >
              <CalendarDays className="h-4 w-4" />
              {isWorkingRev ? 'Generando...' : 'Imprimir semanal'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <p className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Reporte mensual</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex flex-col">
                <span className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Mes</span>
                <select value={revMonth} onChange={(e) => setRevMonth(Number(e.target.value))} className="input-field">
                  {monthNames.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col">
                <span className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Año</span>
                <input
                  type="number"
                  value={revYear}
                  onChange={(e) => setRevYear(Number(e.target.value) || now.getFullYear())}
                  className="input-field"
                />
              </label>
            </div>
            <button
              disabled={disableReventaMensual}
              onClick={() => void triggerReventaDownload('mensual')}
              className="btn-secondary mt-2 inline-flex items-center gap-2"
            >
              <CalendarDays className="h-4 w-4" />
              {isWorkingRev ? 'Generando...' : 'Imprimir mensual'}
            </button>
          </div>
        </section>
      </div>

      <section className="card space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Empleados</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Los reportes de empleados se mantienen en su módulo original y también están accesibles desde acá.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/empleados?openPrintReport=from-reportes" className="btn-primary inline-flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Imprimir reporte empleados
          </Link>
          <Link href="/empleados" className="btn-secondary inline-flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Ir a reportes de empleados
          </Link>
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
    </div>
  );
}
