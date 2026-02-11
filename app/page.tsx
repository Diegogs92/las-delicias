'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  AlertTriangle,
  BarChart3,
  ChefHat,
  Package,
  ShoppingCart,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ResumenCaja from '@/components/ResumenCaja';
import SkeletonLoader from '@/components/SkeletonLoader';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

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
  return sandwiches
    .map((item) => `${formatNumber(Number(item.cantidad ?? 0))}x ${item.variedad ?? 'Variedad'}`)
    .join(', ');
};

const buildItemsLabelReventa = (
  items: Array<{ cantidad?: number | null; reventa_productos?: { nombre?: string | null } | null }> = [],
) => {
  if (!items.length) return '-';
  return items
    .map((item) => `${formatNumber(Number(item.cantidad ?? 0))}x ${item.reventa_productos?.nombre ?? 'Producto'}`)
    .join(', ');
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
  const [egresosHoy, setEgresosHoy] = useState({ mercaderia: 0, adelantos: 0, total: 0 });
  const [arqueoReventa, setArqueoReventa] = useState({
    totalRendir: 0,
    totalCobrado: 0,
    totalEgresos: 0,
    realizado: false,
    sinMovimientos: false,
  });
  const [cadetesDashboard, setCadetesDashboard] = useState({
    total: 0,
    enCurso: 0,
    libres: 0,
    libresNombres: [] as string[],
  });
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
        // Reventa egresos (adelantos + mercadería)
        reventaEgresosRes,
        // Reventa arqueo (estado)
        reventaArqueoRes,
        // Cadetes (total + envíos en curso)
        reventaCadetesRes,
        enviosEnCursoRes,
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
        (isDeveloper || isAdmin)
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
        // Reventa egresos: adelantos (cadetes) + mercadería (local)
        (isAdmin || isDeveloper)
          ? (supabase as any)
              .from('reventa_egresos')
              .select('cadete_id, monto, monto_entregado')
              .eq('fecha', hoyStr)
          : Promise.resolve({ data: null, error: null }),
        (isAdmin || isDeveloper)
          ? (supabase as any)
              .from('reventa_arqueos')
              .select('id')
              .eq('fecha', hoyStr)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        (isAdmin || isDeveloper)
          ? (supabase as any).from('reventa_cadetes').select('id, nombre').order('nombre')
          : Promise.resolve({ data: null, error: null }),
        (isAdmin || isDeveloper)
          ? (supabase as any)
              .from('reventa_pedidos_dia')
              .select('cadete_id')
              .not('cadete_id', 'is', null)
              .or('entregado.is.null,entregado.eq.false,monto_pagado.is.null,monto_pagado.eq.0')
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

      setEntregasHoy([...entregasPedidos, ...entregasReventa]);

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
      if ((isDeveloper || isAdmin) && materialsRes && (materialsRes as any).data) {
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

      // Egresos del día (Reventa)
      if (isAdmin || isDeveloper) {
        let mercaderia = 0;
        let adelantos = 0;
        let totalCobrado = 0;
        let totalEgresos = 0;
        let totalDevoluciones = 0;
        const pedidosReventaHoy = reventaDiaRes && !reventaDiaRes.error && reventaDiaRes.data
          ? (reventaDiaRes.data as any[])
          : [];
        totalCobrado = pedidosReventaHoy.reduce(
          (acc: number, row: any) => acc + Number(row.monto_pagado ?? 0),
          0
        );
        if (reventaEgresosRes && !reventaEgresosRes.error && reventaEgresosRes.data) {
          (reventaEgresosRes.data as any[]).forEach((row) => {
            const isCadete = Boolean(row.cadete_id);
            const montoLocal = Number(row.monto ?? row.monto_entregado ?? 0);
            const montoEntregado = Number(row.monto_entregado ?? row.monto ?? 0);
            const montoGastado = isCadete ? Number(row.monto ?? 0) : (Number(row.monto ?? 0) > 0 ? Number(row.monto ?? 0) : montoEntregado);
            if (isCadete) {
              adelantos += montoEntregado;
              const diferencia = montoEntregado - Number(row.monto ?? 0);
              if (diferencia > 0) {
                totalDevoluciones += diferencia;
              }
            } else {
              mercaderia += montoLocal;
            }
            totalEgresos += montoGastado;
          });
        }
        setEgresosHoy({ mercaderia, adelantos, total: mercaderia + adelantos });
        const hayCobros = pedidosReventaHoy.some((row: any) => Number(row.monto_pagado ?? 0) > 0);
        const hayEgresos = totalEgresos > 0 || adelantos > 0 || mercaderia > 0;
        const totalRendir = totalCobrado + totalDevoluciones - totalEgresos;
        setArqueoReventa({
          totalRendir,
          totalCobrado,
          totalEgresos,
          realizado: Boolean(reventaArqueoRes && (reventaArqueoRes as any).data),
          sinMovimientos: !hayCobros && !hayEgresos,
        });

        // Cadetes: total, envíos en curso y libres
        let cadetesTotal = 0;
        let cadetesList: Array<{ id: string; nombre: string }> = [];
        if (reventaCadetesRes && !reventaCadetesRes.error && reventaCadetesRes.data) {
          cadetesList = (reventaCadetesRes.data as any[]).map((row) => ({
            id: row.id,
            nombre: row.nombre ?? 'Cadete',
          }));
          cadetesTotal = cadetesList.length;
        }

        let enviosData = enviosEnCursoRes?.data ?? [];
        if (enviosEnCursoRes?.error) {
          const message = (enviosEnCursoRes.error as any)?.message ?? '';
          if (message.toLowerCase().includes('monto_pagado')) {
            const fallback = await (supabase as any)
              .from('reventa_pedidos_dia')
              .select('cadete_id')
              .not('cadete_id', 'is', null)
              .or('entregado.is.null,entregado.eq.false');
            if (!fallback.error) {
              enviosData = fallback.data ?? [];
            }
          }
        }

        const enviosSet = new Set<string>();
        (enviosData as any[]).forEach((row) => {
          if (row?.cadete_id) enviosSet.add(row.cadete_id);
        });

        const enCurso = enviosSet.size;
        const libresList = cadetesList.filter((cadete) => !enviosSet.has(cadete.id));
        const libres = Math.max(0, cadetesTotal - enCurso);
        setCadetesDashboard({
          total: cadetesTotal,
          enCurso,
          libres,
          libresNombres: libresList.map((cadete) => cadete.nombre),
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-screen-xl mx-auto space-y-8 pb-8">
      {/* Welcome Header */}
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
          Dashboard Inicial
        </h1>
        <p className="mt-1 text-slate-500 dark:text-dark-text-secondary">
          {getGreeting()}, {userName || 'Usuario'}. Aquí tienes un resumen del estado actual de la panadería.
        </p>
      </header>

      {/* Birthday pill */}
      {showCumples && cumplesHoy.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2 overflow-hidden">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className="font-semibold">Cumpleaños de hoy:</span>
            <span className="truncate">{cumplesHoy.join(' - ')}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowCumples(false)}
            className="shrink-0 rounded-full p-1 hover:bg-amber-100 dark:hover:bg-amber-800/50"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        {loading ? (
          [...Array(5)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse dark:border-dark-border dark:bg-dark-card">
              <div className="flex items-start justify-between mb-6">
                <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-700" />
                <div className="h-5 w-14 rounded-full bg-slate-100 dark:bg-slate-700" />
              </div>
              <div className="h-3 w-20 rounded bg-slate-100 dark:bg-slate-700 mb-2" />
              <div className="h-6 w-24 rounded bg-slate-200 dark:bg-slate-600" />
            </div>
          ))
        ) : (
          <>
            {/* Entregas de Hoy */}
            {(() => {
              const totalEntregas = resumenDia.pedidosTotales + resumenReventa.pedidosTotales;
              const totalEntregados = resumenDia.entregados + resumenReventa.entregados;
              const totalPendientes = resumenDia.pendientes + resumenReventa.pendientes;
              return (
                <Link href="/pedidos" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-sky-300 hover:bg-sky-50/30 hover:shadow-sky-200/50 dark:border-dark-border dark:bg-dark-card dark:hover:border-sky-700 dark:hover:bg-sky-950/20">
                  <div className="flex items-start justify-between mb-6">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-700">
                      <Package className="h-4.5 w-4.5 text-slate-600 dark:text-slate-300" />
                    </div>
                    {totalPendientes > 0 && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                        {formatNumber(totalPendientes)} pend.
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Entregas de Hoy</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{formatNumber(totalEntregas)}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {formatNumber(totalEntregados)} entregados · {formatNumber(totalPendientes)} pendientes
                  </p>
                </Link>
              );
            })()}

            {/* Alertas de Stock */}
            {(isAdmin || isDeveloper) ? (
              <Link href="/stock" className={`rounded-2xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg dark:bg-dark-card ${
                navStats.stock.lowStockCount > 0
                  ? 'border-slate-200 hover:border-rose-300 hover:bg-rose-50/40 hover:shadow-rose-200/60 dark:border-dark-border dark:hover:border-rose-700 dark:hover:bg-rose-950/20'
                  : 'border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 hover:shadow-emerald-200/60 dark:border-dark-border dark:hover:border-emerald-700 dark:hover:bg-emerald-950/20'
              }`}>
                <div className="flex items-start justify-between mb-6">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${navStats.stock.lowStockCount > 0 ? 'bg-rose-50 dark:bg-rose-900/30' : 'bg-emerald-50 dark:bg-emerald-900/30'}`}>
                    <AlertTriangle className={`h-4.5 w-4.5 ${navStats.stock.lowStockCount > 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
                  </div>
                  {navStats.stock.lowStockCount > 0 && (
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Alertas de Stock</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{formatNumber(navStats.stock.lowStockCount)}</p>
                <p className={`mt-0.5 text-xs font-medium ${navStats.stock.lowStockCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {navStats.stock.lowStockCount > 0 ? 'Items bajo mínimo' : 'Todo en orden'}
                </p>
              </Link>
            ) : (
              <Link href="/cocina" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card">
                <div className="flex items-start justify-between mb-6">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-900/30">
                    <ChefHat className="h-4.5 w-4.5 text-amber-600" />
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Pendientes en Cocina</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{formatNumber(resumenDia.pendientes)}</p>
              </Link>
            )}

            {/* Cadetes */}
            {(isAdmin || isDeveloper) && (
              <Link href="/reventa?tab=cadetes" className={`rounded-2xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg dark:bg-dark-card ${
                cadetesDashboard.libres > 0
                  ? 'border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 hover:shadow-emerald-200/60 dark:border-dark-border dark:hover:border-emerald-700 dark:hover:bg-emerald-950/20'
                  : 'border-slate-200 hover:border-rose-300 hover:bg-rose-50/40 hover:shadow-rose-200/60 dark:border-dark-border dark:hover:border-rose-700 dark:hover:bg-rose-950/20'
              }`}>
                <div className="flex items-start justify-between mb-6">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-700">
                    <Users className="h-4.5 w-4.5 text-slate-600 dark:text-slate-300" />
                  </div>
                  {cadetesDashboard.enCurso > 0 && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                      {formatNumber(cadetesDashboard.enCurso)} en curso
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Cadetes</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {formatNumber(cadetesDashboard.enCurso)}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  En curso · {formatNumber(cadetesDashboard.libres)} libres
                </p>
                {cadetesDashboard.libresNombres.length > 0 ? (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-dark-text-secondary">
                    Libres: {cadetesDashboard.libresNombres.join(', ')}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-400">Libres: —</p>
                )}
              </Link>
            )}

            {/* Arqueo del Día (Reventa) */}
            {(() => {
              const badgeLabel = arqueoReventa.realizado
                ? 'Realizado'
                : arqueoReventa.sinMovimientos
                  ? 'Sin movimientos'
                  : 'Pendiente';
              const badgeClass = arqueoReventa.realizado
                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400'
                : arqueoReventa.sinMovimientos
                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-200'
                  : 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400';
              return (
                <Link href="/reventa?tab=arqueos" className={`rounded-2xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg dark:bg-dark-card ${
                  arqueoReventa.realizado
                    ? 'border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 hover:shadow-emerald-200/60 dark:border-dark-border dark:hover:border-emerald-700 dark:hover:bg-emerald-950/20'
                    : arqueoReventa.sinMovimientos
                      ? 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 hover:shadow-slate-200/50 dark:border-dark-border dark:hover:border-slate-600 dark:hover:bg-slate-800/10'
                      : 'border-slate-200 hover:border-amber-300 hover:bg-amber-50/40 hover:shadow-amber-200/60 dark:border-dark-border dark:hover:border-amber-600 dark:hover:bg-amber-950/20'
                }`}>
                  <div className="flex items-start justify-between mb-6">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
                      <TrendingUp className="h-4.5 w-4.5 text-primary" />
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                      {badgeLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Arqueo del Día</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                    {formatCurrency(arqueoReventa.totalRendir)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Cobros {formatCurrency(arqueoReventa.totalCobrado)} · Egresos {formatCurrency(arqueoReventa.totalEgresos)}
                  </p>
                </Link>
              );
            })()}

            {/* Egresos del Día */}
            {(isAdmin || isDeveloper) ? (
              <Link href="/empleados" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-rose-300 hover:bg-rose-50/40 hover:shadow-rose-200/60 dark:border-dark-border dark:bg-dark-card dark:hover:border-rose-700 dark:hover:bg-rose-950/20">
                <div className="flex items-start justify-between mb-6">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-900/30">
                    <TrendingDown className="h-4.5 w-4.5 text-rose-500" />
                  </div>
                  {egresosHoy.total > 0 && (
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:bg-rose-900/30 dark:text-rose-400">
                      {`${(egresosHoy.adelantos > 0 ? 1 : 0) + (egresosHoy.mercaderia > 0 ? 1 : 0)} tipos`}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Egresos del Día</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{formatCurrency(egresosHoy.total)}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {egresosHoy.mercaderia > 0 && `Insumos ${formatCurrency(egresosHoy.mercaderia)}`}
                  {egresosHoy.mercaderia > 0 && egresosHoy.adelantos > 0 && ' · '}
                  {egresosHoy.adelantos > 0 && `Adelantos ${formatCurrency(egresosHoy.adelantos)}`}
                  {egresosHoy.total === 0 && 'Sin egresos registrados'}
                </p>
              </Link>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-card">
                <div className="flex items-start justify-between mb-6">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-900/30">
                    <Wallet className="h-4.5 w-4.5 text-rose-500" />
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-dark-text-secondary">Egresos del Día</p>
                <p className="mt-1 text-2xl font-bold text-slate-300 dark:text-slate-600">—</p>
                <p className="mt-0.5 text-xs text-slate-400">Solo visible para admin</p>
              </div>
            )}
          </>
        )}
      </section>

      {/* Navigation Cards (2x2 grid, reference-inspired) */}
      <section className="grid gap-5 md:grid-cols-2">
        {loading ? (
          [...Array(4)].map((_, i) => <SkeletonLoader key={`nav-${i}`} type="card" />)
        ) : (
          <>
            {/* Pedidos / Reventa */}
            <Link href="/pedidos" className="group flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-700">
                <ShoppingCart className="h-7 w-7 text-slate-500 dark:text-slate-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Pedidos / Reventa</h3>
                  <ArrowRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:text-primary group-hover:translate-x-0.5 dark:text-slate-600" />
                </div>
                <p className="text-sm text-slate-500 dark:text-dark-text-secondary leading-relaxed">
                  Gestión centralizada de clientes, toma de pedidos rápidos y seguimiento de facturación diaria.
                </p>
              </div>
            </Link>

            {/* Empleados */}
            {isAdmin && (
              <Link href="/empleados" className="group flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-700">
                  <Users className="h-7 w-7 text-slate-500 dark:text-slate-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Empleados</h3>
                    <ArrowRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:text-primary group-hover:translate-x-0.5 dark:text-slate-600" />
                  </div>
                  <p className="text-sm text-slate-500 dark:text-dark-text-secondary leading-relaxed">
                    Control de turnos, asistencia, gestión de rendiciones de caja y desempeño del personal.
                  </p>
                </div>
              </Link>
            )}

            {/* Estadísticas */}
            {isAdmin && (
              <Link href="/estadisticas" className="group flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-700">
                  <BarChart3 className="h-7 w-7 text-slate-500 dark:text-slate-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Estadísticas</h3>
                    <ArrowRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:text-primary group-hover:translate-x-0.5 dark:text-slate-600" />
                  </div>
                  <p className="text-sm text-slate-500 dark:text-dark-text-secondary leading-relaxed">
                    Reportes de crecimiento, análisis de productos más vendidos y tendencias de consumo estacional.
                  </p>
                </div>
              </Link>
            )}

            {/* Stock */}
            {isDeveloper && (
              <Link href="/stock" className="group flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-700">
                  <Package className="h-7 w-7 text-slate-500 dark:text-slate-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Stock e Insumos</h3>
                    <ArrowRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:text-primary group-hover:translate-x-0.5 dark:text-slate-600" />
                  </div>
                  <p className="text-sm text-slate-500 dark:text-dark-text-secondary leading-relaxed">
                    Control de inventario, gestión de materia prima, proveedores y alertas de stock bajo.
                  </p>
                </div>
              </Link>
            )}
          </>
        )}
      </section>

      {/* Entregas de Hoy */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Entregas de Hoy</h2>
          <div className="flex items-center gap-3 text-xs font-semibold text-primary">
            <Link href="/pedidos" className="hover:underline">Pedidos</Link>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <Link href="/reventa" className="hover:underline">Reventa</Link>
          </div>
        </div>

        {loading ? (
          <SkeletonLoader type="list" />
        ) : entregasHoy.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-400 dark:border-dark-border dark:bg-dark-bg">
            No hay entregas programadas para hoy.
          </div>
        ) : (
          <div className="space-y-2">
            {entregasHoy.map((entrega) => (
              <div key={entrega.id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-dark-border dark:bg-dark-bg/50">
                <div className={`h-2 w-2 shrink-0 rounded-full ${
                  entrega.estado.toLowerCase().includes('entregado') || entrega.estado.toLowerCase().includes('listo')
                    ? 'bg-emerald-500'
                    : entrega.estado.toLowerCase().includes('cancelado')
                      ? 'bg-rose-500'
                      : 'bg-amber-500'
                }`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{entrega.cliente}</span>
                    <span className="text-xs text-slate-400 dark:text-dark-text-secondary shrink-0">{entrega.codigo}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${entrega.origenClass}`}>
                      {entrega.origen === 'reventa' ? 'Reventa' : 'Pedido'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-dark-text-secondary">{entrega.items}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-medium text-slate-700 dark:text-dark-text">{entrega.hora}</p>
                  <span className={`inline-block mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${entrega.estadoClass}`}>
                    {entrega.estado}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Resumen Caja */}
      <ResumenCaja />
    </div>
  );
}
