'use client';

import { useEffect, useState } from 'react';
import { Package, TrendingUp, ChefHat, CheckCircle, Clock, BarChart3 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ResumenCaja from '@/components/ResumenCaja';
import SkeletonLoader from '@/components/SkeletonLoader';
import { FECHAS_CAPACIDAD_DESTACADAS } from '@/lib/capacidad';
import type { VariedadNombre } from '@/lib/variedades';
import { getCategoriaBase } from '@/lib/variedades';

interface ResumenPedidos {
  pedidosTotales: number;
  entregados: number;
  pendientes: number;
  totalSandwiches: number;
  totalIngresos: number;
}

const resumenInicial: ResumenPedidos = {
  pedidosTotales: 0,
  entregados: 0,
  pendientes: 0,
  totalSandwiches: 0,
  totalIngresos: 0,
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

export default function Home() {
  const { isAdmin } = useAuth();
  const [resumenDia, setResumenDia] = useState<ResumenPedidos>(resumenInicial);
  const [resumenHistorico, setResumenHistorico] = useState<ResumenPedidos>(resumenInicial);
  const [loadingDia, setLoadingDia] = useState(true);
  const [loadingHistorico, setLoadingHistorico] = useState(true);
  const mostrarCapacidadEspecial = false;
  const [capacidadEspecial, setCapacidadEspecial] = useState<Record<string, number>>(() => ({
    ...CAPACIDAD_BASE,
  }));

  useEffect(() => {
    void fetchResumenes();
  }, []);

  const fetchResumenes = async () => {
    const hoy = new Date();
    const inicioDia = new Date(hoy);
    inicioDia.setHours(0, 0, 0, 0);
    const finDia = new Date(inicioDia);
    finDia.setDate(finDia.getDate() + 1);
    const hoyStr = inicioDia.toISOString().split('T')[0];

    setLoadingDia(true);
    setLoadingHistorico(true);

    try {
      const [pedidosDiaResponse, pedidosHistoricosResponse] = await Promise.all([
        supabase
          .from('pedidos')
          .select('id, estado_pedido, saldo_restante_pagado, precio_total, sena, sandwiches(cantidad)')
          .eq('fecha_retiro', hoyStr),
        supabase
          .from('pedidos')
          .select('id, estado_pedido, saldo_restante_pagado, precio_total, sena, fecha_retiro, sandwiches(cantidad, variedad)'),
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
    } finally {
      setLoadingDia(false);
      setLoadingHistorico(false);
    }
  };

  return (
    <div className="max-w-screen-2xl mx-auto">
      <div className="text-center mb-6 sm:mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2 transition-colors sm:text-4xl lg:text-5xl tracking-tight">
          Las Delicias
        </h1>
        <p className="text-base text-slate-500 dark:text-slate-400 transition-colors sm:text-lg">
          Sistema de Gestión de Pedidos
        </p>
      </div>

      {/* Resumen de caja */}
      <ResumenCaja />

      {/* Capacidad especial */}
      {mostrarCapacidadEspecial && (
        <section className="card mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
                Capacidad especial
              </p>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                Capacidad Fiestas 2025
              </h2>
              <p className="text-xs text-slate-600 dark:text-dark-text-secondary sm:text-sm">
                Seguimiento en tiempo real de los sandwiches de 12.000 sándwiches por día.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FECHAS_CAPACIDAD_DESTACADAS.map(({ date, label, capacidad }) => {
              const ocupado = capacidadEspecial[date] ?? 0;
              const restante = Math.max(capacidad - ocupado, 0);
              const porcentaje = Math.min(100, Math.round((ocupado / capacidad) * 100));

              // Colores dinámicos según porcentaje
              const getColorClasses = () => {
                if (porcentaje >= 91) {
                  return {
                    bg: "bg-red-500 dark:bg-red-600",
                    text: "text-red-700 dark:text-red-300",
                    bgLight: "bg-red-50 dark:bg-red-900/20",
                    progressBg: "bg-red-100 dark:bg-red-900/30",
                  };
                } else if (porcentaje >= 71) {
                  return {
                    bg: "bg-yellow-500 dark:bg-yellow-600",
                    text: "text-yellow-700 dark:text-yellow-300",
                    bgLight: "bg-yellow-50 dark:bg-yellow-900/20",
                    progressBg: "bg-yellow-100 dark:bg-yellow-900/30",
                  };
                } else {
                  return {
                    bg: "bg-emerald-500 dark:bg-emerald-600",
                    text: "text-emerald-700 dark:text-emerald-300",
                    bgLight: "bg-emerald-50 dark:bg-emerald-900/20",
                    progressBg: "bg-emerald-100 dark:bg-emerald-900/30",
                  };
                }
              };

              const colors = getColorClasses();

              return (
                <div
                  key={date}
                  className={`rounded-2xl border border-primary/15 p-4 shadow-sm dark:border-dark-border ${colors.bgLight} transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:border-primary/30`}
                >
                  <p className="text-xs uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
                    {label}
                  </p>
                  <div className="mt-1 flex flex-col gap-1">
                    <div className="flex items-baseline gap-2">
                      <p className={`text-3xl font-extrabold ${colors.text} sm:text-4xl`}>
                        {formatNumber(restante)}
                      </p>
                      <span className={`text-sm font-semibold ${colors.text}`}>
                        disponibles
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-dark-text-secondary">
                      Usados: {formatNumber(ocupado)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
                      Capacidad: {formatNumber(capacidad)} sandwiches
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <div className={`h-3.5 flex-1 rounded-full ${colors.progressBg} relative overflow-hidden`}>
                      <div
                        className={`h-3.5 rounded-full ${colors.bg} transition-all duration-500 ease-out`}
                        style={{ width: `${porcentaje}%` }}
                      />
                    </div>
                    <span className="min-w-[38px] text-right text-xs font-bold text-slate-600 dark:text-dark-text-secondary">
                      {porcentaje}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Resumen del día */}
      <section className="mb-10 animate-fade-in">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg text-primary">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Resumen del día</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Estado actual de la operación</p>
            </div>
          </div>
        </div>

        {loadingDia ? (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[...Array(5)].map((_, i) => (
              <SkeletonLoader key={i} type="metric" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <MetricCard
              label="Pedidos del día"
              value={formatNumber(resumenDia.pedidosTotales)}
              icon={Package}
              trend="neutral"
            />
            <MetricCard
              label="Total Sandwiches"
              value={formatNumber(resumenDia.totalSandwiches)}
              icon={ChefHat}
              accentColor="text-blue-600"
            />
            <MetricCard
              label="Ingresos"
              value={formatCurrency(resumenDia.totalIngresos)}
              icon={TrendingUp}
              accentColor="text-emerald-600"
              isPrimary
            />
            <MetricCard
              label="Entregados"
              value={formatNumber(resumenDia.entregados)}
              icon={CheckCircle}
              accentColor="text-green-600"
            />
            <MetricCard
              label="Pendientes"
              value={formatNumber(resumenDia.pendientes)}
              icon={Clock}
              accentColor="text-amber-500"
            />
          </div>
        )}
      </section>

      {/* Resumen histórico - Solo para admins */}
      {isAdmin && (
        <section className="mb-8 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Histórico</h2>
          </div>

          {loadingHistorico ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[...Array(5)].map((_, i) => (
                <SkeletonLoader key={i} type="metric" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <MetricCard
                label="Total Pedidos"
                value={formatNumber(resumenHistorico.pedidosTotales)}
                icon={Package}
                variant="simple"
              />
              <MetricCard
                label="Total Sandwiches"
                value={formatNumber(resumenHistorico.totalSandwiches)}
                icon={ChefHat}
                variant="simple"
              />
              <MetricCard
                label="Total Ingresos"
                value={formatCurrency(resumenHistorico.totalIngresos)}
                icon={TrendingUp}
                variant="simple"
                accentColor="text-emerald-600"
              />
              <MetricCard
                label="Entregados"
                value={formatNumber(resumenHistorico.entregados)}
                icon={CheckCircle}
                variant="simple"
              />
              <MetricCard
                label="Pendientes"
                value={formatNumber(resumenHistorico.pendientes)}
                icon={Clock}
                variant="simple"
              />
            </div>
          )}
        </section>
      )}

    </div>
  );
}

// Sub-components for cleaner code
function MetricCard({
  label,
  value,
  icon: Icon,
  accentColor = "text-primary",
  isPrimary = false,
  variant = 'default',
  trend
}: {
  label: string,
  value: string,
  icon: any,
  accentColor?: string,
  isPrimary?: boolean,
  variant?: 'default' | 'simple',
  trend?: 'up' | 'down' | 'neutral'
}) {
  if (variant === 'simple') {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1 opacity-80">{label}</p>
        <div className="flex items-baseline gap-2">
          <p className="text-xl font-bold text-slate-900 dark:text-white">{value}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`
      relative overflow-hidden rounded-xl p-5 border transition-all duration-200 group
      ${isPrimary
        ? 'bg-white dark:bg-slate-800 border-primary/20 dark:border-slate-700 shadow-sm hover:border-primary/40'
        : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm dark:bg-slate-800 dark:border-slate-700'
      }
    `}>
      <div className="flex flex-col h-full justify-between">
        <div className="flex items-start justify-between mb-4">
          <div className={`
            p-2 rounded-lg transition-colors
            ${isPrimary ? 'bg-primary/10 text-primary' : 'bg-slate-50 text-slate-500 dark:bg-slate-700 dark:text-slate-400 group-hover:bg-slate-100 dark:group-hover:bg-slate-600'}
          `}>
            <Icon className={`w-5 h-5 ${isPrimary ? '' : accentColor}`} />
          </div>
        </div>

        <div>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-1">
            {value}
          </p>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            {label}
          </p>
        </div>
      </div>
    </div>
  );
}




