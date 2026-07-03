'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { getMonthRange } from '@/lib/reventa/resumen';
import { buildFanzolatoResumen, type FanzolatoResumen } from '@/lib/fanzolato/resumen';
import { descargarResumenPdf } from '@/lib/contabilidad/descargarResumenPdf';
import { useToast } from '@/hooks/useToast';
import { ExportPdfButton, KpiCard, MESES, ResumenTable, ResumenSectionTitle } from './ResumenUI';

export default function FanzolatoResumenView({ year, month }: { year: number; month: number }) {
  const [data, setData] = useState<FanzolatoResumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { showToast, ToastContainer } = useToast();

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = getMonthRange(year, month);
      const result = await buildFanzolatoResumen(from, to);
      setData(result);
    } catch (err) {
      console.error('Error cargando resumen de fanzolato:', err);
      setError('No se pudo cargar el resumen de fanzolato.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (loading) {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando resumen de fanzolato...</p>;
  }
  if (error) {
    return <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>;
  }
  if (!data) return null;

  if (data.diasConVentas === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Sin ventas registradas en el período seleccionado.
      </p>
    );
  }

  const handleExport = async () => {
    setExporting(true);
    try {
      await descargarResumenPdf({
        titulo: 'Contabilidad — Fanzolato',
        periodo: `${MESES[month - 1]} ${year}`,
        filename: `contabilidad-fanzolato-${year}-${String(month).padStart(2, '0')}`,
        kpis: [
          { label: 'Total ventas', value: formatCurrency(data.totalVentas), tone: 'positive' },
          {
            label: 'Promedio por día',
            value: formatCurrency(Math.round(data.promedioVentaDia)),
            hint: `${formatNumber(data.diasConVentas)} día${data.diasConVentas !== 1 ? 's' : ''} con ventas`,
          },
          {
            label: 'Medio más usado',
            value: data.medioMasUsado ?? '—',
            hint: `${formatNumber(data.medioMasUsadoCount)} transacción${data.medioMasUsadoCount !== 1 ? 'es' : ''}`,
          },
          {
            label: 'Producto más vendido',
            value: data.productoMasVendido ?? '—',
            hint: `${formatNumber(data.productoMasVendidoCantidad)} unidad${data.productoMasVendidoCantidad !== 1 ? 'es' : ''}`,
          },
        ],
        secciones: [
          {
            titulo: 'Resumen del período',
            columns: ['Concepto', 'Valor'],
            strongRows: [0],
            rows: [
              ['Total ventas', formatCurrency(data.totalVentas)],
              ['Días con ventas', formatNumber(data.diasConVentas)],
              ['Promedio de venta por día', formatCurrency(Math.round(data.promedioVentaDia))],
              ['Medio más usado', data.medioMasUsado ? `${data.medioMasUsado} (${formatNumber(data.medioMasUsadoCount)})` : '—'],
              [
                'Producto más vendido',
                data.productoMasVendido ? `${data.productoMasVendido} (${formatNumber(data.productoMasVendidoCantidad)})` : '—',
              ],
            ],
          },
        ],
      });
    } catch (err) {
      console.error('Error exportando PDF de fanzolato:', err);
      showToast('No se pudo generar el PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ExportPdfButton onClick={() => void handleExport()} loading={exporting} />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total ventas" value={formatCurrency(data.totalVentas)} tone="positive" />
        <KpiCard
          label="Promedio por día"
          value={formatCurrency(Math.round(data.promedioVentaDia))}
          hint={`${formatNumber(data.diasConVentas)} día${data.diasConVentas !== 1 ? 's' : ''} con ventas`}
        />
        <KpiCard
          label="Medio más usado"
          value={data.medioMasUsado ?? '—'}
          hint={`${formatNumber(data.medioMasUsadoCount)} transacción${data.medioMasUsadoCount !== 1 ? 'es' : ''}`}
        />
        <KpiCard
          label="Producto más vendido"
          value={data.productoMasVendido ?? '—'}
          hint={`${formatNumber(data.productoMasVendidoCantidad)} unidad${data.productoMasVendidoCantidad !== 1 ? 'es' : ''}`}
        />
      </div>

      <section className="space-y-3">
        <ResumenSectionTitle>Resumen del período</ResumenSectionTitle>
        <ResumenTable
          columns={['Concepto', 'Valor']}
          rows={[
            { label: 'Total ventas', value: formatCurrency(data.totalVentas), strong: true, tone: 'positive' },
            { label: 'Días con ventas', value: formatNumber(data.diasConVentas) },
            { label: 'Promedio de venta por día', value: formatCurrency(Math.round(data.promedioVentaDia)) },
            {
              label: 'Medio más usado',
              value: data.medioMasUsado
                ? `${data.medioMasUsado} (${formatNumber(data.medioMasUsadoCount)})`
                : '—',
            },
            {
              label: 'Producto más vendido',
              value: data.productoMasVendido
                ? `${data.productoMasVendido} (${formatNumber(data.productoMasVendidoCantidad)})`
                : '—',
            },
          ]}
        />
      </section>
      <ToastContainer />
    </div>
  );
}
