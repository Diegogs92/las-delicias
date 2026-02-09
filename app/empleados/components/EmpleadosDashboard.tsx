'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Pizza, Wallet, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { DashboardKpi } from '@/components/DashboardKpi';
import { formatDateDisplay } from '../utils';
import ModalPortal from '@/components/ModalPortal';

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

interface FaltaRow { id: string; tipo: string; fecha: string; empleado_nombre: string; empleado_apellido: string | null; observaciones?: string }
interface ConsumoRow { id: string; fecha: string; monto: number; descripcion: string; empleado_nombre: string; empleado_apellido: string | null }
interface AdelantoRow { id: string; fecha: string; monto: number; descripcion: string; empleado_nombre: string; empleado_apellido: string | null }

type ModalType = 'faltas' | 'consumos' | 'adelantos' | null;

const supabaseAny = supabase as any;

const TIPO_LABELS: Record<string, string> = {
  llegada_tarde: 'Llegada tarde',
  falta_con_cert: 'Falta con certificado',
  falta_sin_cert: 'Falta sin certificado',
  vacaciones: 'Vacaciones',
  feriado: 'Feriado trabajado',
  inhabil: 'Día inhábil trabajado',
};

function formatEmpleadoName(nombre: string, apellido: string | null) {
  return apellido ? `${apellido}, ${nombre}` : nombre;
}

