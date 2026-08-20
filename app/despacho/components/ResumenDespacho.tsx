'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Receipt, DollarSign, Ban, TrendingUp } from 'lucide-react';
import { DashboardKpi } from '@/components/DashboardKpi';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatearFechaAR } from '@/lib/fechas';

export interface ResumenDespachoData {
  kpis: {
    facturacion: number;
    iva: number;
    tickets: number;
    anulados: number;
    ticketPromedio: number;
    primerDia: string | null;
    ultimoDia: string | null;
  };
  porDia: { fecha: string; total: number; tickets: number; promedio: number }[];
  porHora: { hora: number; total: number; tickets: number }[];
  porDepartamento: {
    codigo: string;
    descripcion: string;
    total: number;
    unidades: number;
    tickets: number;
  }[];
  porFormaPago: { formaPago: string; total: number; tickets: number }[];
  cierresZ: {
    numeroZ: number;
    fecha: string;
    importeTotal: number;
    comprobantes: number;
    bloqueos: number;
  }[];
  conciliacion: {
    fecha: string;
    cierres: number;
    totalZ: number;
    totalTickets: number;
    diferencia: number;
  }[];
}

const ejeMoneda = (v: number) =>
  v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : `${Math.round(v / 1000)}k`;

function Panel({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
      <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-white">{titulo}</h2>
      {children}
    </div>
  );
}

