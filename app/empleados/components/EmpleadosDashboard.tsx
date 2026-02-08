'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Pizza, Wallet, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { DashboardKpi } from '@/components/DashboardKpi';
import { formatDateDisplay } from '../utils';

interface DashboardStats {
  totalFaltas: number;
  faltasSinCert: number;
  faltasConCert: number;
  totalConsumos: number;
  consumosCount: number;
  totalAdelantos: number;
  adelantosCount: number;
  periodoLabel: string;
}

const supabaseAny = supabase as any;

export default function EmpleadosDashboard({ empleadosCount }: { empleadosCount: number }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const { data: period } = await supabaseAny
        .from('empleados_periodos')
        .select('id, fecha_inicio, fecha_fin')
        .eq('abierto', true)
        .single();

      if (!period) {
        setStats(null);
        setLoading(false);
        return;
      }

      const [faltasRes, consumosRes, valesRes] = await Promise.all([
        supabaseAny
          .from('empleados_planilla_dias')
          .select('id, tipo')
          .eq('periodo_id', period.id)
          .eq('trabajado', false),
        supabaseAny
          .from('empleados_consumos')
          .select('id, monto')
          .eq('periodo_id', period.id),
        supabaseAny
          .from('empleados_vales')
          .select('id, monto')
          .eq('periodo_id', period.id),
      ]);

      const faltas = faltasRes.data || [];
      const consumos = consumosRes.data || [];
      const vales = valesRes.data || [];

      setStats({
        totalFaltas: faltas.length,
        faltasSinCert: faltas.filter((f: any) => f.tipo === 'falta_sin_cert').length,
        faltasConCert: faltas.filter((f: any) => f.tipo === 'falta_con_cert').length,
        totalConsumos: consumos.reduce((sum: number, c: any) => sum + Number(c.monto ?? 0), 0),
        consumosCount: consumos.length,
        totalAdelantos: vales.reduce((sum: number, v: any) => sum + Number(v.monto ?? 0), 0),
        adelantosCount: vales.length,
        periodoLabel: `${formatDateDisplay(period.fecha_inicio)} - ${formatDateDisplay(period.fecha_fin)}`,
      });
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-dark-border dark:bg-dark-card animate-pulse">
            <div className="h-4 w-24 bg-slate-200 rounded dark:bg-slate-700" />
            <div className="h-8 w-16 bg-slate-200 rounded mt-3 dark:bg-slate-700" />
            <div className="h-3 w-32 bg-slate-100 rounded mt-2 dark:bg-slate-800" />
          </div>
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-500 dark:border-dark-border dark:bg-dark-card">
        No hay periodo activo.
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <DashboardKpi
        label="Faltas"
        value={String(stats.totalFaltas)}
        meta={`${stats.faltasSinCert} sin cert, ${stats.faltasConCert} con cert`}
        icon={AlertCircle}
        accent="rose"
      />
      <DashboardKpi
        label="Consumos"
        value={formatCurrency(stats.totalConsumos)}
        meta={`${stats.consumosCount} registros`}
        icon={Pizza}
        accent="amber"
      />
      <DashboardKpi
        label="Adelantos"
        value={formatCurrency(stats.totalAdelantos)}
        meta={`${stats.adelantosCount} registros`}
        icon={Wallet}
        accent="emerald"
      />
      <DashboardKpi
        label="Empleados"
        value={String(empleadosCount)}
        meta={stats.periodoLabel}
        icon={Users}
      />
    </div>
  );
}
