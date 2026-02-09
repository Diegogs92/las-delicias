'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChefHat,
  FileText,
  Package,
  Plus,
  Repeat,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ResumenCaja from '@/components/ResumenCaja';
import SkeletonLoader from '@/components/SkeletonLoader';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { DashboardKpi } from '@/components/DashboardKpi';

interface ResumenPedidos {
  pedidosTotales: number;
  entregados: number;
  pendientes: number;
  totalSandwiches: number;
  totalIngresos: number;
}

interface ResumenReventa {
  pedidosTotales: number;
  entregados: number;
  pendientes: number;
  totalCobrado: number;
}

interface EntregaDashboard {
  id: string;
  cliente: string;
  codigo: string;
  items: string;
  hora: string;
  estado: string;
  estadoClass: string;
  origen: 'pedidos' | 'reventa';
  origenClass: string;
}

interface CumpleEmpleado {
  id: string;
  nombre: string;
  apellido?: string | null;
  fecha_nacimiento: string;
}

interface NavStats {
  empleados: { count: number; faltasCount: number };
  stock: { totalItems: number; lowStockCount: number; totalValue: number };
  estadisticas: { monthRevenue: number; trend: string };
}

const resumenInicial: ResumenPedidos = {
  pedidosTotales: 0,
  entregados: 0,
  pendientes: 0,
  totalSandwiches: 0,
  totalIngresos: 0,
};

const resumenReventaInicial: ResumenReventa = {
  pedidosTotales: 0,
  entregados: 0,
  pendientes: 0,
  totalCobrado: 0,
};

function calcularResumen(pedidos: any[]): ResumenPedidos {
  if (!pedidos.length) return { ...resumenInicial };

  const pedidosTotales = pedidos.length;
  const entregados = pedidos.filter((p: any) => p.estado_pedido === 'Entregado').length;
  const pendientes = pedidosTotales - entregados;
  const totalSandwiches = pedidos.reduce((sum: number, p: any) => {
    const sandwiches = Array.isArray(p.sandwiches) ? p.sandwiches : [];
    return sum + sandwiches.reduce((s: number, sandwich: any) => s + Number(sandwich.cantidad ?? 0), 0);
  }, 0);
  const totalIngresos = pedidos.reduce((sum: number, p: any) => {
    const total = Number(p.precio_total ?? 0);
    const sena = Number(p.sena ?? 0);
    const saldoPagado = p.saldo_restante_pagado ? Math.max(0, total - sena) : 0;
    return sum + Math.max(0, sena) + saldoPagado;
  }, 0);

  return { pedidosTotales, entregados, pendientes, totalSandwiches, totalIngresos };
}

function calcularIngresos(pedidos: any[]): number {
  return pedidos.reduce((sum: number, p: any) => {
    const total = Number(p.precio_total ?? 0);
    const sena = Number(p.sena ?? 0);
    const saldoPagado = p.saldo_restante_pagado ? Math.max(0, total - sena) : 0;
    return sum + Math.max(0, sena) + saldoPagado;
  }, 0);
}

const buildItemsLabel = (sandwiches: Array<{ cantidad?: number | null; variedad?: string | null }> = []) => {
  if (!sandwiches.length) return '-';
  const parts = sandwiches
    .slice(0, 2)
    .map((item) => `${formatNumber(Number(item.cantidad ?? 0))}x ${item.variedad ?? 'Variedad'}`);
  if (sandwiches.length > 2) parts.push(`+${sandwiches.length - 2} mas`);
  return parts.join(', ');
};

const buildItemsLabelReventa = (
  items: Array<{ cantidad?: number | null; reventa_productos?: { nombre?: string | null } | null }> = [],
) => {
  if (!items.length) return '-';
  const parts = items
    .slice(0, 2)
    .map((item) => `${formatNumber(Number(item.cantidad ?? 0))}x ${item.reventa_productos?.nombre ?? 'Producto'}`);
  if (items.length > 2) parts.push(`+${items.length - 2} mas`);
  return parts.join(', ');
};

const formatHoraEntrega = (hora?: string | null) => {
  return formatHoraRetiroDisplay(hora ?? null) || 'Sin hora';
};

