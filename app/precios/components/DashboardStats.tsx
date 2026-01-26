'use client';

import { useState } from 'react';
import { PartyPopper, Store, Coffee, TrendingUp, Clock, AlertTriangle, X } from 'lucide-react';
import { StatCard } from './StatCard';
import { Modal } from './Modal';
import type { PreciosStats } from '../hooks/usePreciosStats';
import { formatCurrency } from '@/lib/format';

interface DashboardStatsProps {
  stats: PreciosStats;
}

export function DashboardStats({ stats }: DashboardStatsProps) {
  const [showAlertasModal, setShowAlertasModal] = useState(false);
  const [alertaTab, setAlertaTab] = useState<'sinActualizar' | 'desincronizados' | 'atipicos'>('sinActualizar');

  const totalAlertas =
    stats.sinActualizar30Dias.length + stats.productosDesincronizados.length + stats.preciosAtipicos.length;

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          label="Fiestas"
          value={stats.totalFiestas}
          icon={<PartyPopper className="h-5 w-5" />}
          subtitle="productos"
        />
        <StatCard
          label="Reventa"
          value={stats.totalReventa}
          icon={<Store className="h-5 w-5" />}
          subtitle="productos"
        />
        <StatCard
          label="Salón"
          value={stats.totalSalon}
          icon={<Coffee className="h-5 w-5" />}
          subtitle="productos"
        />
        <StatCard
          label="Margen"
          value={`${stats.promedioMargenSalon}%`}
          icon={<TrendingUp className="h-5 w-5" />}
          subtitle="promedio Salón"
          trend={
            stats.promedioMargenSalon > 0
              ? { value: 'Salón vs Reventa', direction: 'up' }
              : stats.promedioMargenSalon < 0
                ? { value: 'Salón vs Reventa', direction: 'down' }
                : undefined
          }
        />
        <StatCard
          label="Actualizados"
          value={stats.actualizadosHoy}
          icon={<Clock className="h-5 w-5" />}
          subtitle="hoy"
          trend={
            stats.actualizadosSemana > 0
              ? { value: `${stats.actualizadosSemana} esta semana`, direction: 'flat' }
              : undefined
          }
        />
        <StatCard
          label="Alertas"
          value={totalAlertas}
          icon={<AlertTriangle className="h-5 w-5" />}
          variant={totalAlertas > 0 ? 'warning' : 'default'}
          subtitle="revisar"
          onClick={totalAlertas > 0 ? () => setShowAlertasModal(true) : undefined}
        />
      </div>

      <Modal
        isOpen={showAlertasModal}
        onClose={() => setShowAlertasModal(false)}
        title="Alertas de Precios"
        size="xl"
      >
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setAlertaTab('sinActualizar')}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              alertaTab === 'sinActualizar'
                ? 'bg-primary text-white'
                : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
            }`}
          >
            Sin actualizar ({stats.sinActualizar30Dias.length})
          </button>
          <button
            type="button"
            onClick={() => setAlertaTab('desincronizados')}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              alertaTab === 'desincronizados'
                ? 'bg-primary text-white'
                : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
            }`}
          >
            Desincronizados ({stats.productosDesincronizados.length})
          </button>
          <button
            type="button"
            onClick={() => setAlertaTab('atipicos')}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              alertaTab === 'atipicos'
                ? 'bg-primary text-white'
                : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'
            }`}
          >
            Precios atípicos ({stats.preciosAtipicos.length})
          </button>
        </div>

        {alertaTab === 'sinActualizar' && (
          <div className="max-h-80 overflow-y-auto">
            {stats.sinActualizar30Dias.length === 0 ? (
              <p className="py-4 text-center text-primary-dark/60 dark:text-dark-text-secondary">
                Todos los productos fueron actualizados en los últimos 30 días
              </p>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-primary/5 dark:bg-dark-hover">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-primary-dark dark:text-white">
                      Producto
                    </th>
                    <th className="px-3 py-2 text-left font-semibold text-primary-dark dark:text-white">
                      Categoría
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.sinActualizar30Dias.map((p) => (
                    <tr key={p.nombre} className="border-t border-primary/10 dark:border-dark-border">
                      <td className="px-3 py-2 text-primary-dark dark:text-white">{p.nombre}</td>
                      <td className="px-3 py-2 text-primary-dark/70 dark:text-dark-text-secondary">
                        {p.categoria}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {alertaTab === 'desincronizados' && (
          <div className="max-h-80 overflow-y-auto">
            {stats.productosDesincronizados.length === 0 ? (
              <p className="py-4 text-center text-primary-dark/60 dark:text-dark-text-secondary">
                Todos los productos están sincronizados entre Reventa y Salón
              </p>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-primary/5 dark:bg-dark-hover">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-primary-dark dark:text-white">
                      Producto
                    </th>
                    <th className="px-3 py-2 text-left font-semibold text-primary-dark dark:text-white">
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.productosDesincronizados.map((p) => (
                    <tr key={p.nombre} className="border-t border-primary/10 dark:border-dark-border">
                      <td className="px-3 py-2 text-primary-dark dark:text-white">{p.nombre}</td>
                      <td className="px-3 py-2">
                        {p.reventa && !p.salon && (
                          <span className="inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400">
                            Solo Reventa
                          </span>
                        )}
                        {!p.reventa && p.salon && (
                          <span className="inline-block rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                            Solo Salón
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {alertaTab === 'atipicos' && (
          <div className="max-h-80 overflow-y-auto">
            {stats.preciosAtipicos.length === 0 ? (
              <p className="py-4 text-center text-primary-dark/60 dark:text-dark-text-secondary">
                No hay precios atípicos detectados
              </p>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-primary/5 dark:bg-dark-hover">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-primary-dark dark:text-white">
                      Producto
                    </th>
                    <th className="px-3 py-2 text-left font-semibold text-primary-dark dark:text-white">
                      Tipo
                    </th>
                    <th className="px-3 py-2 text-right font-semibold text-primary-dark dark:text-white">
                      Precio
                    </th>
                    <th className="px-3 py-2 text-right font-semibold text-primary-dark dark:text-white">
                      Promedio
                    </th>
                    <th className="px-3 py-2 text-right font-semibold text-primary-dark dark:text-white">
                      Diferencia
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.preciosAtipicos.map((p, idx) => (
                    <tr key={`${p.producto}-${idx}`} className="border-t border-primary/10 dark:border-dark-border">
                      <td className="px-3 py-2 text-primary-dark dark:text-white">{p.producto}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                            p.tipo === 'fiestas'
                              ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
                              : p.tipo === 'reventa'
                                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                                : 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
                          }`}
                        >
                          {p.tipo === 'fiestas' ? 'Fiestas' : p.tipo === 'reventa' ? 'Reventa' : 'Salón'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-primary-dark dark:text-white">
                        {formatCurrency(p.precio)}
                      </td>
                      <td className="px-3 py-2 text-right text-primary-dark/70 dark:text-dark-text-secondary">
                        {formatCurrency(p.promedio)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`font-medium ${
                            p.diferencia > 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {p.diferencia > 0 ? '+' : ''}
                          {p.diferencia}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
