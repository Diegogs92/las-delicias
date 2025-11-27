'use client';

import { useMemo, useState } from 'react';
import { Download, RefreshCw, ShieldCheck, CalendarClock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const todayISO = new Date().toISOString().split('T')[0];

export default function ReportesMovimientosPage() {
  const { isAdmin } = useAuth();
  const [date, setDate] = useState(todayISO);
  const [isWorking, setIsWorking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const disabled = useMemo(() => !date || isWorking, [date, isWorking]);

  const triggerDownload = async (forceRegenerate: boolean) => {
    if (!date) return;
    setIsWorking(true);
    setError(null);
    setStatus(null);

    try {
      const params = new URLSearchParams({
        date,
        preferStored: forceRegenerate ? 'false' : 'true',
        persist: 'true',
      });

      const response = await fetch(`/api/reportes/movimientos?${params.toString()}`);
      if (!response.ok) {
        const details = await response.text();
        throw new Error(details || 'No se pudo descargar el CSV.');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `movimientos-${date}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setStatus(forceRegenerate ? 'Reporte regenerado y descargado.' : 'Reporte descargado.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido generando el CSV.';
      setError(message);
    } finally {
      setIsWorking(false);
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
          <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Reportes de movimientos</h1>
        </div>
        <p className="text-primary-dark/80 dark:text-dark-text-secondary">
          Se genera un CSV diario con todos los movimientos de pagos (señas y saldos). El archivo queda guardado en el almacenamiento seguro y
          puedes volver a descargarlo o regenerarlo si hay cambios.
        </p>
        <div className="mt-4 flex items-center gap-2 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
          <CalendarClock className="w-4 h-4" />
          <span>El cron diario ejecuta la generación automática a primera hora.</span>
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col">
            <span className="text-sm font-semibold text-primary-dark dark:text-white mb-1">Fecha del movimiento</span>
            <input
              type="date"
              value={date}
              max={todayISO}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-primary/20 bg-white px-3 py-2 text-primary-dark shadow-inner focus:border-primary focus:outline-none dark:border-dark-border dark:bg-dark-bg dark:text-white"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              disabled={disabled}
              onClick={() => triggerDownload(false)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:shadow-lg disabled:cursor-not-allowed disabled:bg-primary/50"
            >
              <Download className="w-4 h-4" />
              Descargar CSV diario
            </button>
            <button
              disabled={disabled}
              onClick={() => triggerDownload(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-primary/30 px-4 py-2 text-sm font-semibold text-primary-dark transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-dark-border dark:text-white dark:hover:bg-white/10"
            >
              <RefreshCw className="w-4 h-4" />
              Regenerar para la fecha
            </button>
          </div>
        </div>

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
        {isWorking && <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Generando y descargando CSV...</p>}
      </div>
    </div>
  );
}
