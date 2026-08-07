'use client';

import { useCallback, useEffect, useState } from 'react';
import { Equal, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { buildResumenGlobal, type ResumenGlobal } from '@/lib/contabilidad/resumenGlobal';
import { descargarResumenPdf } from '@/lib/contabilidad/descargarResumenPdf';
import { useToast } from '@/hooks/useToast';
import { ExportPdfButton, MESES } from './ResumenUI';

type Fila = 'ingresos' | 'egresos' | 'total';

const FILAS: Array<{ key: Fila; label: string; icon: typeof TrendingUp }> = [
  { key: 'ingresos', label: 'Ingresos', icon: TrendingUp },
  { key: 'egresos', label: 'Egresos', icon: TrendingDown },
  { key: 'total', label: 'Total', icon: Equal },
];

const colorMonto = (fila: Fila, valor: number) => {
  if (fila === 'ingresos') return 'text-emerald-600 dark:text-emerald-400';
  if (fila === 'egresos') return 'text-rose-600 dark:text-rose-400';
  return valor < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400';
};

export default function ResumenGlobalView({ year, month }: { year: number; month: number }) {
  const [data, setData] = useState<ResumenGlobal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { showToast, ToastContainer } = useToast();

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await buildResumenGlobal(year, month);
      setData(result);
    } catch (err) {
      console.error('Error cargando el resumen global:', err);
      setError('No se pudo cargar el resumen.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (loading) {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando resumen...</p>;
  }
  if (error) {
    return <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>;
  }
  if (!data) return null;

  const handleExport = async () => {
    setExporting(true);
    try {
      await descargarResumenPdf({
        titulo: 'Contabilidad — Resumen',
        periodo: `${MESES[month - 1]} ${year}`,
        filename: `contabilidad-resumen-${year}-${String(month).padStart(2, '0')}`,
        orientation: 'landscape',
        kpis: [
          { label: 'Ingresos', value: formatCurrency(data.totales.ingresos), tone: 'positive' },
          { label: 'Egresos', value: formatCurrency(data.totales.egresos), tone: 'negative' },
          {
            label: 'Total',
            value: formatCurrency(data.totales.total),
            tone: data.totales.total < 0 ? 'negative' : 'positive',
          },
        ],
        secciones: [
          {
            titulo: 'Por unidad de negocio',
            columns: ['', ...data.unidades.map((u) => u.nombre), 'Total general'],
            columnWidths: [1.4, ...data.unidades.map(() => 1), 1.1],
            strongRows: [2],
            rows: FILAS.map(({ key, label }) => [
              label,
              ...data.unidades.map((u) => (u.disponible ? formatCurrency(u[key]) : '—')),
              formatCurrency(data.totales[key]),
            ]),
          },
        ],
      });
    } catch (err) {
      console.error('Error exportando el PDF del resumen:', err);
      showToast('No se pudo generar el PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <ExportPdfButton onClick={() => void handleExport()} loading={exporting} />

      <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-zinc-100 dark:bg-zinc-800">
              <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
                Período
              </th>
              {data.unidades.map((unidad) => (
                <th
                  key={unidad.id}
                  className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap ${
                    unidad.disponible ? 'text-zinc-900 dark:text-white' : 'text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  {unidad.nombre}
                  {!unidad.disponible ? (
                    <span className="ml-1.5 rounded border border-zinc-300 px-1 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400 dark:border-zinc-600 dark:text-zinc-500">
                      {unidad.error ? 'Error' : 'Pendiente'}
                    </span>
                  ) : null}
                </th>
              ))}
              <th className="border-l border-zinc-200 bg-primary-light px-3 py-2.5 text-right font-semibold whitespace-nowrap text-primary-darker dark:border-zinc-700 dark:bg-primary/15 dark:text-primary-dark-light">
                Total general
              </th>
            </tr>
          </thead>
          <tbody>
            {FILAS.map(({ key, label, icon: Icon }) => {
              const esTotal = key === 'total';
              return (
                <tr
                  key={key}
                  className={`border-t dark:border-zinc-700 ${
                    esTotal
                      ? 'border-t-2 border-zinc-300 bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-900/60'
                      : 'border-zinc-200'
                  }`}
                >
                  <td className={`px-3 py-3 whitespace-nowrap ${esTotal ? 'font-semibold' : ''}`}>
                    <span className="inline-flex items-center gap-2">
                      <Icon
                        className={`h-4 w-4 ${
                          key === 'ingresos'
                            ? 'text-emerald-500'
                            : key === 'egresos'
                              ? 'text-rose-500'
                              : 'text-zinc-400 dark:text-zinc-500'
                        }`}
                      />
                      {label}
                    </span>
                  </td>
                  {data.unidades.map((unidad) => (
                    <td
                      key={unidad.id}
                      className={`px-3 py-3 text-right tabular-nums ${esTotal ? 'font-semibold' : ''} ${
                        unidad.disponible ? colorMonto(key, unidad[key]) : 'text-zinc-300 dark:text-zinc-600'
                      }`}
                    >
                      {unidad.disponible ? formatCurrency(unidad[key]) : '—'}
                    </td>
                  ))}
                  <td
                    className={`border-l border-zinc-200 bg-primary-light px-3 py-3 text-right font-semibold tabular-nums dark:border-zinc-700 dark:bg-primary/15 ${
                      esTotal ? 'text-base' : ''
                    } ${colorMonto(key, data.totales[key])}`}
                  >
                    {formatCurrency(data.totales[key])}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ToastContainer />
    </div>
  );
}
