'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCantidadConUnidad, formatCurrency, formatNumber } from '@/lib/format';
import { getMonthRange } from '@/lib/reventa/resumen';
import {
  buildFanzolatoResumen,
  buildVentasPorProductoFanzolato,
  type FanzolatoResumen,
  type FanzolatoVentaProducto,
} from '@/lib/fanzolato/resumen';
import { descargarResumenPdf } from '@/lib/contabilidad/descargarResumenPdf';
import { useToast } from '@/hooks/useToast';
import { ExportPdfButton, KpiCard, MESES, ResumenTable, ResumenSectionTitle } from './ResumenUI';

function VentasPorProductoFanzolato() {
  const now = new Date();
  const rangoInicial = getMonthRange(now.getFullYear(), now.getMonth() + 1);
  const [desde, setDesde] = useState(rangoInicial.from);
  const [hasta, setHasta] = useState(rangoInicial.to);
  const [productos, setProductos] = useState<FanzolatoVentaProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!desde || !hasta) return;
    setLoading(true);
    setError(null);
    try {
      const result = await buildVentasPorProductoFanzolato(desde, hasta);
      setProductos(result);
    } catch (err) {
      console.error('Error cargando ventas por producto de fanzolato:', err);
      setError('No se pudo cargar las ventas por producto.');
    } finally {
      setLoading(false);
    }
  }, [desde, hasta]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ResumenSectionTitle>Ventas por producto</ResumenSectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
            Desde
          </span>
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className="input-field !h-9 !w-auto !py-1 text-sm"
          />
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
            Hasta
          </span>
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className="input-field !h-9 !w-auto !py-1 text-sm"
          />
        </div>
      </div>
      {loading ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando ventas por producto...</p>
      ) : error ? (
        <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
          <table className="min-w-full text-sm">
            <thead className="bg-zinc-100 dark:bg-zinc-800">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Producto</th>
                <th className="px-3 py-2 text-right font-semibold">Cantidad</th>
                <th className="px-3 py-2 text-right font-semibold">Dinero</th>
              </tr>
            </thead>
            <tbody>
              {productos.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-3 text-center text-zinc-500 dark:text-zinc-400">
                    Sin ventas en el rango seleccionado.
                  </td>
                </tr>
              ) : (
                productos.map((item) => (
                  <tr key={`${item.producto}|${item.unidad}`} className="border-t border-zinc-200 dark:border-zinc-700">
                    <td className="px-3 py-2">{item.producto}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCantidadConUnidad(item.cantidad, item.unidad)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(item.dinero)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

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
      <div className="space-y-6">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Sin ventas registradas en el período seleccionado.
        </p>
        <VentasPorProductoFanzolato />
      </div>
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
      <VentasPorProductoFanzolato />
      <ToastContainer />
    </div>
  );
}