export default function ResumenDespacho({ datos }: { datos: ResumenDespachoData }) {
  const { kpis } = datos;
  const maxDepto = Math.max(...datos.porDepartamento.map((d) => d.total), 1);
  // La conciliacion va por DIA y no por cierre Z: hay dias con mas de un Z
  // (el equipo se cierra dos veces) y compararlos de a uno marca descuadres
  // que no existen. Solo alertamos por mas de un peso: el redondeo de
  // centavos entre el Z y la suma de tickets no le importa a nadie.
  const conciliacion = datos.conciliacion ?? [];
  const descuadres = conciliacion.filter((d) => Math.abs(d.diferencia) > 1);
  const difPorFecha = new Map(conciliacion.map((d) => [d.fecha, d.diferencia]));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardKpi
          label="FACTURACIÓN"
          value={formatCurrency(kpis.facturacion)}
          meta={`IVA contenido ${formatCurrency(kpis.iva)}`}
          icon={DollarSign}
          accent="emerald"
        />
        <DashboardKpi
          label="COMPROBANTES"
          value={formatNumber(kpis.tickets)}
          meta={
            kpis.primerDia
              ? `del ${formatearFechaAR(kpis.primerDia)} al ${formatearFechaAR(kpis.ultimoDia!)}`
              : 'sin datos del período'
          }
          icon={Receipt}
        />
        <DashboardKpi
          label="TICKET PROMEDIO"
          value={formatCurrency(kpis.ticketPromedio)}
          meta={`${formatNumber(datos.porDia.length)} días con ventas`}
          icon={TrendingUp}
          accent="amber"
        />
        <DashboardKpi
          label="ANULADOS"
          value={formatNumber(kpis.anulados)}
          meta="no suman a la facturación"
          icon={Ban}
          accent={kpis.anulados > 0 ? 'rose' : 'default'}
        />
      </div>

      {descuadres.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <strong>
            Hay {descuadres.length} día(s) que no cuadran contra el cierre Z
          </strong>
          . Suele significar que falta subir la cinta testigo de esos días:{' '}
          {descuadres
            .slice(0, 6)
            .map((d) => `${formatearFechaAR(d.fecha)} (${formatCurrency(d.diferencia)})`)
            .join(', ')}
          {descuadres.length > 6 ? '…' : ''}
        </div>
      )}

      <Panel titulo="Ventas por día">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={datos.porDia} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-zinc-200 dark:stroke-zinc-700" />
            <XAxis
              dataKey="fecha"
              tickFormatter={(f: string) => `${f.slice(8)}/${f.slice(5, 7)}`}
              fontSize={11}
            />
            <YAxis tickFormatter={ejeMoneda} fontSize={11} width={44} />
            <Tooltip
              formatter={(v: number) => formatCurrency(v)}
              labelFormatter={(f: string) => formatearFechaAR(f)}
            />
            <Bar dataKey="total" fill="#c77a1f" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel titulo="Ventas por hora">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={datos.porHora} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                className="stroke-zinc-200 dark:stroke-zinc-700"
              />
              <XAxis dataKey="hora" tickFormatter={(h: number) => `${h}h`} fontSize={11} />
              <YAxis tickFormatter={ejeMoneda} fontSize={11} width={44} />
              <Tooltip
                formatter={(v: number) => formatCurrency(v)}
                labelFormatter={(h: number) => `${h}:00 a ${h}:59`}
              />
              <Bar dataKey="total" radius={[3, 3, 0, 0]}>
                {datos.porHora.map((h) => (
                  <Cell key={h.hora} fill="#c77a1f" />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel titulo="Ventas por departamento">
          {/*
            El controlador fiscal no guarda articulos: la caja carga por
            departamento. Este es todo el detalle de producto que existe.
          */}
          <ul className="space-y-3">
            {datos.porDepartamento.map((d) => (
              <li key={d.codigo}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-zinc-800 dark:text-zinc-100">
                    {d.descripcion}
                  </span>
                  <span className="tabular-nums text-zinc-900 dark:text-white">
                    {formatCurrency(d.total)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${(d.total / maxDepto) * 100}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-dark-text-secondary">
                  {formatNumber(d.tickets)} comprobantes ·{' '}
                  {((d.total / (datos.kpis.facturacion || 1)) * 100).toFixed(1)}% del total
                </p>
              </li>
            ))}
            {datos.porDepartamento.length === 0 && (
              <li className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                Sin movimientos en el período.
              </li>
            )}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel titulo="Formas de pago">
          <ul className="space-y-2 text-sm">
            {datos.porFormaPago.map((f) => (
              <li key={f.formaPago} className="flex items-baseline justify-between gap-2">
                <span className="text-zinc-700 dark:text-zinc-200">{f.formaPago}</span>
                <span className="tabular-nums text-zinc-900 dark:text-white">
                  {formatCurrency(f.total)}{' '}
                  <span className="text-xs text-zinc-500">({formatNumber(f.tickets)})</span>
                </span>
              </li>
            ))}
            {datos.porFormaPago.length === 0 && (
              <li className="text-zinc-500 dark:text-dark-text-secondary">Sin datos.</li>
            )}
          </ul>
        </Panel>

        <Panel titulo="Cierres Z">
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-xs uppercase tracking-wide text-zinc-500 dark:bg-dark-card dark:text-dark-text-secondary">
                <tr>
                  <th className="py-1">Z</th>
                  <th className="py-1">Fecha</th>
                  <th className="py-1 text-right">Total</th>
                  <th className="py-1 text-right">Dif. del día</th>
                </tr>
              </thead>
              <tbody>
                {datos.cierresZ.map((z) => {
                  // La diferencia es del DIA: dos Z del mismo dia la comparten.
                  const diferencia = difPorFecha.get(z.fecha) ?? 0;
                  const descuadra = Math.abs(diferencia) > 1;
                  return (
                    <tr key={z.numeroZ} className="border-t border-zinc-100 dark:border-dark-border">
                      <td className="py-1 tabular-nums">{z.numeroZ}</td>
                      <td className="py-1 tabular-nums">{formatearFechaAR(z.fecha)}</td>
                      <td className="py-1 text-right tabular-nums">
                        {formatCurrency(z.importeTotal)}
                      </td>
                      <td
                        className={`py-1 text-right tabular-nums ${
                          descuadra ? 'font-semibold text-amber-600' : 'text-zinc-400'
                        }`}
                      >
                        {descuadra ? formatCurrency(diferencia) : '—'}
                      </td>
                    </tr>
                  );
                })}
                {datos.cierresZ.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-3 text-center text-zinc-500 dark:text-dark-text-secondary"
                    >
                      Subí el archivo de auditoría para controlar los cierres Z.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
