'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Empleado, Pedido } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { Users, TrendingUp, CheckCircle, Clock, DollarSign, Activity } from 'lucide-react';

interface EmpleadoStats {
  id: string;
  nombre: string;
  pedidosAsignados: number;
  pedidosEntregados: number;
  pedidosPendientes: number;
  ventasTotales: number;
}

export default function EmpleadosPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();

  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(true);
  const [loadingEmpleados, setLoadingEmpleados] = useState(true);

  const fetchPedidos = useCallback(async () => {
    try {
      setLoadingPedidos(true);
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, empleado_toma_pedido:empleados!empleado_toma_pedido_id(id, nombre, usuario), empleado_entrega_pedido:empleados!empleado_entrega_pedido_id(id, nombre, usuario)')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching pedidos por empleado:', error);
        showToast('No se pudieron cargar los pedidos', 'error');
        return;
      }

      setPedidos((data as Pedido[]) || []);
    } finally {
      setLoadingPedidos(false);
    }
  }, [showToast]);

  const fetchEmpleados = useCallback(async () => {
    try {
      setLoadingEmpleados(true);
      const { data, error } = await supabase
        .from('empleados')
        .select('*')
        .order('nombre', { ascending: true });

      if (error) {
        console.error('Error fetching empleados:', error);
        showToast('No se pudieron cargar los empleados', 'error');
        return;
      }

      setEmpleados((data as Empleado[]) || []);
    } finally {
      setLoadingEmpleados(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isAdmin) {
      setLoadingPedidos(false);
      setLoadingEmpleados(false);
      return;
    }

    void Promise.all([fetchPedidos(), fetchEmpleados()]);
  }, [isAdmin, fetchEmpleados, fetchPedidos]);

  const stats = useMemo<EmpleadoStats[]>(() => {
    const statsMap = new Map<string, EmpleadoStats>();

    empleados.forEach((empleado) => {
      statsMap.set(empleado.id, {
        id: empleado.id,
        nombre: empleado.nombre,
        pedidosAsignados: 0,
        pedidosEntregados: 0,
        pedidosPendientes: 0,
        ventasTotales: 0,
      });
    });

    const unassignedKey = 'sin-asignar';

    pedidos.forEach((pedido) => {
      const empleadoId = pedido.empleado_toma_pedido_id ?? pedido.empleado_toma_pedido?.id ?? null;
      const key = empleadoId ?? unassignedKey;

      if (!statsMap.has(key)) {
        statsMap.set(key, {
          id: key,
          nombre:
            key === unassignedKey
              ? 'Sin asignar'
              : pedido.empleado_toma_pedido?.nombre ?? 'Empleado desconocido',
          pedidosAsignados: 0,
          pedidosEntregados: 0,
          pedidosPendientes: 0,
          ventasTotales: 0,
        });
      }

      const registro = statsMap.get(key)!;
      registro.pedidosAsignados += 1;
      registro.ventasTotales += Math.round(Number(pedido.precio_total ?? 0));

      if (pedido.estado_pedido === 'Entregado') {
        registro.pedidosEntregados += 1;
      } else {
        registro.pedidosPendientes += 1;
      }
    });

    return Array.from(statsMap.entries())
      .filter(([key, value]) => key !== unassignedKey || value.pedidosAsignados > 0)
      .map(([, value]) => value)
      .sort((a, b) => b.ventasTotales - a.ventasTotales);
  }, [empleados, pedidos]);

  const totalEmpleadosActivos = stats.filter((item) => item.id !== 'sin-asignar').length;
  const totalPedidosEntregados = stats.reduce((sum, item) => sum + item.pedidosEntregados, 0);
  const totalPedidosPendientes = stats.reduce((sum, item) => sum + item.pedidosPendientes, 0);
  const totalVentas = stats.reduce((sum, item) => sum + item.ventasTotales, 0);

  const actividadReciente = useMemo(() => {
    return pedidos.slice(0, 8).map((pedido) => {
      const fechaEntrega = pedido.fecha_retiro
        ? pedido.hora_retiro
          ? new Date(`${pedido.fecha_retiro}T${pedido.hora_retiro}`).toLocaleString('es-AR')
          : new Date(pedido.fecha_retiro).toLocaleDateString('es-AR')
        : 'Sin fecha';

      return {
        id: pedido.id,
        cliente: pedido.cliente?.apellido_nombre ?? 'Cliente',
        codigo: pedido.codigo ?? 'Sin código',
        fechaEntrega,
        tipoEntrega: pedido.en_salon ? 'Local' : 'Cadete',
        total: Number(pedido.precio_total ?? 0),
      };
    });
  }, [pedidos]);

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <Users className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
            Sección exclusiva para administradores
          </h1>
          <p className="text-slate-900 dark:text-slate-300">
            No tenés permisos para acceder al análisis de empleados.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-screen-2xl mx-auto space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Users className="w-10 h-10 text-primary dark:text-dark-accent" />
          <div>
            <h1 className="text-4xl font-bold text-slate-900 dark:text-white">Empleados</h1>
            <p className="text-slate-900 dark:text-slate-300">
              Análisis de la actividad y desempeño del equipo.
            </p>
          </div>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-primary/10 p-3 text-primary dark:bg-primary/20 dark:text-primary/90">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Activos
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatNumber(totalEmpleadosActivos)}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-emerald-100 p-3 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
            <CheckCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Entregados
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatNumber(totalPedidosEntregados)}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-amber-100 p-3 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Pendientes
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatNumber(totalPedidosPendientes)}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-primary/10 p-3 text-primary dark:bg-primary/20 dark:text-primary/90">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Ventas
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatCurrency(totalVentas)}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <div className="card dark:border-dark-border dark:bg-dark-card">
          <div className="mb-4 flex items-center gap-3">
            <TrendingUp className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                Ranking por ventas
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-300">
                Total asignado por empleado.
              </p>
            </div>
          </div>
          {loadingEmpleados || loadingPedidos ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">Cargando métricas...</p>
          ) : stats.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">
              Todavía no hay pedidos asociados a empleados.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-dark-border">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-[0.2em] text-slate-500 dark:bg-dark-hover dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Empleado</th>
                    <th className="px-4 py-3">Pedidos</th>
                    <th className="px-4 py-3">Entregados</th>
                    <th className="px-4 py-3">Pendientes</th>
                    <th className="px-4 py-3 text-right">Ventas</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((empleado) => (
                    <tr key={empleado.id} className="border-t border-slate-100 dark:border-dark-border">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {empleado.nombre}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {empleado.pedidosAsignados}
                      </td>
                      <td className="px-4 py-3 text-emerald-600 dark:text-emerald-300">
                        {empleado.pedidosEntregados}
                      </td>
                      <td className="px-4 py-3 text-amber-600 dark:text-amber-300">
                        {empleado.pedidosPendientes}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(empleado.ventasTotales)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="card dark:border-dark-border dark:bg-dark-card">
          <div className="mb-4 flex items-center gap-3">
            <Activity className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                Actividad reciente
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-300">
                Últimos pedidos registrados.
              </p>
            </div>
          </div>
          {loadingPedidos ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">Cargando actividad...</p>
          ) : actividadReciente.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">Sin actividad reciente.</p>
          ) : (
            <div className="space-y-3">
              {actividadReciente.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-3 dark:border-dark-border dark:bg-dark-hover/40"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.cliente}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pedido {item.codigo}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(item.total)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Entrega: {item.fechaEntrega}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                      {item.tipoEntrega}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </section>

      <ToastContainer />
    </div>
  );
}
