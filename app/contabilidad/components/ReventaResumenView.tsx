'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCantidadConUnidad, formatCurrency, formatNumber } from '@/lib/format';
import {
  buildReventaResumen,
  buildVentasPorProducto,
  getMonthRange,
  type ReventaResumenResult,
  type ReventaVentaProducto,
} from '@/lib/reventa/resumen';
import { descargarResumenPdf } from '@/lib/contabilidad/descargarResumenPdf';
import { useToast } from '@/hooks/useToast';
import { ExportPdfButton, KpiCard, MESES, ResumenTable, ResumenSectionTitle } from './ResumenUI';

const formatPercent = (ratio: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(ratio);

export default function ReventaResumenView({ year, month }: { year: number; month: number }) {
  const [data, setData] = useState<ReventaResumenResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { showToast, ToastContainer } = useToast();

  const rangoInicial = getMonthRange(year, month);
  const [productosDesde, setProductosDesde] = useState(rangoInicial.from);
  const [productosHasta, setProductosHasta] = useState(rangoInicial.to);
  const [productos, setProductos] = useState<ReventaVentaProducto[]>([]);
  const [productosLoading, setProductosLoading] = useState(true);
  const [productosError, setProductosError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = getMonthRange(year, month);
      const result = await buildReventaResumen(from, to);
      setData(result);
    } catch (err) {
      console.error('Error cargando resumen de reventa:', err);
      setError('No se pudo cargar el resumen de reventa.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  const cargarProductos = useCallback(async () => {
    if (!productosDesde || !productosHasta) return;
    setProductosLoading(true);
    setProductosError(null);
    try {
      const result = await buildVentasPorProducto(productosDesde, productosHasta);
      setProductos(result);
    } catch (err) {
      console.error('Error cargando ventas por producto:', err);
      setProductosError('No se pudo cargar las ventas por producto.');
    } finally {
      setProductosLoading(false);
    }
  }, [productosDesde, productosHasta]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    void cargarProductos();
  }, [cargarProductos]);

  if (loading) {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando resumen de reventa...</p>;
  }
  if (error) {
    return <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>;
  }
  if (!data) return null;

  const { summary, egresosPorConcepto } = data;
  const totalVendido = summary.totalVendidoDinero + summary.ventasMenusuales;
  const devueltoSobreEntregadoFanzolato =
    summary.mercaderiaEntregadaFanzolatoDinero > 0
      ? summary.mercaderiaDevueltaFanzolatoDinero / summary.mercaderiaEntregadaFanzolatoDinero
      : 0;
  const resultado = totalVendido - summary.egresosTotales;

  const handleExport = async () => {
    setExporting(true);
    try {
      await descargarResumenPdf({
        titulo: 'Contabilidad — Reventa',
        periodo: `${MESES[month - 1]} ${year}`,
        filename: `contabilidad-reventa-${year}-${String(month).padStart(2, '0')}`,
        kpis: [
          { label: 'Total vendido', value: formatCurrency(totalVendido), tone: 'positive' },
          {
            label: 'Mercadería entregada',
            value: formatCurrency(summary.mercaderiaEntregadaDinero),
            hint: `${formatNumber(summary.mercaderiaEntregadaProductos)} productos`,
          },
          { label: 'Egresos totales', value: formatCurrency(summary.egresosTotales), tone: 'negative' },
          {
            label: 'Resultado (vendido − egresos)',
            value: formatCurrency(resultado),
            tone: resultado >= 0 ? 'positive' : 'negative',
          },
        ],
        secciones: [
          {
            titulo: 'Reventa',
            columns: ['Concepto', 'Dinero'],
            strongRows: [3, 6],
            rows: [
              ['Entregado por cadetes', formatCurrency(summary.totalVendidoCadetesDinero)],
              ['Entregado en local', formatCurrency(summary.totalVendidoLocalDinero)],
              ['Clientes mensuales', formatCurrency(summary.ventasMenusuales)],
              ['Total vendido', formatCurrency(totalVendido)],
              ['Mercadería entregada a Fanzolato', formatCurrency(summary.mercaderiaEntregadaFanzolatoDinero)],
              ['Mercadería entregada a Cantina', formatCurrency(summary.mercaderiaEntregadaCantinaDinero)],
              ['Total mercadería entregada', formatCurrency(summary.mercaderiaEntregadaDinero)],
              [
                `Mercadería devuelta por Fanzolato (${formatPercent(devueltoSobreEntregadoFanzolato)})`,
                formatCurrency(summary.mercaderiaDevueltaFanzolatoDinero),
              ],
            ],
          },
          {
            titulo: 'Egresos',
            columns: ['Concepto', 'Total'],
            emptyLabel: 'Sin egresos en el período.',
            strongRows: [egresosPorConcepto.length],
            rows: [
              ...egresosPorConcepto.map((item) => [item.concepto, formatCurrency(item.total)]),
              ['Egresos totales', formatCurrency(summary.egresosTotales)],
            ],
          },
        ],
      });
    } catch (err) {
      console.error('Error exportando PDF de reventa:', err);
      showToast('No se pudo generar el PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ExportPdfButton onClick={() => void handleExport()} loading={exporting} />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total vendido" value={formatCurrency(totalVendido)} tone="positive" />
        <KpiCard
          label="Mercadería entregada"
          value={formatCurrency(summary.mercaderiaEntregadaDinero)}
          hint={`${formatNumber(summary.mercaderiaEntregadaProductos)} productos`}
        />
        <KpiCard label="Egresos totales" value={formatCurrency(summary.egresosTotales)} tone="negative" />
        <KpiCard
          label="Resultado (vendido − egresos)"
          value={formatCurrency(resultado)}
          tone={resultado >= 0 ? 'positive' : 'negative'}
        />
      </div>

      <section className="space-y-3">
        <ResumenSectionTitle>Reventa</ResumenSectionTitle>
        <ResumenTable
          columns={['Concepto', 'Dinero']}
          rows={[
            { label: 'Entregado por cadetes', value: formatCurrency(summary.totalVendidoCadetesDinero) },
            { label: 'Entregado en local', value: formatCurrency(summary.totalVendidoLocalDinero) },
            { label: 'Clientes mensuales', value: formatCurrency(summary.ventasMenusuales) },
            { label: 'Total vendido', value: formatCurrency(totalVendido), strong: true, tone: 'positive' },
            {
              label: 'Mercadería entregada a Fanzolato',
              value: formatCurrency(summary.mercaderiaEntregadaFanzolatoDinero),
            },
            {
              label: 'Mercadería entregada a Cantina',
              value: formatCurrency(summary.mercaderiaEntregadaCantinaDinero),
            },
            {
              label: 'Total mercadería entregada',
              value: formatCurrency(summary.mercaderiaEntregadaDinero),
              strong: true,
              tone: 'positive',
            },
            {
              label: `Mercadería devuelta por Fanzolato (${formatPercent(devueltoSobreEntregadoFanzolato)})`,
              value: formatCurrency(summary.mercaderiaDevueltaFanzolatoDinero),
            },
          ]}
        />
      </section>

      <section className="space-y-3">
        <ResumenSectionTitle>Egresos</ResumenSectionTitle>
        <ResumenTable
          columns={['Concepto', 'Total']}
          emptyLabel="Sin egresos en el período."
          rows={[
            ...egresosPorConcepto.map((item) => ({
              label: item.concepto,
              value: formatCurrency(item.total),
            })),
            {
              label: 'Egresos totales',
              value: formatCurrency(summary.egresosTotales),
              strong: true,
              tone: 'negative' as const,
            },
          ]}
        />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ResumenSectionTitle>Ventas por producto</ResumenSectionTitle>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
              Desde
            </span>
            <input
              type="date"
              value={productosDesde}
              onChange={(e) => setProductosDesde(e.target.value)}
              className="input-field !h-9 !w-auto !py-1 text-sm"
            />
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
              Hasta
            </span>
            <input
              type="date"
              value={productosHasta}
              onChange={(e) => setProductosHasta(e.target.value)}
              className="input-field !h-9 !w-auto !py-1 text-sm"
            />
          </div>
        </div>
        {productosLoading ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando ventas por producto...</p>
        ) : productosError ? (
          <p className="text-sm text-rose-600 dark:text-rose-400">{productosError}</p>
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
      <ToastContainer />
    </div>
  );
}
