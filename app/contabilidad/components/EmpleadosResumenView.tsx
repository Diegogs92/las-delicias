'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { getMonthRange } from '@/lib/reventa/resumen';
import { buildEmpleadosResumen, type EmpleadosResumenResult } from '@/lib/empleados/resumen';
import { KpiCard, ResumenSectionTitle } from './ResumenUI';

export default function EmpleadosResumenView({ year, month }: { year: number; month: number }) {
  const [data, setData] = useState<EmpleadosResumenResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = getMonthRange(year, month);
      const result = await buildEmpleadosResumen(from, to);
      setData(result);
    } catch (err) {
      console.error('Error cargando resumen de empleados:', err);
      setError('No se pudo cargar el resumen de empleados.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (loading) {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando resumen de empleados...</p>;
  }
  if (error) {
    return <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>;
  }
  if (!data) return null;

  const { rows, totals } = data;
  const conPresentismo = rows.filter((row) => row.presentismo === 'SI').length;
  const totalFaltas = totals.faltasConCert + totals.faltasSinCert + totals.art;

  return (
    <div className="space-y-6">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total generado" value={formatCurrency(totals.totalGenerado)} tone="positive" />
        <KpiCard label="Total descontado" value={formatCurrency(totals.totalDescontado)} tone="negative" />
        <KpiCard
          label="Empleados"
          value={formatNumber(rows.length)}
          hint={`${formatNumber(conPresentismo)} con presentismo`}
        />
        <KpiCard
          label="Faltas"
          value={formatNumber(totalFaltas)}
          hint={`${formatNumber(totals.faltasSinCert)} sin cert. · ${formatNumber(totals.art)} ART`}
        />
      </div>

      <section className="space-y-3">
        <ResumenSectionTitle>Reporte general de personal</ResumenSectionTitle>
        {rows.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Sin empleados para el período.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
            <table className="min-w-full text-sm">
              <thead className="bg-zinc-100 dark:bg-zinc-800">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Empleado</th>
                  <th className="px-3 py-2 text-right font-semibold">Total generado</th>
                  <th className="px-3 py-2 text-right font-semibold">Total descontado</th>
                  <th className="px-3 py-2 text-right font-semibold">Faltas c/cert.</th>
                  <th className="px-3 py-2 text-right font-semibold">Faltas s/cert.</th>
                  <th className="px-3 py-2 text-right font-semibold">ART</th>
                  <th className="px-3 py-2 text-right font-semibold">Llegadas tarde</th>
                  <th className="px-3 py-2 text-right font-semibold">Feriados</th>
                  <th className="px-3 py-2 text-left font-semibold">Vacaciones</th>
                  <th className="px-3 py-2 text-center font-semibold">Presentismo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index} className="border-t border-zinc-200 dark:border-zinc-700">
                    <td className="px-3 py-2">{row.empleado}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(row.totalGenerado)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(row.totalDescontado)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(row.faltasConCert)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(row.faltasSinCert)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(row.art)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(row.llegadasTarde)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatNumber(row.feriados)}</td>
                    <td className="px-3 py-2 text-xs text-zinc-600 dark:text-zinc-300">
                      {row.vacacionesDetalle && row.vacacionesDetalle !== '-' ? row.vacacionesDetalle : '-'}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          row.presentismo === 'SI'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                        }`}
                      >
                        {row.presentismo}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-300 bg-zinc-50 font-semibold dark:border-zinc-600 dark:bg-zinc-800/60">
                  <td className="px-3 py-2">Total general</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(totals.totalGenerado)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(totals.totalDescontado)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(totals.faltasConCert)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(totals.faltasSinCert)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(totals.art)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(totals.llegadasTarde)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatNumber(totals.feriados)}</td>
                  <td className="px-3 py-2">{formatNumber(totals.vacaciones)} días</td>
                  <td className="px-3 py-2 text-center">-</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
