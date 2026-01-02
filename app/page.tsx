'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Package, Users, TrendingUp, PlusCircle, UserCheck, ChefHat, CheckCircle, Clock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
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
        <h1 className="text-3xl font-bold text-primary dark:text-dark-accent mb-3 transition-colors duration-400 sm:text-4xl sm:mb-4 lg:text-5xl">
          Las Delicias
        </h1>
        <p className="text-base text-primary-dark dark:text-dark-text-secondary transition-colors duration-400 sm:text-lg lg:text-xl">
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
            <p className="text-sm uppercase tracking-[0.4em] text-primary-dark/70 dark:text-dark-text-secondary">
              Capacidad especial
            </p>
            <h2 className="text-xl font-bold text-primary-dark dark:text-white sm:text-2xl">
              Capacidad Fiestas 2025
            </h2>
            <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary sm:text-sm">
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
                className={`rounded-2xl border border-primary/15 p-4 shadow-sm dark:border-dark-border ${colors.bgLight} transition-all duration-300 hover:shadow-md`}
              >
                <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  {label}
                </p>
                <div className="mt-1 flex flex-col gap-1">
                  <div className="flex items-baseline gap-2">
                    <p className={`text-3xl font-extrabold ${colors.text} sm:text-4xl`}>
                      {restante.toLocaleString('es-AR')}
                    </p>
                    <span className={`text-sm font-semibold ${colors.text}`}>
                      disponibles
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                    Usados: {ocupado.toLocaleString('es-AR')}
                  </p>
                  <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                    Capacidad: {capacidad.toLocaleString('es-AR')} sandwiches
                  </p>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className={`h-3.5 flex-1 rounded-full ${colors.progressBg} relative overflow-hidden`}>
                    <div
                      className={`h-3.5 rounded-full ${colors.bg} transition-all duration-500 ease-out`}
                      style={{ width: `${porcentaje}%` }}
                    />
                  </div>
                  <span className="min-w-[38px] text-right text-xs font-bold text-primary-dark/60 dark:text-dark-text-secondary">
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
      <div className="card mb-8 bg-gradient-to-r from-primary-light to-primary-medium dark:from-dark-card dark:to-dark-hover">
        <div className="flex items-center mb-4">
          <TrendingUp className="w-8 h-8 text-primary dark:text-dark-accent mr-3 transition-colors duration-400" />
          <h2 className="text-xl font-bold text-primary-dark dark:text-white sm:text-2xl">Resumen del día</h2>
        </div>
        {loadingDia ? (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[...Array(5)].map((_, i) => (
              <SkeletonLoader key={i} type="metric" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-gradient-to-br from-orange-50 to-white dark:from-orange-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-orange-200/50 dark:border-orange-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
              <Package className="w-7 h-7 text-primary dark:text-dark-accent mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
              <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Pedidos del día</p>
              <p className="text-3xl font-extrabold text-primary dark:text-dark-accent sm:text-4xl">{resumenDia.pedidosTotales}</p>
            </div>
            <div className="bg-gradient-to-br from-blue-50 to-white dark:from-blue-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-blue-200/50 dark:border-blue-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
              <ChefHat className="w-7 h-7 text-blue-600 dark:text-blue-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
              <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Total Sandwiches</p>
              <p className="text-3xl font-extrabold text-blue-600 dark:text-blue-400 sm:text-4xl">{resumenDia.totalSandwiches}</p>
            </div>
            <div className="bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-emerald-200/50 dark:border-emerald-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
              <TrendingUp className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
              <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Ingresos del día</p>
              <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 sm:text-3xl">{formatCurrency(resumenDia.totalIngresos)}</p>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-white dark:from-green-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-green-200/50 dark:border-green-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
              <CheckCircle className="w-7 h-7 text-green-600 dark:text-green-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
              <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Entregados</p>
              <p className="text-3xl font-extrabold text-green-600 dark:text-green-400 sm:text-4xl">{resumenDia.entregados}</p>
            </div>
            <div className="bg-gradient-to-br from-amber-50 to-white dark:from-amber-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-amber-200/50 dark:border-amber-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
              <Clock className="w-7 h-7 text-amber-600 dark:text-amber-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
              <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Pendientes</p>
              <p className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 sm:text-4xl">{resumenDia.pendientes}</p>
            </div>
          </div>
        )}
      </div>

      {/* Resumen histórico - Solo para admins */}
      {isAdmin && (
        <div className="card mb-8 bg-gradient-to-r from-primary-light to-primary-medium/80 dark:from-dark-card dark:to-dark-hover">
          <div className="flex items-center mb-4">
            <TrendingUp className="w-8 h-8 text-primary dark:text-dark-accent mr-3 transition-colors duration-400" />
            <h2 className="text-xl font-bold text-primary-dark dark:text-white sm:text-2xl">Resumen histórico</h2>
          </div>
          {loadingHistorico ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[...Array(5)].map((_, i) => (
                <SkeletonLoader key={i} type="metric" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="bg-gradient-to-br from-orange-50 to-white dark:from-orange-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-orange-200/50 dark:border-orange-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
                <Package className="w-7 h-7 text-primary dark:text-dark-accent mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
                <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Pedidos Totales</p>
                <p className="text-3xl font-extrabold text-primary dark:text-dark-accent sm:text-4xl">{resumenHistorico.pedidosTotales}</p>
              </div>
              <div className="bg-gradient-to-br from-blue-50 to-white dark:from-blue-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-blue-200/50 dark:border-blue-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
                <ChefHat className="w-7 h-7 text-blue-600 dark:text-blue-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
                <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Sandwiches Totales</p>
                <p className="text-3xl font-extrabold text-blue-600 dark:text-blue-400 sm:text-4xl">{resumenHistorico.totalSandwiches}</p>
              </div>
              <div className="bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-emerald-200/50 dark:border-emerald-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
                <TrendingUp className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
                <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Cobrado total</p>
                <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 sm:text-3xl">{formatCurrency(resumenHistorico.totalIngresos)}</p>
              </div>
              <div className="bg-gradient-to-br from-green-50 to-white dark:from-green-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-green-200/50 dark:border-green-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
                <CheckCircle className="w-7 h-7 text-green-600 dark:text-green-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
                <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Entregados</p>
                <p className="text-3xl font-extrabold text-green-600 dark:text-green-400 sm:text-4xl">{resumenHistorico.entregados}</p>
              </div>
              <div className="bg-gradient-to-br from-amber-50 to-white dark:from-amber-900/10 dark:to-dark-bg rounded-xl p-4 text-center border border-amber-200/50 dark:border-amber-800/30 transition-all duration-300 hover:shadow-lg hover:scale-105 group sm:p-5">
                <Clock className="w-7 h-7 text-amber-600 dark:text-amber-400 mx-auto mb-2 opacity-60 group-hover:opacity-100 transition-opacity sm:h-8 sm:w-8" />
                <p className="text-xs uppercase tracking-wider text-primary-dark/70 dark:text-dark-text-secondary mb-2">Pendientes</p>
                <p className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 sm:text-4xl">{resumenHistorico.pendientes}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cards de navegación */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 sm:gap-6">
        <Link href="/pedidos" className="card hover:shadow-xl hover:scale-105 active:scale-100 transition-all duration-300 ease-in-out group relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex flex-col items-center text-center relative z-10">
            <div className="rounded-full bg-primary/10 dark:bg-primary/20 p-5 mb-4 transition-all duration-300 group-hover:bg-primary/20 group-hover:shadow-primary">
              <Package className="w-12 h-12 text-primary dark:text-dark-accent transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 sm:h-14 sm:w-14 lg:h-16 lg:w-16" />
            </div>
            <h2 className="text-xl font-bold text-primary-dark dark:text-white mb-2 sm:text-2xl">Pedidos</h2>
            <p className="text-sm text-primary-dark dark:text-dark-text-secondary sm:text-base">Gestiona y clasifica pedidos por estado</p>
          </div>
        </Link>

        <Link href="/nuevos-pedidos" className="card hover:shadow-xl hover:scale-105 active:scale-100 transition-all duration-300 ease-in-out group relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex flex-col items-center text-center relative z-10">
            <div className="rounded-full bg-emerald-500/10 dark:bg-emerald-500/20 p-5 mb-4 transition-all duration-300 group-hover:bg-emerald-500/20 group-hover:shadow-lg">
              <PlusCircle className="w-12 h-12 text-emerald-600 dark:text-emerald-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-90 sm:h-14 sm:w-14 lg:h-16 lg:w-16" />
            </div>
            <h2 className="text-xl font-bold text-primary-dark dark:text-white mb-2 sm:text-2xl">Nuevos Pedidos</h2>
            <p className="text-sm text-primary-dark dark:text-dark-text-secondary sm:text-base">Registra pedidos rápidos</p>
          </div>
        </Link>

        <Link href="/produccion" className="card hover:shadow-xl hover:scale-105 active:scale-100 transition-all duration-300 ease-in-out group relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex flex-col items-center text-center relative z-10">
            <div className="rounded-full bg-blue-500/10 dark:bg-blue-500/20 p-5 mb-4 transition-all duration-300 group-hover:bg-blue-500/20 group-hover:shadow-lg">
              <ChefHat className="w-12 h-12 text-blue-600 dark:text-blue-400 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 sm:h-14 sm:w-14 lg:h-16 lg:w-16" />
            </div>
            <h2 className="text-xl font-bold text-primary-dark dark:text-white mb-2 sm:text-2xl">Producción</h2>
            <p className="text-sm text-primary-dark dark:text-dark-text-secondary sm:text-base">Vista de cocina por variedad</p>
          </div>
        </Link>

        <Link href="/clientes" className="card hover:shadow-xl hover:scale-105 active:scale-100 transition-all duration-300 ease-in-out group relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          <div className="flex flex-col items-center text-center relative z-10">
            <div className="rounded-full bg-purple-500/10 dark:bg-purple-500/20 p-5 mb-4 transition-all duration-300 group-hover:bg-purple-500/20 group-hover:shadow-lg">
              <Users className="w-12 h-12 text-purple-600 dark:text-purple-400 transition-transform duration-300 group-hover:scale-110 sm:h-14 sm:w-14 lg:h-16 lg:w-16" />
            </div>
            <h2 className="text-xl font-bold text-primary-dark dark:text-white mb-2 sm:text-2xl">Clientes</h2>
            <p className="text-sm text-primary-dark dark:text-dark-text-secondary sm:text-base">Visualiza y gestiona clientes</p>
          </div>
        </Link>

        {isAdmin && (
          <Link href="/empleados" className="card hover:shadow-xl hover:scale-105 active:scale-100 transition-all duration-300 ease-in-out group relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="flex flex-col items-center text-center relative z-10">
              <div className="rounded-full bg-amber-500/10 dark:bg-amber-500/20 p-5 mb-4 transition-all duration-300 group-hover:bg-amber-500/20 group-hover:shadow-lg">
                <UserCheck className="w-12 h-12 text-amber-600 dark:text-amber-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6 sm:h-14 sm:w-14 lg:h-16 lg:w-16" />
              </div>
              <h2 className="text-xl font-bold text-primary-dark dark:text-white mb-2 sm:text-2xl">Usuarios</h2>
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary sm:text-base">Controla ventas y entregas del equipo</p>
            </div>
          </Link>
        )}
      </div>
    </div>
  );
}




