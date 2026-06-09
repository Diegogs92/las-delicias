'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCurrency, formatNumber } from '@/lib/format';
import {
  buildReventaResumen,
  getMonthRange,
  type ReventaResumenResult,
} from '@/lib/reventa/resumen';
import { KpiCard, ResumenTable, ResumenSectionTitle } from './ResumenUI';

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

  useEffect(() => {
    void cargar();
  }, [cargar]);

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

  return (
    <div className="space-y-6">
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
    </div>
  );
}