export default function EmpleadosDashboard({ empleadosCount, refreshTrigger = 0 }: { empleadosCount: number; refreshTrigger?: number }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Raw data for modals
  const [faltasData, setFaltasData] = useState<FaltaRow[]>([]);
  const [consumosData, setConsumosData] = useState<ConsumoRow[]>([]);
  const [adelantosData, setAdelantosData] = useState<AdelantoRow[]>([]);

  const [activeModal, setActiveModal] = useState<ModalType>(null);

  useEffect(() => {
    fetchStats();
  }, [refreshTrigger]);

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
          .select('id, tipo, fecha, observaciones, empleado:empleados(nombre, apellido)')
          .eq('periodo_id', period.id)
          .eq('trabajado', false)
          .order('fecha', { ascending: false }),
        supabaseAny
          .from('empleados_consumos')
          .select('id, fecha, monto, descripcion, empleado:empleados(nombre, apellido)')
          .eq('periodo_id', period.id)
          .order('fecha', { ascending: false }),
        supabaseAny
          .from('empleados_vales')
          .select('id, fecha, monto, descripcion, empleado:empleados(nombre, apellido)')
          .eq('periodo_id', period.id)
          .order('fecha', { ascending: false }),
      ]);

      const faltas = (faltasRes.data || []).map((f: any) => ({
        ...f,
        empleado_nombre: f.empleado?.nombre || '',
        empleado_apellido: f.empleado?.apellido || null,
      }));
      const consumos = (consumosRes.data || []).map((c: any) => ({
        ...c,
        empleado_nombre: c.empleado?.nombre || '',
        empleado_apellido: c.empleado?.apellido || null,
      }));
      const vales = (valesRes.data || []).map((v: any) => ({
        ...v,
        empleado_nombre: v.empleado?.nombre || '',
        empleado_apellido: v.empleado?.apellido || null,
      }));

      setFaltasData(faltas);
      setConsumosData(consumos);
      setAdelantosData(vales);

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
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <DashboardKpi
          label="Faltas"
          value={String(stats.totalFaltas)}
          meta={`${stats.faltasSinCert} sin cert, ${stats.faltasConCert} con cert`}
          icon={AlertCircle}
          accent="rose"
          onClick={() => setActiveModal('faltas')}
        />
        <DashboardKpi
          label="Mercadería"
          value={formatCurrency(stats.totalConsumos)}
          meta={`${stats.consumosCount} registros`}
          icon={Pizza}
          accent="amber"
          onClick={() => setActiveModal('consumos')}
        />
        <DashboardKpi
          label="Adelantos"
          value={formatCurrency(stats.totalAdelantos)}
          meta={`${stats.adelantosCount} registros`}
          icon={Wallet}
          accent="emerald"
          onClick={() => setActiveModal('adelantos')}
        />
        <DashboardKpi
          label="Empleados"
          value={String(empleadosCount)}
          meta={stats.periodoLabel}
          icon={Users}
        />
      </div>

      {/* Detail Modals */}
      {activeModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setActiveModal(null)}>
            <div className="w-full max-w-2xl max-h-[80vh] rounded-2xl bg-white shadow-xl dark:bg-slate-900 flex flex-col" onClick={(e) => e.stopPropagation()}>
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {activeModal === 'faltas' && 'Faltas del Periodo'}
                    {activeModal === 'consumos' && 'Mercadería del Periodo'}
                    {activeModal === 'adelantos' && 'Adelantos del Periodo'}
                  </h2>
                  <p className="text-sm text-slate-500 mt-0.5">{stats.periodoLabel}</p>
                </div>
                <button onClick={() => setActiveModal(null)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-5 w-5 text-slate-500" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-6">
                {activeModal === 'faltas' && (
                  faltasData.length === 0 ? (
                    <p className="text-center text-sm text-slate-500 py-8">No hay faltas registradas en este periodo.</p>
                  ) : (
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800">
                          <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Empleado</th>
                          <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Fecha</th>
                          <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Tipo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                        {faltasData.map((f) => (
                          <tr key={f.id}>
                            <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">
                              {formatEmpleadoName(f.empleado_nombre, f.empleado_apellido)}
                            </td>
                            <td className="py-3 text-sm text-slate-500 font-mono">{formatDateDisplay(f.fecha)}</td>
                            <td className="py-3">
                              <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                                f.tipo === 'falta_sin_cert' ? 'bg-red-100 text-red-700' :
                                f.tipo === 'falta_con_cert' ? 'bg-amber-100 text-amber-700' :
                                'bg-slate-100 text-slate-600'
                              }`}>
                                {TIPO_LABELS[f.tipo] || f.tipo?.replace(/_/g, ' ') || 'Falta'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                )}

                {activeModal === 'consumos' && (
                  consumosData.length === 0 ? (
                    <p className="text-center text-sm text-slate-500 py-8">No hay mercadería registrada en este periodo.</p>
                  ) : (
                    <>
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-slate-100 dark:border-slate-800">
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Empleado</th>
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Fecha</th>
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Descripción</th>
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                          {consumosData.map((c) => (
                            <tr key={c.id}>
                              <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">
                                {formatEmpleadoName(c.empleado_nombre, c.empleado_apellido)}
                              </td>
                              <td className="py-3 text-sm text-slate-500 font-mono">{formatDateDisplay(c.fecha)}</td>
                              <td className="py-3 text-sm text-slate-600 dark:text-slate-400">{c.descripcion || '-'}</td>
                              <td className="py-3 text-sm font-semibold text-slate-900 dark:text-white text-right">{formatCurrency(c.monto)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                        <span className="text-sm text-slate-500">{consumosData.length} registros</span>
                        <span className="text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(stats.totalConsumos)}</span>
                      </div>
                    </>
                  )
                )}

                {activeModal === 'adelantos' && (
                  adelantosData.length === 0 ? (
                    <p className="text-center text-sm text-slate-500 py-8">No hay adelantos registrados en este periodo.</p>
                  ) : (
                    <>
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-slate-100 dark:border-slate-800">
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Empleado</th>
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Fecha</th>
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Descripción</th>
                            <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                          {adelantosData.map((a) => (
                            <tr key={a.id}>
                              <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">
                                {formatEmpleadoName(a.empleado_nombre, a.empleado_apellido)}
                              </td>
                              <td className="py-3 text-sm text-slate-500 font-mono">{formatDateDisplay(a.fecha)}</td>
                              <td className="py-3 text-sm text-slate-600 dark:text-slate-400">{a.descripcion || '-'}</td>
                              <td className="py-3 text-sm font-semibold text-slate-900 dark:text-white text-right">{formatCurrency(a.monto)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                        <span className="text-sm text-slate-500">{adelantosData.length} registros</span>
                        <span className="text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(stats.totalAdelantos)}</span>
                      </div>
                    </>
                  )
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
