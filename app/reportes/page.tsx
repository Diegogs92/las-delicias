'use client';

import { useMemo, useState } from 'react';
import { Download, ShieldCheck, CalendarClock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const todayISO = new Date().toISOString().split('T')[0];

export default function ReportesMovimientosPage() {
  const { isAdmin } = useAuth();
  const [date, setDate] = useState(todayISO);
  const [isWorkingCsv, setIsWorkingCsv] = useState(false);
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [isWorkingPdf, setIsWorkingPdf] = useState(false);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const csvDisabled = useMemo(() => !date || isWorkingCsv, [date, isWorkingCsv]);
  const pdfDisabled = useMemo(() => !date || isWorkingPdf, [date, isWorkingPdf]);

  const triggerDownload = async () => {
    if (!date) return;
    setIsWorkingCsv(true);
    setCsvError(null);
    setCsvStatus(null);

    try {
      const params = new URLSearchParams({
        date,
        preferStored: 'true',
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

      setCsvStatus('CSV descargado.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido generando el CSV.';
      setCsvError(message);
    } finally {
      setIsWorkingCsv(false);
    }
  };

  const triggerPdfDownload = async () => {
    if (!date) return;
    setIsWorkingPdf(true);
    setPdfError(null);
    setPdfStatus(null);

    try {
      const params = new URLSearchParams({
        date,
        persist: 'true',
      });

      const response = await fetch(`/api/reportes/movimientos/pdf?${params.toString()}`);
      if (!response.ok) {
        const details = await response.text();
        throw new Error(details || 'No se pudo descargar el PDF.');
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

      setPdfStatus('PDF descargado.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido generando el PDF.';
      setPdfError(message);
    } finally {
      setIsWorkingPdf(false);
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
          puedes volver a descargarlo o regenerarlo si hay cambios. Además, ahora puedes bajar un PDF ejecutivo con resúmenes y gráficos rápidos.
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
              disabled={csvDisabled}
              onClick={() => triggerDownload()}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:shadow-lg disabled:cursor-not-allowed disabled:bg-primary/50"
            >
              <Download className="w-4 h-4" />
              Descargar CSV diario
            </button>
            <button
              disabled={pdfDisabled}
              onClick={() => triggerPdfDownload()}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-dark px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:shadow-lg disabled:cursor-not-allowed disabled:bg-primary-dark/50"
            >
              <Download className="w-4 h-4" />
              Descargar PDF con resumen
            </button>
          </div>
        </div>

        {csvStatus && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-900/30 dark:text-emerald-200">
            {csvStatus}
          </div>
        )}
        {csvError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-900/30 dark:text-rose-200">
            {csvError}
          </div>
        )}
        {pdfStatus && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-900/30 dark:text-emerald-200">
            {pdfStatus}
          </div>
        )}
        {pdfError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-900/30 dark:text-rose-200">
            {pdfError}
          </div>
        )}
        {(isWorkingCsv || isWorkingPdf) && (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Generando y descargando {isWorkingPdf ? 'PDF' : 'CSV'}...
          </p>
        )}
      </div>
    </div>
  );
}
