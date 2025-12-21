'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Package, Users, TrendingUp, PlusCircle, UserCheck, ChefHat } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ResumenCaja from '@/components/ResumenCaja';
import SkeletonLoader from '@/components/SkeletonLoader';
import { FECHAS_CAPACIDAD_DESTACADAS } from '@/lib/capacidad';

interface ResumenPedidos {
  pedidosTotales: number;
  entregados: number;
  pendientes: number;
  enEspera: number;
  totalSandwiches: number;
  saldosPagados: number;
  saldosPendientes: number;
}

const resumenInicial: ResumenPedidos = {
  pedidosTotales: 0,
  entregados: 0,
  pendientes: 0,
  enEspera: 0,
  totalSandwiches: 0,
  saldosPagados: 0,
  saldosPendientes: 0,
};

const CAPACIDAD_BASE = FECHAS_CAPACIDAD_DESTACADAS.reduce(
  (acc, item) => {
    acc[item.date] = 0;
    return acc;
  },
  {} as Record<string, number>
);

function calcularResumen(pedidos: any[]): ResumenPedidos {
  if (!pedidos.length) {
    return { ...resumenInicial };
  }

  const pedidosTotales = pedidos.length;
  const entregados = pedidos.filter((p: any) => p.estado_pedido === 'Entregado').length;
  const pendientes = pedidosTotales - entregados;
  const enEspera = pedidos.filter((p: any) => p.en_espera === true && p.estado_pedido !== 'Entregado').length;
  const totalSandwiches = pedidos.reduce((sum: number, p: any) => {
    const sandwiches = Array.isArray(p.sandwiches) ? p.sandwiches : [];
    return sum + sandwiches.reduce((s: number, sandwich: any) => s + Number(sandwich.cantidad ?? 0), 0);
  }, 0);
  const saldosPagados = pedidos.reduce(
    (sum: number, p: any) => sum + (p.saldo_restante_pagado ? p.precio_total - p.sena : 0),
    0
  );
  const saldosPendientes = pedidos.reduce(
    (sum: number, p: any) => sum + (!p.saldo_restante_pagado ? p.precio_total - p.sena : 0),
    0
  );

  return {
    pedidosTotales,
    entregados,
    pendientes,
    enEspera,
    totalSandwiches,
    saldosPagados,
    saldosPendientes,
  };
}

