'use client';

import { PartyPopper, Store, Coffee, TrendingUp, Clock } from 'lucide-react';
import { StatCard } from './StatCard';
import type { PreciosStats } from '../hooks/usePreciosStats';

interface DashboardStatsProps {
  stats: PreciosStats;
}

export function DashboardStats({ stats }: DashboardStatsProps) {
  return (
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
        label="SalÃ³n"
        value={stats.totalSalon}
        icon={<Coffee className="h-5 w-5" />}
        subtitle="productos"
      />
      <StatCard
        label="Margen"
        value={`${stats.promedioMargenSalon}%`}
        icon={<TrendingUp className="h-5 w-5" />}
        subtitle="promedio SalÃ³n"
        trend={
          stats.promedioMargenSalon > 0
            ? { value: 'SalÃ³n vs Reventa', direction: 'up' }
            : stats.promedioMargenSalon < 0
              ? { value: 'SalÃ³n vs Reventa', direction: 'down' }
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
    </div>
  );
}
