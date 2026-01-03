'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Users,
  ShoppingBag,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';

type PedidoRow = {
  id: string;
  created_at?: string | null;
  updated_at?: string | null;
  fecha_retiro?: string | null;
  hora_retiro?: string | null;
  estado_pedido?: string | null;
  estado_pago?: string | null;
  precio_total?: number | null;
  sena?: number | null;
  fecha_pago_sena?: string | null;
  fecha_pago_saldo?: string | null;
  medio_pago_sena?: string | null;
  medio_pago_saldo?: string | null;
  saldo_restante_pagado?: boolean | null;
  en_espera?: boolean | null;
  cliente?: { apellido_nombre?: string | null } | null;
  sandwiches?: Array<{ cantidad?: number | null; variedad?: string | null }> | null;
};

type SeriePoint = { label: string; value: number };

const toISODate = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const buildDateRange = (start: Date, end: Date) => {
  const days: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    days.push(toISODate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
};

const safeDate = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const toDateTime = (date?: string | null, time?: string | null) => {
  if (!date) return null;
  const sanitizedTime = time?.trim() ? time.trim() : '00:00:00';
  const value = sanitizedTime.length === 5 ? `${sanitizedTime}:00` : sanitizedTime;
  return safeDate(`${date}T${value}`);
};

const normalizeText = (value?: string | null) =>
  (value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const diffMinutes = (start: Date, end: Date) =>
  Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));

const formatDuration = (minutes: number) => {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0m';
  const totalMinutes = Math.round(minutes);
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  if (hours === 0) return `${remainingMinutes}m`;
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  if (days > 0) return `${days}d ${remainingHours}h`;
  return `${hours}h ${remainingMinutes}m`;
};

const formatDelta = (current: number, previous: number) => {
  if (previous <= 0) {
    return { value: '—', trend: 'flat' as const };
  }
  const delta = ((current - previous) / previous) * 100;
  const rounded = Math.round(delta * 10) / 10;
  return {
    value: `${rounded > 0 ? '+' : ''}${rounded.toLocaleString('es-AR')}%`,
    trend: rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat',
  };
};

const buildSerie = (labels: string[], source: Map<string, number>): SeriePoint[] =>
  labels.map((label) => ({ label, value: source.get(label) ?? 0 }));

const getMonthLabel = (value: string) => {
  const [year, month] = value.split('-');
  if (!year || !month) return value;
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('es-AR', {
    month: 'short',
    year: '2-digit',
  });
};

const formatTooltipDate = (value: string) => {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('es-AR', { day: '2-digit', month: 'short' });
};

