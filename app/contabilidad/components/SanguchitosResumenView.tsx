'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { getMonthRange } from '@/lib/reventa/resumen';
import { buildSanguchitosResumen, type SanguchitosResumen } from '@/lib/estadisticas/sanguchitosResumen';
import { descargarResumenPdf } from '@/lib/contabilidad/descargarResumenPdf';
import { useToast } from '@/hooks/useToast';
import { ExportPdfButton, KpiCard, MESES, ResumenTable, ResumenSectionTitle } from './ResumenUI';

export default function SanguchitosResumenView({ year, month }: { year: number; month: number }) {
  const [data, setData] = useState<SanguchitosResumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { showToast, ToastContainer } = useToast();

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = getMonthRange(year, month);
      const result = await buildSanguchitosResumen(from, to);
      setData(result);
    } catch (err) {
      console.error('Error cargando resumen de sanguchitos:', err);
      setError('No se pudo cargar el resumen de sanguchitos.');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (loading) {
    return <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando resumen de sanguchitos...</p>;
  }
  if (error) {
    return <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>;
  }
  if (!data) return null;

  const handleExport = async () => {
    setExporting(true);
    try {
      await descargarResumenPdf({
        titulo: 'Contabilidad — Sanguchitos',
        periodo: `${MESES[month - 1]} ${year}`,
        filename: `contabilidad-sanguchitos-${year}-${String(month).padStart(2, '0')}`,
        kpis: [
          { label: 'Pedidos', value: formatNumber(data.totalPedidos), hint: `${formatNumber(data.clientesUnicos)} clientes` },
          { label: 'Ingresos', value: formatCurrency(data.totalIngresos), tone: 'positive' },
          {
            label: 'Productos',
            value: formatNumber(data.totalSandwiches),
            hint: `Promedio: ${formatNumber(Math.round(data.promedioProductos))} por pedido`,
          },
          { label: 'Ticket promedio', value: formatCurrency(data.ticketPromedio), hint: `Pagados: ${formatNumber(data.pedidosPagados)}` },
          { label: 'Ingreso por producto', value: formatCurrency(data.ingresoPorProducto) },
          { label: 'Pedidos señados', value: formatNumber(data.pedidosSenados) },
        ],
        secciones: [
          {
            titulo: 'Top productos',
            columns: ['Producto', 'Cantidad'],
            rows: data.topProductos.map((item) => [item.nombre, formatNumber(item.cantidad)]),
          },
          {
            titulo: 'Pedidos por cliente',
            columns: ['Cliente', 'Pedidos'],
            rows: data.topClientes.map((item) => [item.nombre, formatNumber(item.cantidad)]),
          },
          {
            titulo: 'Pedidos por estado',
            columns: ['Estado', 'Cantidad'],
            rows: data.estados.map((item) => [item.estado, formatNumber(item.cantidad)]),
          },
        ],
      });
    } catch (err) {
      console.error('Error exportando PDF de sanguchitos:', err);
      showToast('No se pudo generar el PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <ExportPdfButton onClick={() => void handleExport()} loading={exporting} />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard label="Pedidos" value={formatNumber(data.totalPedidos)} hint={`${formatNumber(data.clientesUnicos)} clientes`} />
        <KpiCard label="Ingresos" value={formatCurrency(data.totalIngresos)} tone="positive" />
        <KpiCard
          label="Productos"
          value={formatNumber(data.totalSandwiches)}
          hint={`Promedio: ${formatNumber(Math.round(data.promedioProductos))} por pedido`}
        />
        <KpiCard
          label="Ticket promedio"
          value={formatCurrency(data.ticketPromedio)}
          hint={`Pagados: ${formatNumber(data.pedidosPagados)}`}
        />
        <KpiCard label="Ingreso por producto" value={formatCurrency(data.ingresoPorProducto)} />
        <KpiCard label="Pedidos señados" value={formatNumber(data.pedidosSenados)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <ResumenSectionTitle>Top productos</ResumenSectionTitle>
          <ResumenTable
            columns={['Producto', 'Cantidad']}
            rows={data.topProductos.map((item) => ({ label: item.nombre, value: formatNumber(item.cantidad) }))}
          />
        </section>
        <section className="space-y-3">
          <ResumenSectionTitle>Pedidos por cliente</ResumenSectionTitle>
          <ResumenTable
            columns={['Cliente', 'Pedidos']}
            rows={data.topClientes.map((item) => ({ label: item.nombre, value: formatNumber(item.cantidad) }))}
          />
        </section>
      </div>

      <section className="space-y-3">
        <ResumenSectionTitle>Pedidos por estado</ResumenSectionTitle>
        <ResumenTable
          columns={['Estado', 'Cantidad']}
          rows={data.estados.map((item) => ({ label: item.estado, value: formatNumber(item.cantidad) }))}
        />
      </section>
      <ToastContainer />
    </div>
  );
}