export default function Home() {
  const { isAdmin } = useAuth();
  const [resumenDia, setResumenDia] = useState<ResumenPedidos>(resumenInicial);
  const [resumenHistorico, setResumenHistorico] = useState<ResumenPedidos>(resumenInicial);
  const [loadingDia, setLoadingDia] = useState(true);
  const [loadingHistorico, setLoadingHistorico] = useState(true);
  const [capacidadEspecial, setCapacidadEspecial] = useState<Record<string, number>>(() => ({
    ...CAPACIDAD_BASE,
  }));

  useEffect(() => {
    void fetchResumenes();
  }, []);

  const fetchResumenes = async () => {
    const hoy = new Date().toISOString().split('T')[0];

    setLoadingDia(true);
    setLoadingHistorico(true);

    try {
      const [pedidosDiaResponse, pedidosHistoricosResponse] = await Promise.all([
        supabase
          .from('pedidos')
          .select('id, estado_pedido, en_espera, saldo_restante_pagado, precio_total, sena, fecha_retiro, sandwiches(cantidad)')
          .eq('fecha_retiro', hoy),
        supabase
          .from('pedidos')
          .select('id, estado_pedido, en_espera, saldo_restante_pagado, precio_total, sena, fecha_retiro, sandwiches(cantidad)'),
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
          const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
          const totalSandwichesPedido = sandwiches.reduce(
            (sum: number, sandwich: any) => sum + Number(sandwich.cantidad ?? 0),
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
      <div className="text-center mb-8">
        <h1 className="text-5xl font-bold text-primary dark:text-dark-accent mb-4 transition-colors duration-400">
          Las Delicias
        </h1>
        <p className="text-xl text-primary-dark dark:text-dark-text-secondary transition-colors duration-400">
          Sistema de Gestión de Pedidos
        </p>
      </div>

      {/* Resumen de caja */}
      <ResumenCaja />

      {/* Capacidad especial */}
      <section className="card mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm uppercase tracking-[0.4em] text-primary-dark/70 dark:text-dark-text-secondary">
              Capacidad especial
            </p>
            <h2 className="text-2xl font-bold text-primary-dark dark:text-white">
              Capacidad Fiestas 2025
            </h2>
            <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
              Seguimiento en tiempo real de los sandwiches de 12.000 sándwiches por día.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FECHAS_CAPACIDAD_DESTACADAS.map(({ date, label, capacidad }) => {
            const ocupado = capacidadEspecial[date] ?? 0;
            const restante = Math.max(capacidad - ocupado, 0);
            const porcentaje = Math.min(100, Math.round((ocupado / capacidad) * 100));
            return (
              <div
                key={date}
                className="rounded-2xl border border-primary/15 bg-white/95 p-4 shadow-sm dark:border-dark-border dark:bg-dark-card"
              >
                <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  {label}
                </p>
                <div className="mt-1 flex flex-col gap-1">
                  <div className="flex items-baseline gap-2">
                    <p className="text-4xl font-extrabold text-emerald-700 dark:text-emerald-300">
                      {restante.toLocaleString('es-AR')}
                    </p>
                    <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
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
                <div className="mt-3 h-2 rounded-full bg-primary/10 dark:bg-dark-hover">
                  <div
                    className="h-2 rounded-full bg-primary dark:bg-dark-accent transition-all duration-500"
                    style={{ width: `${porcentaje}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Resumen del día */}
      <div className="card mb-8 bg-gradient-to-r from-primary-light to-primary-medium dark:from-dark-card dark:to-dark-hover">
        <div className="flex items-center mb-4">
          <TrendingUp className="w-8 h-8 text-primary dark:text-dark-accent mr-3 transition-colors duration-400" />
          <h2 className="text-2xl font-bold text-primary-dark dark:text-white">Resumen del día</h2>
        </div>
        {loadingDia ? (
          <div className="grid grid-cols-2 md:grid-cols-7 gap-4">
            {[...Array(7)].map((_, i) => (
              <SkeletonLoader key={i} type="metric" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-7 gap-4">
            <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Pedidos Totales</p>
              <p className="text-3xl font-bold text-primary dark:text-dark-accent">{resumenDia.pedidosTotales}</p>
            </div>
            <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Entregados</p>
              <p className="text-3xl font-bold text-green-600 dark:text-green-400">{resumenDia.entregados}</p>
            </div>
            <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Pendientes</p>
              <p className="text-3xl font-bold text-yellow-600 dark:text-yellow-400">{resumenDia.pendientes}</p>
            </div>
            <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">En Espera</p>
              <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">{resumenDia.enEspera}</p>
            </div>
            <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Total Sandwiches</p>
              <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">{resumenDia.totalSandwiches}</p>
            </div>
            <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Saldos Pagados</p>
              <p className="text-2xl font-bold text-green-600 dark:text-green-400">{formatCurrency(resumenDia.saldosPagados)}</p>
            </div>
            <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
              <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Saldos Pendientes</p>
              <p className="text-2xl font-bold text-red-600 dark:text-red-400">{formatCurrency(resumenDia.saldosPendientes)}</p>
            </div>
          </div>
        )}
      </div>

      {/* Resumen histórico - Solo para admins */}
      {isAdmin && (
        <div className="card mb-8 bg-gradient-to-r from-primary-light to-primary-medium/80 dark:from-dark-card dark:to-dark-hover">
          <div className="flex items-center mb-4">
            <TrendingUp className="w-8 h-8 text-primary dark:text-dark-accent mr-3 transition-colors duration-400" />
            <h2 className="text-2xl font-bold text-primary-dark dark:text-white">Resumen histórico</h2>
          </div>
          {loadingHistorico ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[...Array(5)].map((_, i) => (
                <SkeletonLoader key={i} type="metric" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Pedidos Totales</p>
                <p className="text-3xl font-bold text-primary dark:text-dark-accent">{resumenHistorico.pedidosTotales}</p>
              </div>
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Entregados</p>
                <p className="text-3xl font-bold text-green-600 dark:text-green-400">{resumenHistorico.entregados}</p>
              </div>
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Pendientes</p>
                <p className="text-3xl font-bold text-yellow-600 dark:text-yellow-400">{resumenHistorico.pendientes}</p>
              </div>
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Saldos Pagados</p>
                <p className="text-2xl font-bold text-green-600 dark:text-green-400">{formatCurrency(resumenHistorico.saldosPagados)}</p>
              </div>
              <div className="bg-white dark:bg-dark-bg rounded-lg p-4 text-center border dark:border-dark-border transition-all duration-300 hover:shadow-lg hover:scale-105">
                <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Saldos Pendientes</p>
                <p className="text-2xl font-bold text-red-600 dark:text-red-400">{formatCurrency(resumenHistorico.saldosPendientes)}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cards de navegación */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Link href="/pedidos" className="card hover:shadow-xl hover:scale-105 transition-all duration-300 ease-in-out">
          <div className="flex flex-col items-center text-center">
            <Package className="w-16 h-16 text-primary dark:text-dark-accent mb-4 transition-colors duration-300" />
            <h2 className="text-2xl font-bold text-primary-dark dark:text-white mb-2">Pedidos</h2>
            <p className="text-primary-dark dark:text-dark-text-secondary">Gestiona y clasifica pedidos por estado</p>
          </div>
        </Link>

        <Link href="/nuevos-pedidos" className="card hover:shadow-xl hover:scale-105 transition-all duration-300 ease-in-out">
          <div className="flex flex-col items-center text-center">
            <PlusCircle className="w-16 h-16 text-primary dark:text-dark-accent mb-4 transition-colors duration-300" />
            <h2 className="text-2xl font-bold text-primary-dark dark:text-white mb-2">Nuevos Pedidos</h2>
            <p className="text-primary-dark dark:text-dark-text-secondary">Registra pedidos rápidos</p>
          </div>
        </Link>

        <Link href="/produccion" className="card hover:shadow-xl hover:scale-105 transition-all duration-300 ease-in-out">
          <div className="flex flex-col items-center text-center">
            <ChefHat className="w-16 h-16 text-primary dark:text-dark-accent mb-4 transition-colors duration-300" />
            <h2 className="text-2xl font-bold text-primary-dark dark:text-white mb-2">Producción</h2>
            <p className="text-primary-dark dark:text-dark-text-secondary">Vista de cocina por variedad</p>
          </div>
        </Link>

        <Link href="/clientes" className="card hover:shadow-xl hover:scale-105 transition-all duration-300 ease-in-out">
          <div className="flex flex-col items-center text-center">
            <Users className="w-16 h-16 text-primary dark:text-dark-accent mb-4 transition-colors duration-300" />
            <h2 className="text-2xl font-bold text-primary-dark dark:text-white mb-2">Clientes</h2>
            <p className="text-primary-dark dark:text-dark-text-secondary">Visualiza y gestiona clientes</p>
          </div>
        </Link>

        {isAdmin && (
          <Link href="/empleados" className="card hover:shadow-xl hover:scale-105 transition-all duration-300 ease-in-out">
            <div className="flex flex-col items-center text-center">
              <UserCheck className="w-16 h-16 text-primary dark:text-dark-accent mb-4 transition-colors duration-300" />
              <h2 className="text-2xl font-bold text-primary-dark dark:text-white mb-2">Usuarios</h2>
              <p className="text-primary-dark dark:text-dark-text-secondary">Controla ventas y entregas del equipo</p>
            </div>
          </Link>
        )}
      </div>
    </div>
  );
}