const SerieChart = ({
  title,
  series,
  activeIndex,
  onHover,
  formatValue,
}: {
  title: string;
  series: SeriePoint[];
  activeIndex: number | null;
  onHover: (index: number | null) => void;
  formatValue: (value: number) => string;
}) => {
  const width = 640;
  const height = 180;
  const paddingX = 32;
  const paddingY = 24;
  const maxValue = Math.max(...series.map((point) => point.value), 1);
  const stepX = series.length > 1 ? (width - paddingX * 2) / (series.length - 1) : 0;
  const points = series.map((point, index) => {
    const x = paddingX + stepX * index;
    const y = paddingY + (height - paddingY * 2) * (1 - point.value / maxValue);
    return { x, y, ...point };
  });
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`)
    .join(' ');
  const activePoint = activeIndex !== null ? points[activeIndex] : null;

  return (
    <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-primary-dark dark:text-white">{title}</h3>
        {activePoint && (
          <div className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary-dark dark:bg-primary/20 dark:text-white">
            {formatTooltipDate(activePoint.label)} · {formatValue(activePoint.value)}
          </div>
        )}
      </div>
      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-44 w-full min-w-[560px]"
          role="img"
        >
          <defs>
            <linearGradient id="serieLine" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d={`${line} L ${width - paddingX},${height - paddingY} L ${paddingX},${height - paddingY} Z`}
            fill="url(#serieLine)"
          />
          <path d={line} fill="none" stroke="#F59E0B" strokeWidth="2.5" />
          {points.map((point, index) => (
            <circle
              key={point.label}
              cx={point.x}
              cy={point.y}
              r={index === activeIndex ? 5 : 3}
              fill={index === activeIndex ? '#B45309' : '#F59E0B'}
              onMouseEnter={() => onHover(index)}
              onMouseLeave={() => onHover(null)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
};

const BarChart = ({
  title,
  items,
  formatValue,
}: {
  title: string;
  items: Array<{ label: string; value: number }>;
  formatValue: (value: number) => string;
}) => {
  const maxValue = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
      <h3 className="text-base font-semibold text-primary-dark dark:text-white">{title}</h3>
      <div className="mt-3 space-y-3">
        {items.map((item) => (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="text-primary-dark/70 dark:text-dark-text-secondary">{item.label}</span>
              <span className="font-semibold text-primary-dark dark:text-white">
                {formatValue(item.value)}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-primary/10">
              <div
                className="h-2 rounded-full bg-primary"
                style={{ width: `${Math.min(100, (item.value / maxValue) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function EstadisticasPage() {
  const { isAdmin } = useAuth();
  const [rangeDays, setRangeDays] = useState(30);
  const [dateFrom, setDateFrom] = useState(() => {
    const end = new Date();
    return toISODate(addDays(end, -29));
  });
  const [dateTo, setDateTo] = useState(() => toISODate(new Date()));
  const [loading, setLoading] = useState(true);
  const [pedidos, setPedidos] = useState<PedidoRow[]>([]);
  const [pedidosPrevios, setPedidosPrevios] = useState<PedidoRow[]>([]);
  const [activeSerieIndex, setActiveSerieIndex] = useState<number | null>(null);
  const [activeRevenueIndex, setActiveRevenueIndex] = useState<number | null>(null);

  const rangeStart = useMemo(() => safeDate(`${dateFrom}T00:00:00`) ?? addDays(new Date(), -29), [dateFrom]);
  const rangeEnd = useMemo(() => safeDate(`${dateTo}T00:00:00`) ?? new Date(), [dateTo]);
  const prevStart = useMemo(() => addDays(rangeStart, -rangeDays), [rangeStart, rangeDays]);

  useEffect(() => {
    const start = safeDate(`${dateFrom}T00:00:00`);
    const end = safeDate(`${dateTo}T00:00:00`);
    if (!start || !end) return;
    const normalizedStart = start <= end ? start : end;
    const normalizedEnd = start <= end ? end : start;
    const days =
      Math.max(1, Math.ceil((normalizedEnd.getTime() - normalizedStart.getTime()) / 86400000) + 1);
    setRangeDays(days);
  }, [dateFrom, dateTo]);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    const rangeStartIso = rangeStart.toISOString();
    const rangeEndIso = addDays(rangeEnd, 1).toISOString();
    const prevStartIso = prevStart.toISOString();

    try {
      const { data, error } = await supabase
        .from('pedidos')
        .select(
          'id, created_at, updated_at, fecha_retiro, hora_retiro, estado_pedido, estado_pago, precio_total, sena, fecha_pago_sena, fecha_pago_saldo, medio_pago_sena, medio_pago_saldo, saldo_restante_pagado, en_espera, cliente:clientes(apellido_nombre), sandwiches(cantidad, variedad)'
        )
        .gte('created_at', prevStartIso)
        .lt('created_at', rangeEndIso);

      if (error) throw error;

      const all = (data as PedidoRow[]) ?? [];
      const current = all.filter((row) => {
        const date = safeDate(row.created_at);
        return date ? date >= rangeStart && date <= rangeEnd : false;
      });
      const prev = all.filter((row) => {
        const date = safeDate(row.created_at);
        return date ? date >= prevStart && date < rangeStart : false;
      });
      setPedidos(current);
      setPedidosPrevios(prev);
    } catch (err) {
      console.error('Error cargando estadísticas:', err);
      setPedidos([]);
      setPedidosPrevios([]);
    } finally {
      setLoading(false);
    }
  }, [prevStart, rangeEnd, rangeStart]);

  useEffect(() => {
    if (isAdmin) {
      void fetchStats();
    }
  }, [fetchStats, isAdmin]);

  const dayLabels = useMemo(() => buildDateRange(rangeStart, rangeEnd), [rangeStart, rangeEnd]);

  const {
    totalPedidos,
    totalIngresos,
    totalSandwiches,
    pedidosPagados,
    pedidosSenados,
    ticketPromedio,
    promedioProductos,
    ingresoPorProducto,
    clientesUnicos,
    saldoPendienteTotal,
    pedidosSaldoPendiente,
    pedidosEnEspera,
    tiempoPreparacionPromedio,
    tiempoEntregaPromedio,
    tiempoEsperaPromedio,
    tiempoAnticipacionPromedio,
    mediosPagoMontos,
    mediosPagoConteo,
    pedidosSerie,
    ingresosSerie,
    topProductos,
    topClientes,
    estacionalidad,
    weekdaySerie,
    estadosSerie,
    estados,
    deltaPedidos,
    deltaIngresos,
  } = useMemo(() => {
    const totalPedidos = pedidos.length;
    const totalIngresos = pedidos.reduce(
      (sum, pedido) => sum + Number(pedido.precio_total ?? 0),
      0
    );
    const saldoPendienteTotal = pedidos.reduce((sum, pedido) => {
      if (pedido.saldo_restante_pagado) return sum;
      const sena = Number(pedido.sena ?? 0);
      const saldo = Math.max(0, Number(pedido.precio_total ?? 0) - sena);
      return sum + saldo;
    }, 0);
    const pedidosSaldoPendiente = pedidos.filter((pedido) => !pedido.saldo_restante_pagado).length;
    const totalSandwiches = pedidos.reduce((sum, pedido) => {
      const items = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
      return sum + items.reduce((acc, item) => acc + Number(item.cantidad ?? 0), 0);
    }, 0);
    const pedidosPagados = pedidos.filter(
      (pedido) => (pedido.estado_pago ?? '').toLowerCase() === 'pagado totalmente'
    ).length;
    const pedidosSenados = pedidos.filter(
      (pedido) => (pedido.estado_pago ?? '').toLowerCase() === 'señado'
    ).length;
    const ticketPromedio = totalPedidos > 0 ? totalIngresos / totalPedidos : 0;
    const promedioProductos = totalPedidos > 0 ? totalSandwiches / totalPedidos : 0;
    const ingresoPorProducto = totalSandwiches > 0 ? totalIngresos / totalSandwiches : 0;

    const medioPagoMontosMap = new Map<string, number>();
    const medioPagoConteoMap = new Map<string, number>();
    const addMedioPago = (medio: string | null | undefined, monto: number) => {
      if (!Number.isFinite(monto) || monto <= 0) return;
      const key = medio?.trim() || 'Sin medio';
      medioPagoMontosMap.set(key, (medioPagoMontosMap.get(key) ?? 0) + monto);
      medioPagoConteoMap.set(key, (medioPagoConteoMap.get(key) ?? 0) + 1);
    };

    const now = new Date();
    const tiemposPreparacion: number[] = [];
    const tiemposEntrega: number[] = [];
    const tiemposEspera: number[] = [];
    const tiemposAnticipacion: number[] = [];
    let pedidosEnEspera = 0;

    pedidos.forEach((pedido) => {
      const created = safeDate(pedido.created_at);
      const updated = safeDate(pedido.updated_at);
      const estado = normalizeText(pedido.estado_pedido);
      const sena = Number(pedido.sena ?? 0);
      const saldoPagado = pedido.saldo_restante_pagado
        ? Math.max(0, Number(pedido.precio_total ?? 0) - sena)
        : 0;

      if (sena > 0) {
        addMedioPago(pedido.medio_pago_sena ?? null, sena);
      }
      if (saldoPagado > 0) {
        addMedioPago(pedido.medio_pago_saldo ?? null, saldoPagado);
      }

      if (estado === 'en preparacion' && updated) {
        tiemposPreparacion.push(diffMinutes(updated, now));
      }

      if (estado === 'entregado' && created && updated && updated >= created) {
        tiemposEntrega.push(diffMinutes(created, updated));
      }

      if (pedido.en_espera) {
        pedidosEnEspera += 1;
        const base = safeDate(pedido.fecha_pago_sena) ?? created;
        if (base) {
          tiemposEspera.push(diffMinutes(base, now));
        }
      }

      if (created) {
        const retiro = toDateTime(pedido.fecha_retiro, pedido.hora_retiro);
        if (retiro && retiro >= created) {
          tiemposAnticipacion.push(diffMinutes(created, retiro));
        }
      }
    });

    const avg = (values: number[]) =>
      values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    const tiempoPreparacionPromedio = avg(tiemposPreparacion);
    const tiempoEntregaPromedio = avg(tiemposEntrega);
    const tiempoEsperaPromedio = avg(tiemposEspera);
    const tiempoAnticipacionPromedio = avg(tiemposAnticipacion);

    const mediosPagoMontos = Array.from(medioPagoMontosMap.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
    const mediosPagoConteo = Array.from(medioPagoConteoMap.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);

    const pedidosPorDia = new Map<string, number>();
    const ingresosPorDia = new Map<string, number>();
    pedidos.forEach((pedido) => {
      const date = safeDate(pedido.created_at);
      if (!date) return;
      const key = toISODate(date);
      pedidosPorDia.set(key, (pedidosPorDia.get(key) ?? 0) + 1);
      ingresosPorDia.set(key, (ingresosPorDia.get(key) ?? 0) + Number(pedido.precio_total ?? 0));
    });

    const pedidosSerie = buildSerie(dayLabels, pedidosPorDia);
    const ingresosSerie = buildSerie(dayLabels, ingresosPorDia);

    const productosMap = new Map<string, number>();
    pedidos.forEach((pedido) => {
      (pedido.sandwiches ?? []).forEach((item) => {
        const key = item.variedad ?? 'Sin variedad';
        productosMap.set(key, (productosMap.get(key) ?? 0) + Number(item.cantidad ?? 0));
      });
    });

    const topProductos = Array.from(productosMap.entries())
      .map(([nombre, cantidad]) => ({ nombre, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 6);

    const clientesMap = new Map<string, number>();
    pedidos.forEach((pedido) => {
      const cliente = pedido.cliente?.apellido_nombre || 'Sin cliente';
      clientesMap.set(cliente, (clientesMap.get(cliente) ?? 0) + 1);
    });
    const clientesUnicos = clientesMap.size;
    const topClientes = Array.from(clientesMap.entries())
      .map(([nombre, cantidad]) => ({ nombre, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 6);

    const mesesMap = new Map<string, number>();
    pedidos.forEach((pedido) => {
      const base = pedido.fecha_retiro ? `${pedido.fecha_retiro}T00:00:00` : pedido.created_at;
      const date = safeDate(base ?? undefined);
      if (!date) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      mesesMap.set(key, (mesesMap.get(key) ?? 0) + 1);
    });
    const estacionalidad = Array.from(mesesMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([mes, cantidad]) => ({ mes, cantidad }));

    const estadosMap = new Map<string, number>();
    pedidos.forEach((pedido) => {
      const estado = pedido.estado_pedido || 'Sin estado';
      estadosMap.set(estado, (estadosMap.get(estado) ?? 0) + 1);
    });
    const estados = Array.from(estadosMap.entries())
      .map(([estado, cantidad]) => ({ estado, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad);
    const estadosSerie = estados.map((item) => ({ label: item.estado, value: item.cantidad }));

    const weekdayMap = new Map<string, number>();
    pedidos.forEach((pedido) => {
      const date = safeDate(pedido.created_at);
      if (!date) return;
      const label = date.toLocaleDateString('es-AR', { weekday: 'short' });
      weekdayMap.set(label, (weekdayMap.get(label) ?? 0) + 1);
    });
    const weekdaySerie = Array.from(weekdayMap.entries()).map(([label, value]) => ({
      label,
      value,
    }));

    const totalIngresosPrev = pedidosPrevios.reduce(
      (sum, pedido) => sum + Number(pedido.precio_total ?? 0),
      0
    );
    const deltaPedidos = formatDelta(totalPedidos, pedidosPrevios.length);
    const deltaIngresos = formatDelta(totalIngresos, totalIngresosPrev);

    return {
      totalPedidos,
      totalIngresos,
      totalSandwiches,
      pedidosPagados,
      pedidosSenados,
      ticketPromedio,
      promedioProductos,
      ingresoPorProducto,
      clientesUnicos,
      saldoPendienteTotal,
      pedidosSaldoPendiente,
      pedidosEnEspera,
      tiempoPreparacionPromedio,
      tiempoEntregaPromedio,
      tiempoEsperaPromedio,
      tiempoAnticipacionPromedio,
      mediosPagoMontos,
      mediosPagoConteo,
      pedidosSerie,
      ingresosSerie,
      topProductos,
      topClientes,
      estacionalidad,
      weekdaySerie,
      estadosSerie,
      estados,
      deltaPedidos,
      deltaIngresos,
    };
  }, [dayLabels, pedidos, pedidosPrevios]);

  if (!isAdmin) {
    return (
      <div className="card max-w-3xl mx-auto text-center space-y-4">
        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Acceso restringido</h1>
        <p className="text-primary-dark/70 dark:text-dark-text-secondary">
          Solo administradores pueden ver las estadísticas.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-screen-2xl space-y-6">
      <header className="card flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
            Estadísticas
          </p>
          <h1 className="text-3xl font-bold text-primary-dark dark:text-white">
            Dashboard operativo
          </h1>
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Seguimiento de pedidos, productos y comportamiento de clientes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[7, 30, 90].map((days) => {
            const label = `\u00daltimos ${days} d\u00edas`;
            return (
              <button
                key={days}
                type="button"
                onClick={() => {
                  const end = new Date();
                  setDateTo(toISODate(end));
                  setDateFrom(toISODate(addDays(end, -(days - 1))));
                }}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  rangeDays === days
                    ? 'bg-primary text-white shadow-md'
                    : 'border border-primary/20 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover'
                }`}
              >
                {label}
              </button>
            );
          })}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/15 bg-white px-3 py-2 text-sm font-semibold text-primary-dark dark:border-dark-border dark:bg-dark-card dark:text-white">
            <div className="flex items-center gap-2">
              <span>Desde</span>
              <input
                type="date"
                className="input-field !h-9 !px-3 !py-1 text-sm !w-36"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <span>Hasta</span>
              <input
                type="date"
                className="input-field !h-9 !px-3 !py-1 text-sm !w-36"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
              />
            </div>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="card text-sm text-primary-dark/70 dark:text-dark-text-secondary">
          Cargando estadísticas...
        </div>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Pedidos
                </p>
                <BarChart3 className="h-5 w-5 text-primary" />
              </div>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatNumber(totalPedidos)}
              </p>
              <div className="mt-2 flex items-center gap-2 text-xs font-semibold">
                {deltaPedidos.trend === 'up' ? (
                  <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                ) : deltaPedidos.trend === 'down' ? (
                  <ArrowDownRight className="h-4 w-4 text-red-600" />
                ) : (
                  <span className="h-4 w-4" />
                )}
                <span className="text-primary-dark/70 dark:text-dark-text-secondary">
                  {deltaPedidos.value} vs periodo anterior
                </span>
              </div>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Ingresos
                </p>
                <TrendingUp className="h-5 w-5 text-primary" />
              </div>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatCurrency(totalIngresos)}
              </p>
              <div className="mt-2 flex items-center gap-2 text-xs font-semibold">
                {deltaIngresos.trend === 'up' ? (
                  <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                ) : deltaIngresos.trend === 'down' ? (
                  <ArrowDownRight className="h-4 w-4 text-red-600" />
                ) : (
                  <span className="h-4 w-4" />
                )}
                <span className="text-primary-dark/70 dark:text-dark-text-secondary">
                  {deltaIngresos.value} vs periodo anterior
                </span>
              </div>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Productos
              </p>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatNumber(totalSandwiches)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                Promedio: {formatNumber(Math.round(promedioProductos))} por pedido
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Clientes
                </p>
                <Users className="h-5 w-5 text-primary" />
              </div>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatNumber(clientesUnicos)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                Pedidos señados: {formatNumber(pedidosSenados)}
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Ticket promedio
              </p>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatCurrency(ticketPromedio)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                Pagados: {formatNumber(pedidosPagados)} pedidos
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <div className="flex items-center justify-between">
                <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Ingreso por producto
                </p>
                <ShoppingBag className="h-5 w-5 text-primary" />
              </div>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatCurrency(ingresoPorProducto)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
              </p>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Preparacion
              </p>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatDuration(tiempoPreparacionPromedio)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                Promedio actual de pedidos en preparacion
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Espera
              </p>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatDuration(tiempoEsperaPromedio)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                Promedio actual de lista de espera ({formatNumber(pedidosEnEspera)} pedidos)
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Entrega
              </p>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatDuration(tiempoEntregaPromedio)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                Tiempo hasta entrega (aprox.)
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Anticipacion
              </p>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatDuration(tiempoAnticipacionPromedio)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                Tiempo entre pedido y retiro programado
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Saldo pendiente
              </p>
              <p className="mt-3 text-3xl font-bold text-primary-dark dark:text-white">
                {formatCurrency(saldoPendienteTotal)}
              </p>
              <p className="mt-2 text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                {formatNumber(pedidosSaldoPendiente)} pedidos con saldo
              </p>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <BarChart
              title="Ingresos por medio de pago"
              items={mediosPagoMontos}
              formatValue={(value) => formatCurrency(value)}
            />
            <BarChart
              title="Uso de medios de pago"
              items={mediosPagoConteo}
              formatValue={(value) => formatNumber(value)}
            />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <SerieChart
              title="Tendencia de pedidos"
              series={pedidosSerie}
              activeIndex={activeSerieIndex}
              onHover={setActiveSerieIndex}
              formatValue={(value) => `${formatNumber(value)} pedidos`}
            />
            <SerieChart
              title="Ingresos por día"
              series={ingresosSerie}
              activeIndex={activeRevenueIndex}
              onHover={setActiveRevenueIndex}
              formatValue={(value) => formatCurrency(value)}
            />
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card lg:col-span-1">
              <h3 className="text-base font-semibold text-primary-dark dark:text-white">Top productos</h3>
              <div className="mt-3 space-y-2">
                {topProductos.map((item) => (
                  <div key={item.nombre} className="flex items-center justify-between text-sm">
                    <span className="text-primary-dark/80 dark:text-dark-text-secondary">{item.nombre}</span>
                    <span className="font-semibold text-primary-dark dark:text-white">
                      {formatNumber(item.cantidad)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card lg:col-span-1">
              <h3 className="text-base font-semibold text-primary-dark dark:text-white">Pedidos por cliente</h3>
              <div className="mt-3 space-y-2">
                {topClientes.map((item) => (
                  <div key={item.nombre} className="flex items-center justify-between text-sm">
                    <span className="text-primary-dark/80 dark:text-dark-text-secondary">{item.nombre}</span>
                    <span className="font-semibold text-primary-dark dark:text-white">
                      {formatNumber(item.cantidad)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card lg:col-span-1">
              <h3 className="text-base font-semibold text-primary-dark dark:text-white">Estacionalidad</h3>
              {(() => {
                const maxValue = Math.max(...estacionalidad.map((item) => item.cantidad), 1);
                return (
              <div className="mt-3 space-y-3">
                {estacionalidad.map((item) => (
                  <div key={item.mes} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-primary-dark/70 dark:text-dark-text-secondary">
                        {getMonthLabel(item.mes)}
                      </span>
                      <span className="font-semibold text-primary-dark dark:text-white">
                        {formatNumber(item.cantidad)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-primary/10">
                      <div
                        className="h-2 rounded-full bg-primary"
                        style={{
                          width: `${Math.min(100, (item.cantidad / maxValue) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
                );
              })()}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <BarChart
              title="Pedidos por estado"
              items={estadosSerie}
              formatValue={(value) => formatNumber(value)}
            />
            <BarChart
              title="Pedidos por día de la semana"
              items={weekdaySerie}
              formatValue={(value) => formatNumber(value)}
            />
          </section>

          <section className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
            <h3 className="text-base font-semibold text-primary-dark dark:text-white">Estado de pedidos</h3>
            <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {estados.map((estado) => (
                <div key={estado.estado} className="rounded-xl border border-primary/10 bg-primary/5 p-3">
                  <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                    {estado.estado}
                  </p>
                  <p className="text-2xl font-bold text-primary-dark dark:text-white">
                    {formatNumber(estado.cantidad)}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-primary/15 bg-white p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/30 hover:bg-primary/5 dark:hover:bg-dark-hover/50 dark:hover:border-dark-border/70 dark:border-dark-border dark:bg-dark-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Reportes
                </p>
                <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                  Reportes operativos
                </h3>
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                  Descarga reportes y exporta datos para auditoría o planificación.
                </p>
              </div>
              <Link
                href="/reportes"
                className="btn-primary flex items-center gap-2"
              >
                Ver reportes
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