const getEstadoBadge = (estado?: string | null) => {
  const normalized = (estado ?? '').toLowerCase();
  if (normalized.includes('listo') || normalized.includes('entregado'))
    return { label: estado ?? 'Listo', className: 'bg-emerald-100 text-emerald-700' };
  if (normalized.includes('preparacion') || normalized.includes('cocina') || normalized.includes('horneando'))
    return { label: estado ?? 'En proceso', className: 'bg-amber-100 text-amber-700' };
  if (normalized.includes('cancelado'))
    return { label: estado ?? 'Cancelado', className: 'bg-rose-100 text-rose-700' };
  return { label: estado ?? 'Pendiente', className: 'bg-slate-100 text-slate-600' };
};

const getEstadoBadgeReventa = (entregado?: boolean | null) => {
  if (entregado) return { label: 'Entregado', className: 'bg-emerald-100 text-emerald-700' };
  return { label: 'Pendiente', className: 'bg-amber-100 text-amber-700' };
};

export default function Home() {
  const { isAdmin, isDeveloper, userName } = useAuth();
  const [resumenDia, setResumenDia] = useState<ResumenPedidos>(resumenInicial);
  const [resumenReventa, setResumenReventa] = useState<ResumenReventa>(resumenReventaInicial);
  const [loading, setLoading] = useState(true);
  const [entregasHoy, setEntregasHoy] = useState<EntregaDashboard[]>([]);
  const [cumplesHoy, setCumplesHoy] = useState<string[]>([]);
  const [showCumples, setShowCumples] = useState(true);
  const [navStats, setNavStats] = useState<NavStats>({
    empleados: { count: 0, faltasCount: 0 },
    stock: { totalItems: 0, lowStockCount: 0, totalValue: 0 },
    estadisticas: { monthRevenue: 0, trend: '' },
  });

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 20) return 'Buenas tardes';
    return 'Buenas noches';
  };

  useEffect(() => {
    void fetchDashboard();
  }, []);

  useEffect(() => {
    const fetchCumples = async () => {
      if (!isAdmin && !isDeveloper) return;
      const { data, error } = await supabase
        .from('empleados')
        .select('id, nombre, apellido, fecha_nacimiento')
        .not('fecha_nacimiento', 'is', null);

      if (error || !data) { setCumplesHoy([]); return; }
      const today = new Date();
      const month = today.getMonth() + 1;
      const day = today.getDate();
      const list = (data as CumpleEmpleado[]).filter((e) => {
        if (!e.fecha_nacimiento) return false;
        const [, m, d] = e.fecha_nacimiento.split('-').map(Number);
        return m === month && d === day;
      }).map((e) => (e.apellido ? `${e.apellido} ${e.nombre}` : e.nombre));
      setCumplesHoy(list);
      setShowCumples(true);
    };
    void fetchCumples();
  }, [isAdmin, isDeveloper]);

  const fetchDashboard = async () => {
    const hoy = new Date();
    const hoyStr = hoy.toISOString().split('T')[0];

    // Month boundaries for estadísticas
    const thisMonthStart = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().split('T')[0];
    const lastMonthStart = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1).toISOString().split('T')[0];
    const lastMonthEnd = new Date(hoy.getFullYear(), hoy.getMonth(), 0).toISOString().split('T')[0];

    setLoading(true);

    try {
      const [
        pedidosDiaRes,
        pedidosHoyRes,
        reventaDiaRes,
        // Nav card data (conditional)
        empleadosCountRes,
        periodoRes,
        materialsRes,
        thisMonthRes,
        lastMonthRes,
      ] = await Promise.all([
        supabase
          .from('pedidos')
          .select('id, estado_pedido, saldo_restante_pagado, precio_total, sena, sandwiches(cantidad)')
          .eq('fecha_retiro', hoyStr),
        supabase
          .from('pedidos')
          .select('id, codigo, estado_pedido, hora_retiro, created_at, cliente:clientes(apellido_nombre), sandwiches(cantidad, variedad)')
          .eq('fecha_retiro', hoyStr)
          .order('hora_retiro', { ascending: true, nullsFirst: true }),
        supabase
          .from('reventa_pedidos_dia')
          .select('id, pedido_reventa, entregado, monto_pagado, cliente:reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(nombre))')
          .eq('fecha_entrega', hoyStr),
        // Empleados count
        isAdmin
          ? supabase.from('empleados').select('*', { count: 'exact', head: true })
          : Promise.resolve({ count: 0, error: null }),
        // Periodo activo
        isAdmin
          ? (supabase as any).from('empleados_periodos').select('id').eq('abierto', true).single()
          : Promise.resolve({ data: null, error: null }),
        // Stock materials
        isDeveloper
          ? (supabase as any).from('raw_materials').select('id, quantity, min_stock, cost')
          : Promise.resolve({ data: null, error: null }),
        // This month revenue
        isAdmin
          ? supabase.from('pedidos').select('precio_total, sena, saldo_restante_pagado').gte('fecha_retiro', thisMonthStart)
          : Promise.resolve({ data: null, error: null }),
        // Last month revenue
        isAdmin
          ? supabase.from('pedidos').select('precio_total, sena, saldo_restante_pagado').gte('fecha_retiro', lastMonthStart).lte('fecha_retiro', lastMonthEnd)
          : Promise.resolve({ data: null, error: null }),
      ]);

      // Resumen del día
      if (!pedidosDiaRes.error && pedidosDiaRes.data) {
        setResumenDia(calcularResumen(pedidosDiaRes.data));
      } else {
        setResumenDia({ ...resumenInicial });
      }

      // Entregas de hoy (pedidos)
      const entregasPedidos: EntregaDashboard[] = [];
      if (!pedidosHoyRes.error && pedidosHoyRes.data) {
        (pedidosHoyRes.data as any[]).forEach((pedido) => {
          const badge = getEstadoBadge(pedido.estado_pedido);
          entregasPedidos.push({
            id: pedido.id,
            cliente: pedido.cliente?.apellido_nombre ?? 'Cliente',
            codigo: formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4)),
            items: buildItemsLabel(pedido.sandwiches ?? []),
            hora: formatHoraEntrega(pedido.hora_retiro),
            estado: badge.label,
            estadoClass: badge.className,
            origen: 'pedidos',
            origenClass: 'bg-slate-100 text-slate-700',
          });
        });
      }

      // Entregas de hoy (reventa) + resumen reventa
      const entregasReventa: EntregaDashboard[] = [];
      if (!reventaDiaRes.error && reventaDiaRes.data) {
        const pedidosReventa = reventaDiaRes.data as any[];
        const pedidosTotales = pedidosReventa.length;
        const entregados = pedidosReventa.filter((r) => Boolean(r.entregado)).length;
        const pendientes = pedidosTotales - entregados;
        const totalCobrado = pedidosReventa.reduce((acc, r) => acc + Number(r.monto_pagado ?? 0), 0);
        setResumenReventa({ pedidosTotales, entregados, pendientes, totalCobrado });

        pedidosReventa.forEach((pedido) => {
          const badge = getEstadoBadgeReventa(pedido.entregado);
          entregasReventa.push({
            id: pedido.id,
            cliente: pedido.cliente?.nombre ?? 'Cliente',
            codigo: pedido.pedido_reventa ? `R${pedido.pedido_reventa}` : pedido.id.slice(0, 6).toUpperCase(),
            items: buildItemsLabelReventa(pedido.items ?? []),
            hora: 'Sin hora',
            estado: badge.label,
            estadoClass: badge.className,
            origen: 'reventa',
            origenClass: 'bg-amber-100 text-amber-700',
          });
        });
      } else {
        setResumenReventa({ ...resumenReventaInicial });
      }

      setEntregasHoy([...entregasPedidos, ...entregasReventa].slice(0, 8));

      // === Nav card stats ===
      const newNavStats = { ...navStats };

      // Empleados
      if (isAdmin && empleadosCountRes) {
        newNavStats.empleados.count = (empleadosCountRes as any).count || 0;
      }

      // Faltas del periodo
      if (isAdmin && periodoRes && (periodoRes as any).data?.id) {
        const { data: faltasData } = await (supabase as any)
          .from('empleados_planilla_dias')
          .select('id')
          .eq('periodo_id', (periodoRes as any).data.id)
          .eq('trabajado', false);
        newNavStats.empleados.faltasCount = faltasData?.length || 0;
      }

      // Stock
      if (isDeveloper && materialsRes && (materialsRes as any).data) {
        const materials = (materialsRes as any).data as any[];
        newNavStats.stock.totalItems = materials.length;
        newNavStats.stock.lowStockCount = materials.filter((m: any) => m.quantity <= m.min_stock).length;
        newNavStats.stock.totalValue = materials.reduce((sum: number, m: any) => sum + (m.quantity * m.cost), 0);
      }

      // Estadísticas (monthly revenue + trend)
      if (isAdmin) {
        const thisMonthRev = thisMonthRes && !thisMonthRes.error && thisMonthRes.data
          ? calcularIngresos(thisMonthRes.data)
          : 0;
        const lastMonthRev = lastMonthRes && !lastMonthRes.error && lastMonthRes.data
          ? calcularIngresos(lastMonthRes.data)
          : 0;

        newNavStats.estadisticas.monthRevenue = thisMonthRev;
        if (lastMonthRev > 0) {
          const pct = ((thisMonthRev - lastMonthRev) / lastMonthRev) * 100;
          newNavStats.estadisticas.trend = `${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%`;
        } else {
          newNavStats.estadisticas.trend = '';
        }
      }

      setNavStats(newNavStats);
    } finally {
      setLoading(false);
    }
  };

  const hasNavCards = isAdmin || isDeveloper;

  return (
    <div className="max-w-screen-2xl mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
            Panel Principal
          </p>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            {getGreeting()}, {userName || 'Usuario'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
            {new Date().toLocaleDateString('es-AR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>
      </header>

      {/* Birthday banner */}
      {showCumples && cumplesHoy.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
          <div className="flex items-center gap-2 overflow-hidden">
            <Sparkles className="h-4 w-4" />
            <span className="font-semibold">Cumpleaños de hoy:</span>
            <div className="whitespace-nowrap">{cumplesHoy.join(' - ')}</div>
          </div>
          <button
            type="button"
            onClick={() => setShowCumples(false)}
            className="rounded-full border border-amber-300 p-1 text-amber-700 hover:bg-amber-100"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPIs clickables (3 cards) */}
      <section className="grid gap-4 md:grid-cols-3">
        {loading ? (
          [...Array(3)].map((_, i) => <SkeletonLoader key={`kpi-${i}`} type="metric" />)
        ) : (
          <>
            <Link href="/pedidos">
              <DashboardKpi
                label="Pedidos para hoy"
                value={formatNumber(resumenDia.pedidosTotales)}
                meta={resumenDia.pedidosTotales ? `${formatNumber(resumenDia.pendientes)} pendientes` : 'Sin pedidos'}
                icon={Package}
              />
            </Link>
            <Link href="/cocina">
              <DashboardKpi
                label="Pendientes en cocina"
                value={formatNumber(resumenDia.pendientes)}
                meta="Items por hornear"
                icon={ChefHat}
                accent="amber"
              />
            </Link>
            <Link href="/estadisticas">
              <DashboardKpi
                label="Ingresos de hoy"
                value={formatCurrency(resumenDia.totalIngresos)}
                meta="Cobros registrados"
                icon={TrendingUp}
                accent="emerald"
              />
            </Link>
          </>
        )}
      </section>

      {/* Entregas + Acciones Rápidas */}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_0.9fr]">
        {/* Entregas de hoy */}
        <section className="card">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
                Entregas
              </p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Programacion de Entregas de Hoy
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.25em] text-primary">
              <Link href="/pedidos" className="hover:underline">Ver pedidos</Link>
              <span className="text-slate-300">|</span>
              <Link href="/reventa" className="hover:underline">Ver reventa</Link>
            </div>
          </div>

          {loading ? (
            <SkeletonLoader type="table" />
          ) : entregasHoy.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-500 dark:border-dark-border dark:bg-dark-card">
              No hay entregas programadas para hoy.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-dark-border">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-[0.2em] text-slate-500 dark:bg-dark-card dark:text-dark-text-secondary">
                  <tr>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Pedido</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Hora</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {entregasHoy.map((entrega) => (
                    <tr key={entrega.id} className="border-t border-slate-100 dark:border-dark-border">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{entrega.cliente}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-dark-text-secondary">{entrega.codigo}</td>
                      <td className="px-4 py-3 text-slate-500 dark:text-dark-text-secondary">{entrega.items}</td>
                      <td className="px-4 py-3 text-slate-700 dark:text-dark-text">{entrega.hora}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${entrega.origenClass}`}>
                          {entrega.origen === 'reventa' ? 'Reventa' : 'Pedidos'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${entrega.estadoClass}`}>
                          {entrega.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Acciones Rápidas */}
        <aside>
          <div className="card">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Acciones Rápidas</h3>
            </div>
            <div className="space-y-2">
              <Link
                href="/nuevos-pedidos"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] dark:border-dark-border dark:bg-dark-card"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <Plus className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Nuevo Pedido</p>
                  <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Crear pedido nuevo</p>
                </div>
              </Link>
              <Link
                href="/cocina"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] dark:border-dark-border dark:bg-dark-card"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100">
                  <ChefHat className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Cocina</p>
                  <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Ver producción</p>
                </div>
              </Link>
              <Link
                href="/calendario"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] dark:border-dark-border dark:bg-dark-card"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100">
                  <CalendarDays className="h-5 w-5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Calendario</p>
                  <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Ver fechas</p>
                </div>
              </Link>
              {isAdmin && (
                <Link
                  href="/reportes"
                  className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700">
                    <FileText className="h-5 w-5 text-slate-600 dark:text-slate-300" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Reportes</p>
                    <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Análisis y PDFs</p>
                  </div>
                </Link>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Navigation Cards (role-filtered) */}
      {hasNavCards && (
        <section>
          <div className="mb-4">
            <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
              Secciones
            </p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Acceso Rápido</h2>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {[...Array(4)].map((_, i) => <SkeletonLoader key={`nav-${i}`} type="card" />)}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {/* Reventa */}
              {isAdmin && (
                <Link href="/reventa" className="group card hover:-translate-y-1 hover:shadow-lg transition-all duration-200 active:scale-[0.98]">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                      <Repeat className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-slate-500 dark:text-dark-text-secondary">Reventa</p>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">Gestión Reventa</h3>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Pedidos hoy</span>
                      <span className="text-xl font-bold text-slate-900 dark:text-white">{formatNumber(resumenReventa.pedidosTotales)}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Pendientes</span>
                      <span className="text-lg font-semibold text-amber-600">{formatNumber(resumenReventa.pendientes)}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Cobrado</span>
                      <span className="text-lg font-semibold text-emerald-600">{formatCurrency(resumenReventa.totalCobrado)}</span>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-dark-border flex items-center justify-between text-primary group-hover:text-primary-dark transition-colors">
                    <span className="text-sm font-semibold">Ver detalles</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                </Link>
              )}

              {/* Empleados */}
              {isAdmin && (
                <Link href="/empleados" className="group card hover:-translate-y-1 hover:shadow-lg transition-all duration-200 active:scale-[0.98]">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                      <Users className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-slate-500 dark:text-dark-text-secondary">Personal</p>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">Empleados</h3>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Total empleados</span>
                      <span className="text-xl font-bold text-slate-900 dark:text-white">{formatNumber(navStats.empleados.count)}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Faltas del periodo</span>
                      <span className={`text-lg font-semibold ${navStats.empleados.faltasCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatNumber(navStats.empleados.faltasCount)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-dark-border flex items-center justify-between text-primary group-hover:text-primary-dark transition-colors">
                    <span className="text-sm font-semibold">Gestionar</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                </Link>
              )}

              {/* Estadísticas */}
              {isAdmin && (
                <Link href="/estadisticas" className="group card hover:-translate-y-1 hover:shadow-lg transition-all duration-200 active:scale-[0.98]">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <BarChart3 className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-slate-500 dark:text-dark-text-secondary">Análisis</p>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">Estadísticas</h3>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Ingresos del mes</span>
                      <span className="text-xl font-bold text-slate-900 dark:text-white">{formatCurrency(navStats.estadisticas.monthRevenue)}</span>
                    </div>
                    {navStats.estadisticas.trend && (
                      <div className="flex justify-between items-baseline">
                        <span className="text-sm text-slate-600 dark:text-slate-400">vs mes anterior</span>
                        <span className={`text-lg font-semibold ${navStats.estadisticas.trend.startsWith('+') ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {navStats.estadisticas.trend}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-dark-border flex items-center justify-between text-primary group-hover:text-primary-dark transition-colors">
                    <span className="text-sm font-semibold">Ver reportes</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                </Link>
              )}

              {/* Stock */}
              {isDeveloper && (
                <Link href="/stock" className="group card hover:-translate-y-1 hover:shadow-lg transition-all duration-200 active:scale-[0.98]">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
                      <Package className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-slate-500 dark:text-dark-text-secondary">Inventario</p>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">Stock</h3>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Items totales</span>
                      <span className="text-xl font-bold text-slate-900 dark:text-white">{formatNumber(navStats.stock.totalItems)}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Bajo mínimo</span>
                      <span className={`text-lg font-semibold ${navStats.stock.lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {formatNumber(navStats.stock.lowStockCount)}
                      </span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Valor total</span>
                      <span className="text-lg font-semibold text-slate-900 dark:text-white">{formatCurrency(navStats.stock.totalValue)}</span>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-dark-border flex items-center justify-between text-primary group-hover:text-primary-dark transition-colors">
                    <span className="text-sm font-semibold">Ver inventario</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                </Link>
              )}
            </div>
          )}
        </section>
      )}

      {/* Resumen Caja */}
      <ResumenCaja />
    </div>
  );
}
