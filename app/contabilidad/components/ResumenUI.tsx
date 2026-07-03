'use client';

import type { ReactNode } from 'react';
import { FileDown } from 'lucide-react';

export const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** Tarjeta de KPI: mismo lenguaje visual para las tres subsecciones. */
export function KpiCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'positive' | 'negative';
}) {
  const valueColor =
    tone === 'positive'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'negative'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-zinc-900 dark:text-white';
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
        {label}
      </p>
      <p className={`mt-0.5 text-lg font-semibold tabular-nums ${valueColor}`}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{hint}</p> : null}
    </div>
  );
}

/** Tabla concepto/valor coherente con la tabla de movimientos de Contabilidad. */
export function ResumenTable({
  columns,
  rows,
  emptyLabel = 'Sin datos en el período.',
}: {
  columns: [string, string];
  rows: Array<{ label: ReactNode; value: ReactNode; tone?: 'default' | 'positive' | 'negative'; strong?: boolean }>;
  emptyLabel?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
      <table className="min-w-full text-sm">
        <thead className="bg-zinc-100 dark:bg-zinc-800">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">{columns[0]}</th>
            <th className="px-3 py-2 text-right font-semibold">{columns[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-3 py-3 text-center text-zinc-500 dark:text-zinc-400">
                {emptyLabel}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => {
              const valueColor =
                row.tone === 'positive'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : row.tone === 'negative'
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-zinc-900 dark:text-white';
              return (
                <tr key={index} className="border-t border-zinc-200 dark:border-zinc-700">
                  <td className={`px-3 py-2 ${row.strong ? 'font-semibold' : ''}`}>{row.label}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${row.strong ? 'font-semibold' : ''} ${valueColor}`}>
                    {row.value}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Selector de período mes/año compartido por las tres subsecciones. */
export function PeriodoSelector({
  year,
  month,
  onYearChange,
  onMonthChange,
  disabled,
}: {
  year: number;
  month: number;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  disabled?: boolean;
}) {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear - i);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
        Período
      </span>
      <select
        value={month}
        onChange={(e) => onMonthChange(Number(e.target.value))}
        disabled={disabled}
        className="input-field !h-9 !w-auto !py-1 text-sm"
      >
        {MESES.map((label, index) => (
          <option key={label} value={index + 1}>
            {label}
          </option>
        ))}
      </select>
      <select
        value={year}
        onChange={(e) => onYearChange(Number(e.target.value))}
        disabled={disabled}
        className="input-field !h-9 !w-auto !py-1 text-sm"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ResumenSectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-base font-semibold text-zinc-900 dark:text-white">{children}</h3>;
}

/** Barra de acciones con el botón de exportar a PDF, alineada a la derecha. */
export function ExportPdfButton({ onClick, loading }: { onClick: () => void; loading?: boolean }) {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="btn-secondary inline-flex items-center gap-2"
      >
        <FileDown className="h-4 w-4" />
        {loading ? 'Generando...' : 'Exportar PDF'}
      </button>
    </div>
  );
}
