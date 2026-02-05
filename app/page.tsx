'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle,
  ChefHat,
  Clock,
  Package,
  Plus,
  CalendarDays,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ResumenCaja from '@/components/ResumenCaja';
import SkeletonLoader from '@/components/SkeletonLoader';
import { FECHAS_CAPACIDAD_DESTACADAS } from '@/lib/capacidad';
import type { VariedadNombre } from '@/lib/variedades';
import { getCategoriaBase } from '@/lib/variedades';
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

interface ActividadDashboard {
  id: string;
  titulo: string;
  subtitulo: string;
  icon: typeof CheckCircle;
  iconBg: string;
}

interface CumpleEmpleado {
  id: string;
  nombre: string;
  apellido?: string | null;
  fecha_nacimiento: string;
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

const CAPACIDAD_BASE = FECHAS_CAPACIDAD_DESTACADAS.reduce(
  (acc, item) => {
    acc[item.date] = 0;
    return acc;
  },
  {} as Record<string, number>
);

const cuentaParaCapacidad = (variedad?: VariedadNombre | null) => {
  const categoria = getCategoriaBase(variedad ?? null);
  return categoria !== 'Picadas' && categoria !== 'Bocaditos';
};

function calcularResumen(pedidos: any[]): ResumenPedidos {
  if (!pedidos.length) {
    return { ...resumenInicial };
  }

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

  return {
    pedidosTotales,
    entregados,
    pendientes,
    totalSandwiches,
    totalIngresos,
  };
}

const buildItemsLabel = (sandwiches: Array<{ cantidad?: number | null; variedad?: string | null }> = []) => {
  if (!sandwiches.length) return '-';
  const parts = sandwiches
    .slice(0, 2)
    .map((item) => `${formatNumber(Number(item.cantidad ?? 0))}x ${item.variedad ?? 'Variedad'}`);
  if (sandwiches.length > 2) {
    parts.push(`+${sandwiches.length - 2} mas`);
  }
  return parts.join(', ');
};

const buildItemsLabelReventa = (
  items: Array<{ cantidad?: number | null; reventa_productos?: { nombre?: string | null } | null }> = [],
) => {
  if (!items.length) return '-';
  const parts = items
    .slice(0, 2)
    .map((item) => `${formatNumber(Number(item.cantidad ?? 0))}x ${item.reventa_productos?.nombre ?? 'Producto'}`);
  if (items.length > 2) {
    parts.push(`+${items.length - 2} mas`);
  }
  return parts.join(', ');
};

const formatHoraEntrega = (hora?: string | null) => {
  const label = formatHoraRetiroDisplay(hora ?? null);
  return label || 'Sin hora';
};

const getEstadoBadge = (estado?: string | null) => {
  const normalized = (estado ?? '').toLowerCase();
  if (normalized.includes('listo') || normalized.includes('entregado')) {
    return { label: estado ?? 'Listo', className: 'bg-emerald-100 text-emerald-700' };
  }
  if (normalized.includes('preparacion') || normalized.includes('cocina') || normalized.includes('horneando')) {
    return { label: estado ?? 'En proceso', className: 'bg-amber-100 text-amber-700' };
  }
  if (normalized.includes('cancelado')) {
    return { label: estado ?? 'Cancelado', className: 'bg-rose-100 text-rose-700' };
  }
  return { label: estado ?? 'Pendiente', className: 'bg-slate-100 text-slate-600' };
};

const getEstadoBadgeReventa = (entregado?: boolean | null) => {
  if (entregado) {
    return { label: 'Entregado', className: 'bg-emerald-100 text-emerald-700' };
  }
  return { label: 'Pendiente', className: 'bg-amber-100 text-amber-700' };
};

const buildActividad = (pedido: any): ActividadDashboard => {
  const estado = (pedido?.estado_pedido ?? '').toLowerCase();
  if (estado.includes('entregado')) {
    return {
      id: pedido.id,
      titulo: `Pedido ${formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))} entregado`,
      subtitulo: pedido.cliente?.apellido_nombre ?? 'Cliente',
      icon: CheckCircle,
      iconBg: 'bg-emerald-100 text-emerald-600',
    };
  }
  if (estado.includes('cancelado')) {
    return {
      id: pedido.id,
      titulo: `Pedido ${formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))} cancelado`,
      subtitulo: pedido.cliente?.apellido_nombre ?? 'Cliente',
      icon: AlertTriangle,
      iconBg: 'bg-rose-100 text-rose-600',
    };
  }
  return {
    id: pedido.id,
    titulo: `Pedido ${formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))}`,
    subtitulo: pedido.cliente?.apellido_nombre ?? 'Cliente',
    icon: Clock,
    iconBg: 'bg-slate-100 text-slate-600',
  };
};

export default function Home() {
  const { isAdmin, isDeveloper, userName } = useAuth();
  const [resumenDia, setResumenDia] = useState<ResumenPedidos>(resumenInicial);
  const [resumenHistorico, setResumenHistorico] = useState<ResumenPedidos>(resumenInicial);
  const [resumenReventa, setResumenReventa] = useState<ResumenReventa>(resumenReventaInicial);
  const [loadingDia, setLoadingDia] = useState(true);
  const [loadingHistorico, setLoadingHistorico] = useState(true);
  const [entregasHoy, setEntregasHoy] = useState<EntregaDashboard[]>([]);
  const [actividadReciente, setActividadReciente] = useState<ActividadDashboard[]>([]);
  const [cumplesHoy, setCumplesHoy] = useState<string[]>([]);
  const [showCumples, setShowCumples] = useState(true);
  const [, setCapacidadEspecial] = useState<Record<string, number>>(() => ({
    ...CAPACIDAD_BASE,
  }));

  useEffect(() => {
    void fetchResumenes();
  }, []);

  useEffect(() => {
    const fetchCumples = async () => {
      if (!isAdmin && !isDeveloper) return;
      const { data, error } = await supabase
        .from('empleados')
        .select('id, nombre, apellido, fecha_nacimiento')
        .not('fecha_nacimiento', 'is', null);

      if (error || !data) {
        setCumplesHoy([]);
        return;
      }
      const today = new Date();
      const month = today.getMonth() + 1;
      const day = today.getDate();
      const list = (data as CumpleEmpleado[]).filter((empleado) => {
        if (!empleado.fecha_nacimiento) return false;
        const [, m, d] = empleado.fecha_nacimiento.split('-').map(Number);
        return m === month && d === day;
      }).map((empleado) => (empleado.apellido ? `${empleado.apellido} ${empleado.nombre}` : empleado.nombre));
      setCumplesHoy(list);
      setShowCumples(true);
    };
    void fetchCumples();
  }, [isAdmin, isDeveloper]);

  const fetchResumenes = async () => {
    const hoy = new Date();
    const inicioDia = new Date(hoy);
    inicioDia.setHours(0, 0, 0, 0);
    const hoyStr = inicioDia.toISOString().split('T')[0];

    setLoadingDia(true);
    setLoadingHistorico(true);

    try {
      const [pedidosDiaResponse, pedidosHistoricosResponse, pedidosHoyResponse, reventaDiaResponse] =
        await Promise.all([
        supabase
          .from('pedidos')
          .select('id, estado_pedido, saldo_restante_pagado, precio_total, sena, sandwiches(cantidad)')
          .eq('fecha_retiro', hoyStr),
        supabase
          .from('pedidos')
          .select('id, estado_pedido, saldo_restante_pagado, precio_total, sena, fecha_retiro, sandwiches(cantidad, variedad)'),
        supabase
          .from('pedidos')
          .select('id, codigo, estado_pedido, hora_retiro, created_at, cliente:clientes(apellido_nombre), sandwiches(cantidad, variedad)')
          .eq('fecha_retiro', hoyStr)
          .order('hora_retiro', { ascending: true, nullsFirst: true }),
        supabase
          .from('reventa_pedidos_dia')
          .select(
            'id, pedido_reventa, entregado, monto_pagado, cliente:reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(nombre))',
          )
          .eq('fecha_entrega', hoyStr),
      ]);

      if (!pedidosDiaResponse.error && pedidosDiaResponse.data) {
        setResumenDia(calcularResumen(pedidosDiaResponse.data));
      } else {
        console.error('Error al obtener resumen del día:', pedidosDiaResponse.error);
        setResumenDia({ ...resumenInicial });
      }

      if (!pedidosHistoricosResponse.error && pedidosHistoricosResponse.data) {
        setResumenHistorico(calcularResumen(pedidosHistoricosResponse.data));
        const capacidadMap = { ...CAPACIDAD_BASE };
        pedidosHistoricosResponse.data.forEach((pedido: any) => {
          const fecha = pedido.fecha_retiro;
          if (!fecha || capacidadMap[fecha] === undefined) return;
          if (pedido.estado_pedido === 'Cancelado') return;
          const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
          const totalSandwichesPedido = sandwiches.reduce(
            (sum: number, sandwich: any) => {
              if (!cuentaParaCapacidad(sandwich.variedad as VariedadNombre)) {
                return sum;
              }
              return sum + Number(sandwich.cantidad ?? 0);
            },
            0
          );
          capacidadMap[fecha] += totalSandwichesPedido;
        });
        setCapacidadEspecial(capacidadMap);
      } else {
        console.error('Error al obtener resumen histórico:', pedidosHistoricosResponse.error);
        setResumenHistorico({ ...resumenInicial });
        setCapacidadEspecial({ ...CAPACIDAD_BASE });
      }
      const entregasPedidos: EntregaDashboard[] = [];
      if (!pedidosHoyResponse.error && pedidosHoyResponse.data) {
        const pedidosHoy = pedidosHoyResponse.data as any[];
        const entregas = pedidosHoy.map((pedido) => {
          const badge = getEstadoBadge(pedido.estado_pedido);
          return {
            id: pedido.id,
            cliente: pedido.cliente?.apellido_nombre ?? 'Cliente',
            codigo: formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4)),
            items: buildItemsLabel(pedido.sandwiches ?? []),
            hora: formatHoraEntrega(pedido.hora_retiro),
            estado: badge.label,
            estadoClass: badge.className,
            origen: 'pedidos',
            origenClass: 'bg-slate-100 text-slate-700',
          } as EntregaDashboard;
        });
        entregasPedidos.push(...entregas);

        const activity = [...pedidosHoy]
          .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
          .slice(0, 4)
          .map(buildActividad);
        setActividadReciente(activity);
      } else {
        console.error('Error al obtener entregas del dia:', pedidosHoyResponse.error);
        setActividadReciente([]);
      }

      const entregasReventa: EntregaDashboard[] = [];
      if (!reventaDiaResponse.error && reventaDiaResponse.data) {
        const pedidosReventa = reventaDiaResponse.data as Array<{
          id: string;
          pedido_reventa?: number | null;
          entregado?: boolean | null;
          monto_pagado?: number | null;
          cliente?: { nombre?: string | null } | null;
          items?: Array<{ cantidad?: number | null; reventa_productos?: { nombre?: string | null } | null }>;
        }>;
        const pedidosTotales = pedidosReventa.length;
        const entregados = pedidosReventa.filter((row) => Boolean(row.entregado)).length;
        const pendientes = pedidosTotales - entregados;
        const totalCobrado = pedidosReventa.reduce(
          (acc, row) => acc + Number(row.monto_pagado ?? 0),
          0
        );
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
        console.error('Error al obtener resumen de reventa:', reventaDiaResponse.error);
        setResumenReventa({ ...resumenReventaInicial });
      }

      const entregasCombinadas = [...entregasPedidos, ...entregasReventa].slice(0, 8);
      setEntregasHoy(entregasCombinadas);
    } finally {
      setLoadingDia(false);
      setLoadingHistorico(false);
    }
  };

  return (
    <div className="max-w-screen-2xl mx-auto space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
            Panel Principal
          </p>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl">
            Buenos dias, {userName || 'Usuario'}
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
            aria-label="Notificaciones"
          >
            <Bell className="h-5 w-5" />
          </button>
          {isDeveloper && (
            <Link
              href="/calendario"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
              aria-label="Calendario"
            >
              <CalendarDays className="h-5 w-5" />
            </Link>
          )}
          <Link
            href="/nuevos-pedidos"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-primary-dark"
          >
            <Plus className="h-4 w-4" />
            Nuevo Pedido
          </Link>
        </div>
      </header>

      {showCumples && cumplesHoy.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
          <div className="flex items-center gap-2 overflow-hidden">
            <Sparkles className="h-4 w-4" />
            <span className="font-semibold">Cumpleaños de hoy:</span>
            <div className="whitespace-nowrap">
              {cumplesHoy.join(' • ')}
            </div>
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

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {loadingDia ? (
          [...Array(4)].map((_, index) => <SkeletonLoader key={`kpi-${index}`} type="metric" />)
        ) : (
          <>
            <DashboardKpi
              label="Pedidos para hoy"
              value={formatNumber(resumenDia.pedidosTotales)}
              meta={resumenDia.pedidosTotales ? `${formatNumber(resumenDia.pendientes)} pendientes` : 'Sin pedidos'}
              icon={Package}
            />
            <DashboardKpi
              label="Pendientes en cocina"
              value={formatNumber(resumenDia.pendientes)}
              meta="Items por hornear"
              icon={ChefHat}
              accent="amber"
            />
            <DashboardKpi
              label="Ingresos de hoy"
              value={formatCurrency(resumenDia.totalIngresos)}
              meta="Cobros registrados"
              icon={TrendingUp}
              accent="emerald"
            />
            <DashboardKpi
              label="Alertas de stock"
              value={formatNumber(0)}
              meta="Prioridad baja"
              icon={AlertTriangle}
              accent="rose"
            />
          </>
        )}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-slate-500 dark:text-dark-text-secondary">
              Reventa
            </p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              Resumen de hoy
            </h2>
          </div>
          <Link
            href="/reventa"
            className="text-xs font-semibold uppercase tracking-[0.25em] text-primary hover:text-primary-dark"
          >
            Ver reventa
          </Link>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MiniStat label="Pedidos" value={formatNumber(resumenReventa.pedidosTotales)} />
          <MiniStat label="Entregados" value={formatNumber(resumenReventa.entregados)} />
          <MiniStat label="Pendientes" value={formatNumber(resumenReventa.pendientes)} />
          <MiniStat label="Cobrado" value={formatCurrency(resumenReventa.totalCobrado)} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_0.9fr]">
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
              <Link href="/pedidos" className="hover:underline">
                Ver pedidos
              </Link>
              <span className="text-slate-300">|</span>
              <Link href="/reventa" className="hover:underline">
                Ver reventa
              </Link>
            </div>
          </div>

          {loadingDia ? (
            <div className="space-y-3">
              <SkeletonLoader type="table" />
            </div>
          ) : entregasHoy.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-500 dark:border-dark-border dark:bg-dark-card">
              No hay entregas programadas para hoy (pedidos o reventa).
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
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {entrega.cliente}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-dark-text-secondary">
                        {entrega.codigo}
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-dark-text-secondary">
                        {entrega.items}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-dark-text">
                        {entrega.hora}
                      </td>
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

        <aside className="space-y-6">
          <section className="card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Actividad Reciente</h3>
              <Link href="/pedidos" className="text-xs font-semibold text-primary hover:underline">Ver todo</Link>
            </div>
            <div className="space-y-3">
              {actividadReciente.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-dark-text-secondary">Sin actividad reciente.</p>
              ) : (
                actividadReciente.map((actividad) => (
                  <div key={actividad.id} className="flex items-start gap-3">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-full ${actividad.iconBg}`}>
                      <actividad.icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {actividad.titulo}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
                        {actividad.subtitulo}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-amber-200/70 bg-gradient-to-br from-amber-50 via-amber-100 to-orange-100 p-6 text-slate-900 shadow-sm dark:border-dark-border dark:bg-slate-900 dark:text-white">
            <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-amber-700 dark:text-white/60">
              <Sparkles className="h-4 w-4" />
              Especiales de temporada
            </div>
            <p className="text-sm text-slate-600 dark:text-white/70">
              Hora de planear las fiestas. Actualiza los items de temporada y ajusta la produccion desde precios.
            </p>
            <Link
              href="/precios"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white shadow-sm hover:-translate-y-0.5 hover:bg-primary-dark"
            >
              Actualizar Menu
            </Link>
          </section>
        </aside>
      </div>

      <ResumenCaja />

      {isAdmin && (
        <section className="card">
          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-xl bg-slate-100 p-2 text-slate-600 dark:bg-dark-card dark:text-dark-text">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                Historico
              </p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Totales acumulados</h2>
            </div>
          </div>
          {loadingHistorico ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[...Array(5)].map((_, i) => (
                <SkeletonLoader key={i} type="metric" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <MiniStat label="Total Pedidos" value={formatNumber(resumenHistorico.pedidosTotales)} />
              <MiniStat label="Total Sandwiches" value={formatNumber(resumenHistorico.totalSandwiches)} />
              <MiniStat label="Total Ingresos" value={formatCurrency(resumenHistorico.totalIngresos)} />
              <MiniStat label="Entregados" value={formatNumber(resumenHistorico.entregados)} />
              <MiniStat label="Pendientes" value={formatNumber(resumenHistorico.pendientes)} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function DashboardKpi({
  label,
  value,
  meta,
  icon: Icon,
  accent = 'default',
}: {
  label: string;
  value: string;
  meta: string;
  icon: typeof Package;
  accent?: 'default' | 'amber' | 'emerald' | 'rose';
}) {
  const accentMap: Record<string, string> = {
    default: 'bg-slate-100 text-slate-600',
    amber: 'bg-amber-100 text-amber-600',
    emerald: 'bg-emerald-100 text-emerald-600',
    rose: 'bg-rose-100 text-rose-600',
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">
          {label}
        </p>
        <span className={`flex h-8 w-8 items-center justify-center rounded-full ${accentMap[accent]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
      <p className="text-xs text-slate-500 dark:text-dark-text-secondary">{meta}</p>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
      <p className="text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-dark-text-secondary">{label}</p>
      <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}




