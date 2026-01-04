'use client';

import { useMemo, useState } from 'react';
import { FileText, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const todayISO = new Date().toISOString().split('T')[0];

export default function ReportesMovimientosPage() {
  const { isAdmin } = useAuth();
  const [date, setDate] = useState(todayISO);
  const [isWorking, setIsWorking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isWorkingEntregas, setIsWorkingEntregas] = useState(false);
  const [statusEntregas, setStatusEntregas] = useState<string | null>(null);
  const [errorEntregas, setErrorEntregas] = useState<string | null>(null);

  const disableMovimientos = useMemo(() => !date || isWorking, [date, isWorking]);
  const disableEntregas = useMemo(() => !date || isWorkingEntregas, [date, isWorkingEntregas]);

  const triggerPdfDownload = async () => {
    if (!date) return;
    setIsWorking(true);
    setError(null);
    setStatus(null);

    try {
      const params = new URLSearchParams({
        date,
        persist: 'true',
      });

      const response = await fetch(`/api/reportes/movimientos/pdf?${params.toString()}`);
      if (!response.ok) {
        const details = await response.text();
        throw new Error(details || 'No se pudo descargar el reporte.');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `reporte-movimientos-${date}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setStatus('Reporte descargado exitosamente');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al generar el reporte.';
      setError(message);
    } finally {
      setIsWorking(false);
    }
  };

  const triggerEntregasDownload = async () => {
    if (!date) return;
    setIsWorkingEntregas(true);
    setErrorEntregas(null);
    setStatusEntregas(null);

    try {
      const params = new URLSearchParams({ date });
      const response = await fetch(`/api/reportes/entregas/pdf?${params.toString()}`);
      if (!response.ok) {
        const details = await response.text();
        throw new Error(details || 'No se pudo descargar el reporte.');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `reporte-entregas-${date}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setStatusEntregas('Reporte descargado exitosamente');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al generar el reporte.';
      setErrorEntregas(message);
    } finally {
      setIsWorkingEntregas(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto mt-10 card">
        <p className="text-lg font-semibold text-primary-dark dark:text-white">Solo el administrador puede ver los reportes de movimientos.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="card mb-8 bg-gradient-to-r from-primary-light to-primary-medium/60 dark:from-dark-card dark:to-dark-hover">
        <div className="flex items-center gap-3 mb-3">
          <ShieldCheck className="w-7 h-7 text-primary dark:text-dark-accent" />
          <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Reportes diarios</h1>
        </div>
        <p className="text-primary-dark/80 dark:text-dark-text-secondary">
          Genera un reporte PDF con resúmenes de ingresos, medios de pago y detalle de movimientos del día seleccionado.
        </p>
      </div>

      <div className="card space-y-8">
        <div className="space-y-4">
          <label className="flex flex-col">
            <span className="text-sm font-semibold text-primary-dark dark:text-white mb-2">Selecciona la fecha</span>
            <input
              type="date"
              value={date}
              max={todayISO}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-primary/20 bg-white px-4 py-3 text-primary-dark shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none dark:border-dark-border dark:bg-dark-bg dark:text-white"
            />
          </label>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-semibold text-primary-dark dark:text-white">
            Reporte de movimientos del dia
          </p>
            <button
              disabled={disableMovimientos}
              onClick={() => triggerPdfDownload()}
              className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-primary px-6 py-4 text-base font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:bg-primary-dark hover:shadow-2xl disabled:cursor-not-allowed disabled:bg-primary/40 disabled:shadow-none"
            >
            <FileText className="w-5 h-5" />
            {isWorking ? 'Generando reporte...' : 'Descargar reporte PDF'}
          </button>
          {status && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-900/30 dark:text-emerald-200">
              {status}
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-900/30 dark:text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <p className="text-sm font-semibold text-primary-dark dark:text-white">
            Reporte de entregas del dia
          </p>
            <button
              disabled={disableEntregas}
              onClick={() => triggerEntregasDownload()}
              className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-primary px-6 py-4 text-base font-semibold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:bg-primary-dark hover:shadow-2xl disabled:cursor-not-allowed disabled:bg-primary/40 disabled:shadow-none"
            >
            <FileText className="w-5 h-5" />
            {isWorkingEntregas ? 'Generando reporte...' : 'Descargar reporte PDF'}
          </button>
          {statusEntregas && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-900/30 dark:text-emerald-200">
              {statusEntregas}
            </div>
          )}
          {errorEntregas && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-900/30 dark:text-rose-200">
              {errorEntregas}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
