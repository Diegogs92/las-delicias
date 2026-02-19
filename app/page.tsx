'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle,
  Clock,
  Package,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ResumenCaja from '@/components/ResumenCaja';
import SkeletonLoader from '@/components/SkeletonLoader';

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


export default function Home() {
  const { isAdmin, isDeveloper, userName } = useAuth();
  const [resumenDia, setResumenDia] = useState<ResumenPedidos>(resumenInicial);
  const [resumenReventa, setResumenReventa] = useState<ResumenReventa>(resumenReventaInicial);
  const [loading, setLoading] = useState(true);
  const [cumplesHoy, setCumplesHoy] = useState<string[]>([]);
  const [showCumples, setShowCumples] = useState(true);
  const [ausentesHoy, setAusentesHoy] = useState(0);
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

  const hoyFormateado = new Date().toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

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

    const thisMonthStart = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().split('T')[0];
    const lastMonthStart = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1).toISOString().split('T')[0];
    const lastMonthEnd = new Date(hoy.getFullYear(), hoy.getMonth(), 0).toISOString().split('T')[0];

    setLoading(true);

    try {
      const [
        pedidosDiaRes,
        reventaDiaRes,
        empleadosCountRes,
        periodoRes,
        materialsRes,
        thisMonthRes,
        lastMonthRes,
        reventaEgresosRes,
        reventaArqueoRes,
        reventaCadetesRes,
        enviosEnCursoRes,
        ausentesHoyRes,
      ] = await Promise.all([
        supabase
          .from('pedidos')
          .select('id, estado_pedido, saldo_restante_pagado, precio_total, sena, sandwiches(cantidad)')
          .eq('fecha_retiro', hoyStr),
        supabase
          .from('reventa_pedidos_dia')
          .select('id, entregado, monto_pagado')
          .eq('fecha_entrega', hoyStr),
        isAdmin
          ? supabase.from('empleados').select('*', { count: 'exact', head: true })
          : Promise.resolve({ count: 0, error: null }),
        isAdmin
          ? (supabase as any).from('empleados_periodos').select('id').eq('abierto', true).single()
          : Promise.resolve({ data: null, error: null }),
        (isDeveloper || isAdmin)
          ? (supabase as any).from('raw_materials').select('id, quantity, min_stock, cost')
          : Promise.resolve({ data: null, error: null }),
        isAdmin
          ? supabase.from('pedidos').select('precio_total, sena, saldo_restante_pagado').gte('fecha_retiro', thisMonthStart)
          : Promise.resolve({ data: null, error: null }),
        isAdmin
          ? supabase.from('pedidos').select('precio_total, sena, saldo_restante_pagado').gte('fecha_retiro', lastMonthStart).lte('fecha_retiro', lastMonthEnd)
          : Promise.resolve({ data: null, error: null }),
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
        (isAdmin || isDeveloper)
          ? (supabase as any)
              .from('empleados_planilla_dias')
              .select('id')
              .eq('fecha', hoyStr)
              .eq('trabajado', false)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (!pedidosDiaRes.error && pedidosDiaRes.data) {
        setResumenDia(calcularResumen(pedidosDiaRes.data));
      } else {
        setResumenDia({ ...resumenInicial });
      }

      if (!reventaDiaRes.error && reventaDiaRes.data) {
        const pedidosReventa = reventaDiaRes.data as any[];
        const pedidosTotales = pedidosReventa.length;
        const entregados = pedidosReventa.filter((r) => Boolean(r.entregado)).length;
        const pendientes = pedidosTotales - entregados;
        const totalCobrado = pedidosReventa.reduce((acc, r) => acc + Number(r.monto_pagado ?? 0), 0);
        setResumenReventa({ pedidosTotales, entregados, pendientes, totalCobrado });
      } else {
        setResumenReventa({ ...resumenReventaInicial });
      }

      const newNavStats = { ...navStats };

      if (isAdmin && empleadosCountRes) {
        newNavStats.empleados.count = (empleadosCountRes as any).count || 0;
      }
      setAusentesHoy(Array.isArray((ausentesHoyRes as any)?.data) ? (ausentesHoyRes as any).data.length : 0);

      if (isAdmin && periodoRes && (periodoRes as any).data?.id) {
        const { data: faltasData } = await (supabase as any)
          .from('empleados_planilla_dias')
          .select('id')
          .eq('periodo_id', (periodoRes as any).data.id)
          .eq('trabajado', false);
        newNavStats.empleados.faltasCount = faltasData?.length || 0;
      }

      if ((isDeveloper || isAdmin) && materialsRes && (materialsRes as any).data) {
        const materials = (materialsRes as any).data as any[];
        newNavStats.stock.totalItems = materials.length;
        newNavStats.stock.lowStockCount = materials.filter((m: any) => m.quantity <= m.min_stock).length;
        newNavStats.stock.totalValue = materials.reduce((sum: number, m: any) => sum + (m.quantity * m.cost), 0);
      }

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

  // Status color helpers
  const getStatusBorder = (condition: 'ok' | 'warning' | 'danger') => {
    if (condition === 'ok') return 'border-l-green-500';
    if (condition === 'warning') return 'border-l-amber-500';
    return 'border-l-red-500';
  };

  return (
    <div className="max-w-screen-xl mx-auto space-y-6 pb-8">
      {/* Header */}
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Panel Operativo
        </h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400 capitalize">
          {hoyFormateado}
        </p>
      </header>

      {/* Birthday alert */}
      {showCumples && cumplesHoy.length > 0 && (
        <div className="alert-info flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-hidden text-sm">
            <span className="font-semibold">Cumpleaños de hoy:</span>
            <span className="truncate">{cumplesHoy.join(' - ')}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowCumples(false)}
            className="shrink-0 rounded-md p-1 hover:bg-blue-100 dark:hover:bg-blue-900/50"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {loading ? (
          [...Array(5)].map((_, i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-white p-5 animate-pulse dark:border-slate-700 dark:bg-slate-900">
              <div className="h-3 w-20 rounded bg-slate-100 dark:bg-slate-700 mb-3" />
              <div className="h-7 w-24 rounded bg-slate-200 dark:bg-slate-600 mb-2" />
              <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-700" />
            </div>
          ))
        ) : (
          <>
            {/* Entregas de Hoy */}
            {(() => {
              const totalEntregas = resumenDia.pedidosTotales + resumenReventa.pedidosTotales;
              const totalEntregados = resumenDia.entregados + resumenReventa.entregados;
              const totalPendientes = resumenDia.pendientes + resumenReventa.pendientes;
              const status = totalPendientes > 0 ? 'warning' : 'ok';
              return (
                <Link href="/pedidos" className={`rounded-lg border border-l-4 ${getStatusBorder(status)} border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800`}>
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Entregas de Hoy</p>
                    <Package className="h-4 w-4 text-slate-400" />
                  </div>
                  <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{formatNumber(totalEntregas)}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    <span className="text-green-600 font-medium dark:text-green-400">{formatNumber(totalEntregados)} entregados</span>
                    <span className="text-slate-300 dark:text-slate-600">|</span>
                    <span className={`font-medium ${totalPendientes > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                      {formatNumber(totalPendientes)} pendientes
                    </span>
                  </div>
                </Link>
              );
            })()}

            {/* Stock Alerts */}
            {(isAdmin || isDeveloper) ? (
              <Link href="/stock" className={`rounded-lg border border-l-4 ${getStatusBorder(navStats.stock.lowStockCount > 0 ? 'danger' : 'ok')} border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800`}>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Alertas Stock</p>
                  <AlertTriangle className={`h-4 w-4 ${navStats.stock.lowStockCount > 0 ? 'text-red-500' : 'text-slate-400'}`} />
                </div>
                <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{formatNumber(navStats.stock.lowStockCount)}</p>
                <p className={`mt-1 text-xs font-medium ${navStats.stock.lowStockCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
                  {navStats.stock.lowStockCount > 0 ? 'Items bajo mínimo' : 'Todo en orden'}
                </p>
              </Link>
            ) : (
              <Link href="/cocina" className="rounded-lg border border-l-4 border-l-amber-500 border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Pendientes Cocina</p>
                  <Clock className="h-4 w-4 text-slate-400" />
                </div>
                <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{formatNumber(resumenDia.pendientes)}</p>
              </Link>
            )}

            {/* Cadetes */}
            {(isAdmin || isDeveloper) && (
              <Link href="/reventa?tab=cadetes" className={`rounded-lg border border-l-4 ${getStatusBorder(cadetesDashboard.libres > 0 ? 'ok' : 'danger')} border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800`}>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Cadetes</p>
                  <Users className="h-4 w-4 text-slate-400" />
                </div>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <div className="rounded-md bg-amber-50 px-2 py-1.5 dark:bg-amber-950/40">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">Ocupados</p>
                    <p className="text-lg font-bold font-mono text-amber-700 dark:text-amber-300">{formatNumber(cadetesDashboard.enCurso)}</p>
                  </div>
                  <div className="rounded-md bg-green-50 px-2 py-1.5 dark:bg-green-950/40">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-green-600 dark:text-green-400">Libres</p>
                    <p className="text-lg font-bold font-mono text-green-700 dark:text-green-300">{formatNumber(cadetesDashboard.libres)}</p>
                  </div>
                </div>
              </Link>
            )}

            {/* Arqueo del Día */}
            {(() => {
              const status = arqueoReventa.realizado ? 'ok' : arqueoReventa.sinMovimientos ? 'ok' : 'warning';
              const badgeLabel = arqueoReventa.realizado
                ? 'Realizado'
                : arqueoReventa.sinMovimientos
                  ? 'Sin mov.'
                  : 'Pendiente';
              const badgeClass = arqueoReventa.realizado
                ? 'badge-success'
                : arqueoReventa.sinMovimientos
                  ? 'badge-neutral'
                  : 'badge-warning';
              return (
                <Link href="/reventa?tab=arqueos" className={`rounded-lg border border-l-4 ${getStatusBorder(status)} border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800`}>
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Arqueo</p>
                    <span className={badgeClass}>{badgeLabel}</span>
                  </div>
                  <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                    {formatCurrency(arqueoReventa.totalRendir)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Cobros {formatCurrency(arqueoReventa.totalCobrado)} · Egresos {formatCurrency(arqueoReventa.totalEgresos)}
                  </p>
                </Link>
              );
            })()}

            {/* Empleados */}
            {(isAdmin || isDeveloper) ? (
              <Link href="/empleados" className={`rounded-lg border border-l-4 ${getStatusBorder(ausentesHoy > 0 ? 'danger' : 'ok')} border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800`}>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Empleados</p>
                  <Users className={`h-4 w-4 ${ausentesHoy > 0 ? 'text-red-500' : 'text-slate-400'}`} />
                </div>
                <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">{formatNumber(ausentesHoy)}</p>
                <p className={`mt-1 text-xs font-medium ${ausentesHoy > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
                  {ausentesHoy === 0 ? 'Sin ausencias hoy' : `${formatNumber(ausentesHoy)} ausentes hoy`}
                </p>
              </Link>
            ) : (
              <div className="rounded-lg border border-l-4 border-l-slate-300 border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Empleados</p>
                  <Users className="h-4 w-4 text-slate-400" />
                </div>
                <p className="text-2xl font-bold font-mono text-slate-300 dark:text-slate-600">&mdash;</p>
                <p className="mt-1 text-xs text-slate-400">Solo visible para admin</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Resumen Caja */}
      <ResumenCaja />
    </div>
  );
}
