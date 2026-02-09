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
      {/* TIER 1: Header + Quick Actions */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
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
          {showCumples && cumplesHoy.length > 0 && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
              <Sparkles className="h-3.5 w-3.5" />
              <span className="font-semibold">Cumple:</span>
              <span>{cumplesHoy.join(', ')}</span>
              <button
                type="button"
                onClick={() => setShowCumples(false)}
                className="ml-1 rounded-full p-0.5 hover:bg-amber-100"
                aria-label="Cerrar"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/cocina"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md hover:text-primary dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary dark:hover:text-primary"
            title="Cocina"
          >
            <ChefHat className="h-5 w-5" />
          </Link>
          <Link
            href="/calendario"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md hover:text-primary dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary dark:hover:text-primary"
            title="Calendario"
          >
            <CalendarDays className="h-5 w-5" />
          </Link>
          {isAdmin && (
            <Link
              href="/reportes"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md hover:text-primary dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary dark:hover:text-primary"
              title="Reportes"
            >
              <FileText className="h-5 w-5" />
            </Link>
          )}
          <Link
            href="/nuevos-pedidos"
            className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-dark hover:shadow-md active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Nuevo Pedido</span>
          </Link>
        </div>
      </header>

      {/* TIER 2: KPIs (4 cards) */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {loading ? (
          [...Array(4)].map((_, i) => <SkeletonLoader key={`kpi-${i}`} type="metric" />)
        ) : (
          <>
            <Link href="/pedidos">
              <DashboardKpi
                label="Pedidos hoy"
                value={formatNumber(resumenDia.pedidosTotales)}
                meta={resumenDia.pedidosTotales ? `${formatNumber(resumenDia.pendientes)} pendientes` : 'Sin pedidos'}
                icon={Package}
              />
            </Link>
            <Link href="/cocina">
              <DashboardKpi
                label="En cocina"
                value={formatNumber(resumenDia.pendientes)}
                meta="Por hornear"
                icon={ChefHat}
                accent="amber"
              />
            </Link>
            <Link href="/estadisticas">
              <DashboardKpi
                label="Ingresos hoy"
                value={formatCurrency(resumenDia.totalIngresos)}
                meta="Cobros registrados"
                icon={TrendingUp}
                accent="emerald"
              />
            </Link>
            {isAdmin && (
              <Link href="/reventa">
                <DashboardKpi
                  label="Reventa hoy"
                  value={formatCurrency(resumenReventa.totalCobrado)}
                  meta={resumenReventa.pedidosTotales ? `${formatNumber(resumenReventa.pendientes)} pendientes` : 'Sin pedidos'}
                  icon={Repeat}
                  accent="amber"
                />
              </Link>
            )}
          </>
        )}
      </section>

      {/* TIER 3: Entregas + Caja side by side */}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        {/* Entregas de hoy - card list */}
        <section className="card">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Entregas de hoy
            </h2>
            <div className="flex items-center gap-3 text-xs font-semibold text-primary">
              <Link href="/pedidos" className="hover:underline">Pedidos</Link>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <Link href="/reventa" className="hover:underline">Reventa</Link>
            </div>
          </div>

          {loading ? (
            <SkeletonLoader type="list" />
          ) : entregasHoy.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-slate-400 dark:border-dark-border">
              <Package className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">Sin entregas programadas para hoy</p>
            </div>
          ) : (
            <div className="space-y-2">
              {entregasHoy.map((entrega) => (
                <div
                  key={entrega.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 bg-white p-3 transition-colors hover:bg-slate-50 dark:border-dark-border dark:bg-dark-card dark:hover:bg-slate-800/70"
                >
                  <div className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    entrega.estado.toLowerCase().includes('listo') || entrega.estado.toLowerCase().includes('entregado')
                      ? 'bg-emerald-500'
                      : entrega.estado.toLowerCase().includes('preparacion') || entrega.estado.toLowerCase().includes('cocina') || entrega.estado.toLowerCase().includes('horneando')
                        ? 'bg-amber-500'
                        : entrega.estado.toLowerCase().includes('cancelado')
                          ? 'bg-rose-500'
                          : 'bg-slate-300 dark:bg-slate-600'
                  }`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {entrega.cliente}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400 dark:text-dark-text-secondary font-mono">
                        {entrega.codigo}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-dark-text-secondary">
                      {entrega.items}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-dark-text">
                      {entrega.hora}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${entrega.origenClass}`}>
                        {entrega.origen === 'reventa' ? 'R' : 'P'}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${entrega.estadoClass}`}>
                        {entrega.estado}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Resumen de Caja */}
        <section className="card lg:self-start">
          <ResumenCaja compact />
        </section>
      </div>

      {/* TIER 4: Nav Cards condensed (role-filtered) */}
      {hasNavCards && !loading && (
        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Empleados */}
          {isAdmin && (
            <Link href="/empleados" className="group card !p-4 hover:-translate-y-0.5 hover:shadow-md transition-all active:scale-[0.98]">
              <div className="mb-3 flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                  <Users className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Empleados</h3>
                <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-primary dark:text-slate-600" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-dark-text-secondary">Total</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatNumber(navStats.empleados.count)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-dark-text-secondary">Faltas periodo</span>
                  <span className={`font-semibold ${navStats.empleados.faltasCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {formatNumber(navStats.empleados.faltasCount)}
                  </span>
                </div>
              </div>
            </Link>
          )}

          {/* Estadísticas */}
          {isAdmin && (
            <Link href="/estadisticas" className="group card !p-4 hover:-translate-y-0.5 hover:shadow-md transition-all active:scale-[0.98]">
              <div className="mb-3 flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Estadísticas</h3>
                <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-primary dark:text-slate-600" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-dark-text-secondary">Ingresos del mes</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(navStats.estadisticas.monthRevenue)}</span>
                </div>
                {navStats.estadisticas.trend && (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500 dark:text-dark-text-secondary">vs mes anterior</span>
                    <span className={`font-semibold ${navStats.estadisticas.trend.startsWith('+') ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {navStats.estadisticas.trend}
                    </span>
                  </div>
                )}
              </div>
            </Link>
          )}

          {/* Stock */}
          {isDeveloper && (
            <Link href="/stock" className="group card !p-4 hover:-translate-y-0.5 hover:shadow-md transition-all active:scale-[0.98]">
              <div className="mb-3 flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
                  <Package className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Stock</h3>
                <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-primary dark:text-slate-600" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-dark-text-secondary">Items totales</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatNumber(navStats.stock.totalItems)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-dark-text-secondary">Bajo minimo</span>
                  <span className={`font-semibold ${navStats.stock.lowStockCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {formatNumber(navStats.stock.lowStockCount)}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-dark-text-secondary">Valor total</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(navStats.stock.totalValue)}</span>
                </div>
              </div>
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
