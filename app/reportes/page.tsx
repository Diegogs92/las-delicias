'use client';

import { useMemo, useState } from 'react';
import { BarChart2, CalendarDays, FileText, TrendingUp, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

type CompDataPoint = {
  label: string;
  totalVendido: number;
  ventasMenusuales: number;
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

const MESES_EJERCICIO = [
  { value: 1, label: 'Enero' }, { value: 2, label: 'Febrero' }, { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' }, { value: 5, label: 'Mayo' }, { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' }, { value: 8, label: 'Agosto' }, { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' }, { value: 11, label: 'Noviembre' }, { value: 12, label: 'Diciembre' },
];

const INGRESO_CONCEPTOS_SET = new Set(['cierre z', 'ingreso', 'cierre z don bosco', 'cierre z yerba buena', 'reventa']);
const isIngresoGasto = (g: { concepto?: string; forma_pago?: string }) =>
  INGRESO_CONCEPTOS_SET.has(String(g.concepto ?? '').trim().toLowerCase()) ||
  String(g.forma_pago ?? '').trim() === '-';

type EjercicioData = {
  ventasReventa: number;
  ventasMenusuales: number;
  ventasSanguchitos: number;
  ventasTiendaVirtual: number;
  egresosReventa: number;
  ingresosContabilidad: number;
  egresosContabilidad: number;
  resultado: number;
};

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
  const { isAdmin, isEstudio } = useAuth();
  const canView = isAdmin || isEstudio;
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

  const nowEj = new Date();
  const [ejercicioModalOpen, setEjercicioModalOpen] = useState(false);
  const [ejercicioMode, setEjercicioMode] = useState<'mensual' | 'anual'>('mensual');
  const [ejercicioAnio, setEjercicioAnio] = useState(nowEj.getFullYear());
  const [ejercicioMes, setEjercicioMes] = useState(nowEj.getMonth() + 1);
  const [ejercicioData, setEjercicioData] = useState<EjercicioData | null>(null);
  const [ejercicioLoading, setEjercicioLoading] = useState(false);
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

  const calcularEjercicio = async () => {
    setEjercicioLoading(true);
    setEjercicioData(null);
    try {
      const from = ejercicioMode === 'mensual'
        ? `${ejercicioAnio}-${String(ejercicioMes).padStart(2, '0')}-01`
        : `${ejercicioAnio}-01-01`;
      const to = ejercicioMode === 'mensual'
        ? `${ejercicioAnio}-${String(ejercicioMes).padStart(2, '0')}-${String(new Date(ejercicioAnio, ejercicioMes, 0).getDate()).padStart(2, '0')}`
        : `${ejercicioAnio}-12-31`;

      const pedidoSelect = 'entregado, cadete_id, monto_pagado, items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';

      const [pedidosReventaRes, salonRes, sanguchitosRes, egresosReventaRes, gastosRes, tvRes] = await Promise.all([
        (supabase as any).from('reventa_pedidos_dia').select(pedidoSelect).gte('fecha_entrega', from).lte('fecha_entrega', to),
        (supabase as any).from('reventa_pagos_salon_historial').select('monto_pagado').gte('mes', from).lte('mes', to),
        (supabase as any).from('pedidos').select('precio_total').gte('fecha_retiro', from).lte('fecha_retiro', to),
        (supabase as any).from('reventa_egresos').select('monto, egreso_realizado').gte('fecha', from).lte('fecha', to),
        (supabase as any).from('gastos').select('monto, concepto, forma_pago').gte('fecha', from).lte('fecha', to),
        (supabase as any).from('comentarios').select('mensaje').eq('autor_usuario', 'tienda_virtual_order').gte('created_at', `${from}T00:00:00`).lte('created_at', `${to}T23:59:59`),
      ]);

      let ventasReventa = 0;
      (pedidosReventaRes.data ?? []).forEach((p: any) => {
        if (!p.entregado) return;
        const calcTotal = (p.items ?? []).reduce((a: number, i: any) => a + Number(i.cantidad ?? 0) * Number(i.reventa_productos?.precio ?? 0), 0)
          + (p.promos ?? []).reduce((a: number, pr: any) => a + Number(pr.cantidad ?? 0) * Number(pr.promocion?.precio ?? 0), 0);
        ventasReventa += p.cadete_id ? Number(p.monto_pagado ?? 0) : Number(p.monto_pagado ?? calcTotal);
      });

      const ventasMenusuales = (salonRes.data ?? []).reduce((a: number, r: any) => a + Number(r.monto_pagado ?? 0), 0);
      const ventasSanguchitos = (sanguchitosRes.data ?? []).reduce((a: number, r: any) => a + Number(r.precio_total ?? 0), 0);

      const egresosReventa = (egresosReventaRes.data ?? []).reduce((a: number, r: any) => {
        const realizado = r.egreso_realizado === true || r.egreso_realizado == null;
        return realizado ? a + Number(r.monto ?? 0) : a;
      }, 0);

      let ingresosContabilidad = 0, egresosContabilidad = 0;
      (gastosRes.data ?? []).forEach((g: any) => {
        const monto = Number(g.monto ?? 0);
        if (isIngresoGasto(g)) ingresosContabilidad += monto;
        else egresosContabilidad += monto;
      });

      let ventasTiendaVirtual = 0;
      (tvRes.data ?? []).forEach((row: any) => {
        const msg = String(row.mensaje ?? '');
        if (!msg.startsWith('TV_ORDER:')) return;
        try {
          const order = JSON.parse(msg.slice('TV_ORDER:'.length));
          if (order?.estado === 'confirmada') ventasTiendaVirtual += Number(order.total ?? 0) + Number(order.costoEnvio ?? 0);
        } catch { /* ignorar */ }
      });

      const resultado = ventasReventa + ventasMenusuales + ventasSanguchitos + ventasTiendaVirtual - egresosReventa + ingresosContabilidad - egresosContabilidad;
      setEjercicioData({ ventasReventa, ventasMenusuales, ventasSanguchitos, ventasTiendaVirtual, egresosReventa, ingresosContabilidad, egresosContabilidad, resultado });
    } catch (err) {
      console.error('Error calculando ejercicio:', err);
      setError(err instanceof Error ? err.message : 'Error al calcular el ejercicio.');
    } finally {
      setEjercicioLoading(false);
    }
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

    const { data: salonData } = await (supabase as any)
      .from('reventa_pagos_salon_historial')
      .select('monto_pagado')
      .gte('mes', from)
      .lte('mes', to);

    const { data: salonPedidosData, error: salonPedidosError } = await (supabase as any)
      .from('reventa_pedidos_salon')
      .select('id, fecha, items:reventa_pedido_salon_items(cantidad, precio)')
      .gte('fecha', from)
      .lte('fecha', to);
    if (salonPedidosError) throw salonPedidosError;

    const pedidos = (pedidosData ?? []) as any[];
    const devoluciones = (devolucionesData ?? []) as any[];
    const egresos = (egresosData ?? []) as any[];
    const salonPedidos = (salonPedidosData ?? []) as any[];
    const ventasMenusuales = ((salonData ?? []) as any[]).reduce((a: number, r: any) => a + Number(r.monto_pagado ?? 0), 0);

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
    salonPedidos.forEach((pedido) => {
      const items = Array.isArray(pedido.items) ? pedido.items : [];
      const productos = items.reduce((acc: number, item: any) => acc + Number(item.cantidad ?? 0), 0);
      const dinero = items.reduce(
        (acc: number, item: any) => acc + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
        0
      );
      mercaderiaEntregadaProductos += productos;
      mercaderiaEntregadaCantinaDinero += dinero;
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
  };

  const buildComparacionData = async (mode: 'mensual' | 'anual'): Promise<CompDataPoint[]> => {
    const now = new Date();
    const periods: Array<{ from: string; to: string; label: string }> = [];

    if (mode === 'mensual') {
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const from = toIso(d);
        const to = toIso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
        const label = d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' }).toUpperCase();
        periods.push({ from, to, label });
      }
    } else {
      // Compara el período seleccionado contra el mismo período del año anterior
      const shiftYear = (iso: string, delta: number) => {
        const d = new Date(`${iso}T00:00:00`);
        d.setFullYear(d.getFullYear() + delta);
        return toIso(d);
      };
      const currentYear = new Date(`${revFrom}T00:00:00`).getFullYear();
      periods.push({ from: shiftYear(revFrom, -1), to: shiftYear(revTo, -1), label: String(currentYear - 1) });
      periods.push({ from: revFrom, to: revTo, label: String(currentYear) });
    }

    const results = await Promise.all(
      periods.map(async ({ from, to, label }) => {
        const { summary } = await buildReventaResumenPeriodo(from, to);
        return {
          label,
          totalVendido: summary.totalVendidoDinero,
          ventasMenusuales: summary.ventasMenusuales,
          mercaderiaEntregada: summary.mercaderiaEntregadaDinero,
          egresosTotales: summary.egresosTotales,
        };
      })
    );

    return results.filter((p) => p.totalVendido > 0 || p.mercaderiaEntregada > 0 || p.egresosTotales > 0);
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
      <header className="module-hero flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary dark:text-dark-accent" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Reportes</h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Centraliza reportes diarios y de reventa en una sola sección.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEjercicioModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <TrendingUp className="h-4 w-4 text-primary dark:text-dark-accent" />
          Resultados de ejercicios
        </button>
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
                        <Bar dataKey="ventasMenusuales" name="Clientes mensuales" fill="#2563eb" radius={[3, 3, 0, 0]} />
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

      {/* Modal: Resultados de ejercicios */}
      {ejercicioModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={() => setEjercicioModalOpen(false)}>
          <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 pt-5 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary dark:text-dark-accent" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Resultados de ejercicios</h2>
              </div>
              <button type="button" onClick={() => setEjercicioModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex overflow-hidden rounded-lg border border-slate-200 text-sm font-medium dark:border-slate-700">
                  {(['mensual', 'anual'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => { setEjercicioMode(m); setEjercicioData(null); }}
                      className={`px-4 py-2 transition ${ejercicioMode === m ? 'bg-primary text-white' : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}
                    >
                      {m === 'mensual' ? 'Mensual' : 'Anual'}
                    </button>
                  ))}
                </div>

                {ejercicioMode === 'mensual' && (
                  <select
                    value={ejercicioMes}
                    onChange={(e) => { setEjercicioMes(Number(e.target.value)); setEjercicioData(null); }}
                    className="input-field w-36"
                  >
                    {MESES_EJERCICIO.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                )}

                <select
                  value={ejercicioAnio}
                  onChange={(e) => { setEjercicioAnio(Number(e.target.value)); setEjercicioData(null); }}
                  className="input-field w-24"
                >
                  {Array.from({ length: 5 }, (_, i) => nowEj.getFullYear() - 2 + i).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => void calcularEjercicio()}
                  disabled={ejercicioLoading}
                  className="btn-primary"
                >
                  {ejercicioLoading ? 'Calculando...' : 'Calcular'}
                </button>
              </div>

              {ejercicioData && (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                  <table className="min-w-full text-sm">
                    <tbody>
                      {[
                        { label: 'Ventas Reventa', valor: ejercicioData.ventasReventa, signo: '+' },
                        { label: 'Ventas Clientes mensuales', valor: ejercicioData.ventasMenusuales, signo: '+' },
                        { label: 'Ventas Sanguchitos', valor: ejercicioData.ventasSanguchitos, signo: '+' },
                        { label: 'Ventas Tienda virtual', valor: ejercicioData.ventasTiendaVirtual, signo: '+' },
                        { label: 'Egresos Reventa', valor: ejercicioData.egresosReventa, signo: '−' },
                        { label: 'Ingresos Contabilidad', valor: ejercicioData.ingresosContabilidad, signo: '+' },
                        { label: 'Egresos Contabilidad', valor: ejercicioData.egresosContabilidad, signo: '−' },
                      ].map(({ label, valor, signo }) => (
                        <tr key={label} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{label}</td>
                          <td className={`px-4 py-2.5 text-right font-medium ${signo === '+' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                            {signo} {new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(valor)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50 dark:bg-slate-800/50">
                        <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">Resultado del ejercicio</td>
                        <td className={`px-4 py-3 text-right text-base font-bold ${ejercicioData.resultado >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                          {new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(ejercicioData.resultado)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
