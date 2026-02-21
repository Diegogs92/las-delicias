'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { ChefHat, RefreshCw, Calendar } from 'lucide-react';
import type { Pedido, Sandwich } from '@/types/database';
import { formatNumber } from '@/lib/format';
import PedidosSubnav from '@/app/pedidos/components/PedidosSubnav';

interface VariedadResumen {
  variedad: string;
  cantidad: number;
  pedidos: number;
}

export default function ProduccionPage() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [fechaSeleccionada, setFechaSeleccionada] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });

  const fetchPedidos = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, sandwiches(*)')
        .eq('fecha_retiro', fechaSeleccionada)
        .neq('estado_pedido', 'Cancelado');

      if (error) {
        console.error('Error fetching pedidos:', error);
        return;
      }

      setPedidos((data as Pedido[]) || []);
    } finally {
      setLoading(false);
    }
  }, [fechaSeleccionada]);

  useEffect(() => {
    void fetchPedidos();
  }, [fetchPedidos]);

  const resumenPorVariedad = useMemo(() => {
    const mapa = new Map<string, VariedadResumen>();

    pedidos.forEach((pedido) => {
      const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
      sandwiches.forEach((sandwich: Sandwich) => {
        const variedad = sandwich.variedad || 'Sin especificar';
        const cantidad = Number(sandwich.cantidad ?? 0);

        if (!mapa.has(variedad)) {
          mapa.set(variedad, {
            variedad,
            cantidad: 0,
            pedidos: 0,
          });
        }

        const item = mapa.get(variedad)!;
        item.cantidad += cantidad;
        item.pedidos += 1;
      });
    });

    return Array.from(mapa.values()).sort((a, b) => b.cantidad - a.cantidad);
  }, [pedidos]);

  const totalSandwiches = resumenPorVariedad.reduce((sum, item) => sum + item.cantidad, 0);

  return (
    <div className="max-w-screen-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <ChefHat className="w-8 h-8 text-primary dark:text-dark-accent" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Producción</h1>
        </div>
        <button
          onClick={() => void fetchPedidos()}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      <PedidosSubnav className="mb-2" />

      {/* Selector de fecha */}
      <div className="card mb-6">
        <div className="flex items-center gap-3">
          <Calendar className="w-5 h-5 text-primary-dark dark:text-dark-text" />
          <label className="font-semibold text-primary-dark dark:text-white">Fecha:</label>
          <input
            type="date"
            value={fechaSeleccionada}
            onChange={(e) => setFechaSeleccionada(e.target.value)}
            className="px-3 py-2 border rounded-lg dark:bg-dark-card dark:border-dark-border dark:text-white"
          />
        </div>
      </div>

      {/* Resumen total */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="card bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20">
          <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Total Sandwiches</p>
          <p className="text-4xl font-bold text-blue-600 dark:text-blue-400">{formatNumber(totalSandwiches)}</p>
        </div>
        <div className="card bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20">
          <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Variedades Distintas</p>
          <p className="text-4xl font-bold text-green-600 dark:text-green-400">{formatNumber(resumenPorVariedad.length)}</p>
        </div>
        <div className="card bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-800/20">
          <p className="text-sm text-primary-dark dark:text-dark-text-secondary mb-1">Pedidos Totales</p>
          <p className="text-4xl font-bold text-purple-600 dark:text-purple-400">{formatNumber(pedidos.length)}</p>
        </div>
      </div>

      {/* Tabla de variedades */}
      {loading ? (
        <div className="card">
          <div className="mb-4 h-7 w-56 rounded bg-gray-200 dark:bg-gray-700 animate-pulse" />
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, index) => (
              <div
                key={`skeleton-row-${index}`}
                className="grid grid-cols-5 gap-4 rounded border border-primary/10 bg-white/60 p-3 animate-pulse dark:border-dark-border dark:bg-dark-card/60"
              >
                <div className="h-3 rounded bg-gray-200 dark:bg-gray-700" />
                <div className="h-3 rounded bg-gray-200 dark:bg-gray-700" />
                <div className="h-3 rounded bg-gray-200 dark:bg-gray-700" />
                <div className="h-3 rounded bg-gray-200 dark:bg-gray-700" />
                <div className="h-3 rounded bg-gray-200 dark:bg-gray-700" />
              </div>
            ))}
          </div>
        </div>
      ) : resumenPorVariedad.length === 0 ? (
        <div className="card text-center py-12">
          <ChefHat className="w-16 h-16 mx-auto mb-4 text-primary-dark/30 dark:text-dark-text-secondary" />
          <p className="text-xl text-primary-dark dark:text-dark-text-secondary">
            No hay pedidos para esta fecha
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <h2 className="text-2xl font-bold text-primary-dark dark:text-white mb-4">
            Resumen por Variedad
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-primary-light dark:bg-dark-hover">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-primary-dark dark:text-white">
                    #
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-primary-dark dark:text-white">
                    Variedad
                  </th>
                  <th className="px-6 py-3 text-center text-sm font-semibold text-primary-dark dark:text-white">
                    Cantidad Total
                  </th>
                  <th className="px-6 py-3 text-center text-sm font-semibold text-primary-dark dark:text-white">
                    Pedidos
                  </th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-primary-dark dark:text-white">
                    % del Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-primary-light/50 dark:divide-dark-border">
                {resumenPorVariedad.map((item, index) => {
                  const porcentaje = ((item.cantidad / totalSandwiches) * 100).toFixed(1);
                  return (
                    <tr 
                      key={item.variedad}
                      className="hover:bg-primary-light/30 dark:hover:bg-dark-hover transition-colors"
                    >
                      <td className="px-6 py-4 text-sm text-primary-dark dark:text-dark-text">
                        {index + 1}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-semibold text-primary-dark dark:text-white">
                          {item.variedad}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 font-bold text-lg">
                          {formatNumber(item.cantidad)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center text-sm text-primary-dark dark:text-dark-text-secondary">
                        {formatNumber(item.pedidos)}
                      </td>
                      <td className="px-6 py-4 text-right text-sm font-medium text-primary-dark dark:text-white">
                        {porcentaje}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-primary-light dark:bg-dark-hover border-t-2 border-primary dark:border-dark-accent">
                <tr>
                  <td className="px-6 py-4 font-bold text-primary-dark dark:text-white" colSpan={2}>
                    TOTAL
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-primary text-white font-bold text-xl">
                      {formatNumber(totalSandwiches)}
                    </span>
                  </td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
