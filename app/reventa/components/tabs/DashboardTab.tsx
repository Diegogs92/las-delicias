'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDate } from '../../lib/dates';
import { formatCurrency } from '@/lib/format';
import { Calendar, Package, DollarSign, Users, CheckCircle2, AlertCircle, Clock } from 'lucide-react';

interface DashboardTabProps {
  onNavigateToTab: (tab: string) => void;
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface DashboardData {
  fecha: string;
  entregas: {
    total: number;
    completadas: number;
    pendientes: number;
    clientesPendientes: string[];
  };
  egresos: {
    total: number;
    cantidad: number;
    ultimoConcepto: string;
    ultimoMonto: number;
  };
  rendiciones: {
    totalCadetes: number;
    rendidos: number;
    pendientes: string[];
  };
  arqueo: {
    registrado: boolean;
    totalEsperado: number;
  };
}

export function DashboardTab({ onNavigateToTab, showToast }: DashboardTabProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardData>({
    fecha: formatDate(new Date()),
    entregas: {
      total: 0,
      completadas: 0,
      pendientes: 0,
      clientesPendientes: [],
    },
    egresos: {
      total: 0,
      cantidad: 0,
      ultimoConcepto: '',
      ultimoMonto: 0,
    },
    rendiciones: {
      totalCadetes: 0,
      rendidos: 0,
      pendientes: [],
    },
    arqueo: {
      registrado: false,
      totalEsperado: 0,
    },
  });

  const cargarDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const fechaHoy = formatDate(new Date());

      // Cargar pedidos del día
      const { data: pedidosData, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id, entregado, cliente_id, cadete_id, monto_pagado, cliente:reventa_clientes(nombre)')
        .eq('fecha_entrega', fechaHoy);

      if (pedidosError) throw pedidosError;

      const pedidos = pedidosData ?? [];
      const completadas = pedidos.filter((p: any) => p.entregado).length;
      const pendientes = pedidos.filter((p: any) => !p.entregado);
      const clientesPendientes = pendientes.map((p: any) => p.cliente?.nombre ?? 'Cliente').slice(0, 3);

      // Cargar egresos del día
      const { data: egresosData, error: egresosError } = await (supabase as any)
        .from('reventa_egresos')
        .select('monto_entregado, concepto, created_at')
        .eq('fecha', fechaHoy)
        .order('created_at', { ascending: false });

      if (egresosError) throw egresosError;

      const egresos = egresosData ?? [];
      const totalEgresos = egresos.reduce((sum: number, e: any) => sum + (Number(e.monto_entregado) || 0), 0);
      const ultimoEgreso = egresos[0];

      // Cargar cadetes y rendiciones
      const { data: cadetesData, error: cadetesError } = await (supabase as any)
        .from('reventa_cadetes')
        .select('id, nombre');

      if (cadetesError) throw cadetesError;

      const { data: rendicionesData, error: rendicionesError } = await (supabase as any)
        .from('reventa_rendiciones_cadetes')
        .select('cadete_id')
        .eq('fecha', fechaHoy);

      if (rendicionesError) throw rendicionesError;

      const cadetes = cadetesData ?? [];
      const rendiciones = rendicionesData ?? [];
      const cadeteRendidosIds = new Set(rendiciones.map((r: any) => r.cadete_id));
      const cadetesPendientes = cadetes
        .filter((c: any) => !cadeteRendidosIds.has(c.id))
        .map((c: any) => c.nombre)
        .slice(0, 3);

      // Cargar arqueo
      const { data: arqueoData, error: arqueoError } = await (supabase as any)
        .from('reventa_arqueos')
        .select('id')
        .eq('fecha', fechaHoy)
        .maybeSingle();

      if (arqueoError && arqueoError.code !== 'PGRST116') {
        console.error('Error cargando arqueo:', arqueoError);
      }

      // Calcular total esperado en caja (entregas completadas)
      const totalRendiciones = pedidos
        .filter((p: any) => p.entregado && p.monto_pagado !== null)
        .reduce((sum: number, p: any) => sum + Number(p.monto_pagado), 0);

      setData({
        fecha: fechaHoy,
        entregas: {
          total: pedidos.length,
          completadas,
          pendientes: pendientes.length,
          clientesPendientes,
        },
        egresos: {
          total: totalEgresos,
          cantidad: egresos.length,
          ultimoConcepto: ultimoEgreso?.concepto ?? '',
          ultimoMonto: Number(ultimoEgreso?.monto_entregado) || 0,
        },
        rendiciones: {
          totalCadetes: cadetes.length,
          rendidos: rendiciones.length,
          pendientes: cadetesPendientes,
        },
        arqueo: {
          registrado: !!arqueoData,
          totalEsperado: totalRendiciones,
        },
      });
    } catch (err) {
      console.error('Error cargando dashboard:', err);
      showToast('Error cargando el resumen del día', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void cargarDashboard();
  }, [cargarDashboard]);

  const porcentajeEntregas = data.entregas.total > 0
    ? Math.round((data.entregas.completadas / data.entregas.total) * 100)
    : 0;

  const porcentajeRendiciones = data.rendiciones.totalCadetes > 0
    ? Math.round((data.rendiciones.rendidos / data.rendiciones.totalCadetes) * 100)
    : 0;

  if (loading) {
    return (
      <div className="card">
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-primary border-t-transparent"></div>
            <p className="mt-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              Cargando resumen del día...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card">
        <div className="flex items-center gap-3 mb-2">
          <Calendar className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold text-primary-dark dark:text-white">
            Resumen del Día
          </h2>
        </div>
        <p className="text-lg text-primary-dark/70 dark:text-dark-text-secondary">
          {new Date(data.fecha + 'T00:00:00').toLocaleDateString('es-AR', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })}
        </p>
      </div>

      {/* Grid de tarjetas */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {/* Entregas */}
        <div className="card hover:shadow-lg transition-shadow cursor-pointer" onClick={() => onNavigateToTab('entregas')}>
          <div className="flex items-start justify-between mb-3">
            <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
              <Package className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="text-right">
              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">Entregas</p>
              <p className="text-2xl font-bold text-primary-dark dark:text-white">
                {data.entregas.completadas}/{data.entregas.total}
              </p>
            </div>
          </div>
          <div className="mb-2">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-primary-dark/60 dark:text-dark-text-secondary">Progreso</span>
              <span className="font-semibold text-primary-dark dark:text-white">{porcentajeEntregas}%</span>
            </div>
            <div className="h-2 bg-primary/10 rounded-full overflow-hidden dark:bg-dark-border">
              <div
                className="h-full bg-blue-600 transition-all duration-500"
                style={{ width: `${porcentajeEntregas}%` }}
              />
            </div>
          </div>
          {data.entregas.pendientes > 0 && (
            <div className="mt-3 pt-3 border-t border-primary/10 dark:border-dark-border">
              <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold mb-1">
                {data.entregas.pendientes} pendientes
              </p>
              {data.entregas.clientesPendientes.length > 0 && (
                <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary truncate">
                  {data.entregas.clientesPendientes.join(', ')}
                  {data.entregas.pendientes > 3 && ` +${data.entregas.pendientes - 3} más`}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Egresos */}
        <div className="card hover:shadow-lg transition-shadow cursor-pointer" onClick={() => onNavigateToTab('egresos')}>
          <div className="flex items-start justify-between mb-3">
            <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30">
              <DollarSign className="h-6 w-6 text-red-600 dark:text-red-400" />
            </div>
            <div className="text-right">
              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">Egresos</p>
              <p className="text-2xl font-bold text-primary-dark dark:text-white">
                {formatCurrency(data.egresos.total)}
              </p>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
              {data.egresos.cantidad} registros
            </p>
            {data.egresos.ultimoConcepto && (
              <div className="mt-3 pt-3 border-t border-primary/10 dark:border-dark-border">
                <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary mb-1">Último:</p>
                <p className="text-xs font-semibold text-primary-dark dark:text-white truncate">
                  {data.egresos.ultimoConcepto}
                </p>
                <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                  {formatCurrency(data.egresos.ultimoMonto)}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Rendiciones */}
        <div className="card hover:shadow-lg transition-shadow cursor-pointer" onClick={() => onNavigateToTab('rendiciones')}>
          <div className="flex items-start justify-between mb-3">
            <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
              <Users className="h-6 w-6 text-green-600 dark:text-green-400" />
            </div>
            <div className="text-right">
              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">Rendiciones</p>
              <p className="text-2xl font-bold text-primary-dark dark:text-white">
                {data.rendiciones.rendidos}/{data.rendiciones.totalCadetes}
              </p>
            </div>
          </div>
          <div className="mb-2">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-primary-dark/60 dark:text-dark-text-secondary">Cadetes</span>
              <span className="font-semibold text-primary-dark dark:text-white">{porcentajeRendiciones}%</span>
            </div>
            <div className="h-2 bg-primary/10 rounded-full overflow-hidden dark:bg-dark-border">
              <div
                className="h-full bg-green-600 transition-all duration-500"
                style={{ width: `${porcentajeRendiciones}%` }}
              />
            </div>
          </div>
          {data.rendiciones.pendientes.length > 0 && (
            <div className="mt-3 pt-3 border-t border-primary/10 dark:border-dark-border">
              <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold mb-1">
                Pendientes:
              </p>
              <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary truncate">
                {data.rendiciones.pendientes.join(', ')}
              </p>
            </div>
          )}
        </div>

        {/* Arqueo */}
        <div className="card hover:shadow-lg transition-shadow cursor-pointer" onClick={() => onNavigateToTab('arqueos')}>
          <div className="flex items-start justify-between mb-3">
            <div className={`p-2 rounded-lg ${data.arqueo.registrado ? 'bg-green-100 dark:bg-green-900/30' : 'bg-amber-100 dark:bg-amber-900/30'}`}>
              {data.arqueo.registrado ? (
                <CheckCircle2 className="h-6 w-6 text-green-600 dark:text-green-400" />
              ) : (
                <AlertCircle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
              )}
            </div>
            <div className="text-right">
              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">Arqueo</p>
              <p className={`text-2xl font-bold ${data.arqueo.registrado ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {data.arqueo.registrado ? 'OK' : 'Pendiente'}
              </p>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">Esperado:</p>
            <p className="text-sm font-semibold text-primary-dark dark:text-white">
              {formatCurrency(data.arqueo.totalEsperado)}
            </p>
          </div>
        </div>
      </div>

      {/* Acciones rápidas */}
      <div className="card">
        <h3 className="text-lg font-semibold text-primary-dark dark:text-white mb-4">
          Acciones rápidas
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            className="btn-primary text-sm py-3"
            onClick={() => onNavigateToTab('entregas')}
          >
            <Package className="h-4 w-4 mr-2" />
            Ver Entregas
          </button>
          <button
            type="button"
            className="btn-secondary text-sm py-3 border-primary/30 hover:border-primary/60 hover:bg-primary/10 dark:hover:bg-dark-hover"
            onClick={() => onNavigateToTab('egresos')}
          >
            <DollarSign className="h-4 w-4 mr-2" />
            Registrar Egreso
          </button>
          <button
            type="button"
            className="btn-secondary text-sm py-3 border-primary/30 hover:border-primary/60 hover:bg-primary/10 dark:hover:bg-dark-hover"
            onClick={() => onNavigateToTab('rendiciones')}
          >
            <Users className="h-4 w-4 mr-2" />
            Rendiciones
          </button>
          <button
            type="button"
            className="btn-secondary text-sm py-3 border-primary/30 hover:border-primary/60 hover:bg-primary/10 dark:hover:bg-dark-hover"
            onClick={() => onNavigateToTab('arqueos')}
          >
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Arqueo de Caja
          </button>
        </div>
      </div>
    </div>
  );
}
