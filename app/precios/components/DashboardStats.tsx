'use client';

import { PartyPopper, Store, Coffee, TrendingUp, Clock, Users } from 'lucide-react';
import { StatCard } from './StatCard';
import type { PreciosStats } from '../hooks/usePreciosStats';

interface DashboardStatsProps {
  stats: PreciosStats;
}

export function DashboardStats({ stats }: DashboardStatsProps) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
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
        label="Empleados"
        value={stats.totalEmpleados}
        icon={<Users className="h-5 w-5" />}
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
    </div>
  );
}
