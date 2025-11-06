'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Package, Users, TrendingUp, PlusCircle, UserCheck, ChefHat } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import ContadorSandwiches from '@/components/ContadorSandwiches';
import ResumenCaja from '@/components/ResumenCaja';
import SkeletonLoader from '@/components/SkeletonLoader';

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

  useEffect(() => {
    void fetchResumenes();
  }, []);

  const fetchResumenes = async () => {
    const hoy = new Date().toISOString().split('T')[0];

    setLoadingDia(true);
    setLoadingHistorico(true);

    try {
      const [pedidosDiaResponse, pedidosHistoricosResponse] = await Promise.all([
        supabase.from('pedidos').select('*, sandwiches(*)').eq('fecha_retiro', hoy),
        supabase.from('pedidos').select('*, sandwiches(*)'),
      ]);

      if (!pedidosDiaResponse.error && pedidosDiaResponse.data) {
        setResumenDia(calcularResumen(pedidosDiaResponse.data));
      } else {
        console.error('Error al obtener resumen del día:', pedidosDiaResponse.error);
        setResumenDia({ ...resumenInicial });
      }

      if (!pedidosHistoricosResponse.error && pedidosHistoricosResponse.data) {
        setResumenHistorico(calcularResumen(pedidosHistoricosResponse.data));
      } else {
        console.error('Error al obtener resumen histórico:', pedidosHistoricosResponse.error);
        setResumenHistorico({ ...resumenInicial });
      }
    } finally {
      setLoadingDia(false);
      setLoadingHistorico(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="text-center mb-8">
        <h1 className="text-5xl font-bold text-primary dark:text-dark-accent mb-4 transition-colors duration-400">
          Las Delicias
        </h1>
        <p className="text-xl text-primary-dark dark:text-dark-text-secondary transition-colors duration-400">
          Sistema de Gestión de Pedidos
        </p>
      </div>

      {/* Contador de sandwiches */}
      <ContadorSandwiches />

      {/* Resumen de caja */}
      <ResumenCaja />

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
              <h2 className="text-2xl font-bold text-primary-dark dark:text-white mb-2">Empleados</h2>
              <p className="text-primary-dark dark:text-dark-text-secondary">Controla ventas y entregas del equipo</p>
            </div>
          </Link>
        )}
      </div>
    </div>
  );
}



