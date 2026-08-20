'use client';

import { useMemo, useState } from 'react';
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
import { Receipt, DollarSign, Ban, TrendingUp, TriangleAlert } from 'lucide-react';
import { DashboardKpi } from '@/components/DashboardKpi';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatearFechaAR } from '@/lib/fechas';
import { ListaProporcion, Panel, Reveal, SinDatos } from './ui';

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

/*
  Los ejes y la grilla se dibujan al borde de lo visible: en un grafico de
  barras el dato es la barra, y toda tinta que no sea la barra compite con
  ella. Solo quedan las lineas horizontales, que son las unicas que se usan
  para estimar una altura.
*/
const COLOR_TICK = 'rgb(161 161 170)';
const ALTO_GRAFICO = 232;

type FilaDia = ResumenDespachoData['porDia'][number];
type FilaHora = ResumenDespachoData['porHora'][number];

/** Tooltip propio: el de recharts trae fondo blanco duro y no conoce el modo oscuro. */
function TooltipCinta<T>({
  active,
  payload,
  titulo,
  detalle,
}: {
  active?: boolean;
  payload?: { payload: T }[];
  titulo: (fila: T) => string;
  detalle: (fila: T) => string;
}) {
  if (!active || !payload?.length) return null;
  const fila = payload[0].payload;
  return (
    <div className="rounded-lg border border-zinc-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur dark:border-dark-border dark:bg-dark-card/95">
      <p className="text-xs font-medium text-zinc-500 dark:text-dark-text-secondary">
        {titulo(fila)}
      </p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-900 dark:text-white">
        {detalle(fila)}
      </p>
    </div>
  );
}

export default function ResumenDespacho({ datos }: { datos: ResumenDespachoData }) {
  const { kpis } = datos;
  const [verTodosLosZ, setVerTodosLosZ] = useState(false);

  const maxDepto = Math.max(...datos.porDepartamento.map((d) => d.total), 1);
  const totalPagos = datos.porFormaPago.reduce((suma, f) => suma + f.total, 0) || 1;

  /*
    La hora pico es el unico dato accionable del grafico por hora: cuando hay
    que tener gente en el mostrador. Se marca con el naranja lleno y el resto
    queda apagado, en vez de pintar 14 barras iguales que hay que comparar a ojo.
  */
  const horaPico = useMemo(() => {
    if (datos.porHora.length === 0) return null;
    return datos.porHora.reduce((pico, h) => (h.total > pico.total ? h : pico)).hora;
  }, [datos.porHora]);

  // La conciliacion va por DIA y no por cierre Z: hay dias con mas de un Z
  // (el equipo se cierra dos veces) y compararlos de a uno marca descuadres
  // que no existen. Solo alertamos por mas de un peso: el redondeo de
  // centavos entre el Z y la suma de tickets no le importa a nadie.
  const conciliacion = datos.conciliacion ?? [];
  const descuadres = conciliacion.filter((d) => Math.abs(d.diferencia) > 1);
  const difPorFecha = new Map(conciliacion.map((d) => [d.fecha, d.diferencia]));

  const cierres = verTodosLosZ ? datos.cierresZ : datos.cierresZ.slice(0, 10);
  // `cantidadBloqueos` es un campo fiscal: cuantas veces se bloqueo el equipo
  // dentro de ese Z. Lo normal es cero, asi que la columna solo aparece cuando
  // hay algo para mirar.
  const hayBloqueos = datos.cierresZ.some((z) => z.bloqueos > 0);

  return (
    <div className="space-y-4">
      {/* CUÁNTO: el titular del período. */}
      <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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

      {/*
        La advertencia va arriba de todo y no adentro de "Cierres Z": si falta
        cinta testigo, TODOS los numeros de la pantalla estan cortos. Es una
        aclaracion sobre el período entero, no un detalle del bloque fiscal.
      */}
      {descuadres.length > 0 && (
        <Reveal paso={4}>
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <TriangleAlert className="mt-px h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {descuadres.length === 1
                  ? 'Hay un día que no cuadra contra el cierre Z'
                  : `Hay ${descuadres.length} días que no cuadran contra el cierre Z`}
              </p>
              <p className="mt-0.5 text-amber-800/90 dark:text-amber-200/80">
                Suele significar que falta subir la cinta testigo de esos días:{' '}
                {descuadres
                  .slice(0, 6)
                  .map((d) => `${formatearFechaAR(d.fecha)} (${formatCurrency(d.diferencia)})`)
                  .join(', ')}
                {descuadres.length > 6 ? '…' : ''}
              </p>
            </div>
          </div>
        </Reveal>
      )}

      {/*
        CUÁNDO se vendió. Los dos gráficos de tiempo van juntos y en la misma
        fila: uno es el mes y el otro el día tipo, y se leen de corrido. El del
        mes manda, así que se lleva dos tercios del ancho.
      */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Reveal paso={5} className="lg:col-span-2">
          <Panel
            titulo="Ventas por día"
            meta={`${formatNumber(datos.porDia.length)} días · ${formatCurrency(kpis.facturacion)}`}
          >
            <ResponsiveContainer width="100%" height={ALTO_GRAFICO}>
              <BarChart data={datos.porDia} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="despachoDia" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c77a1f" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#c77a1f" stopOpacity={0.55} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  className="text-zinc-400"
                />
                <XAxis
                  dataKey="fecha"
                  tickFormatter={(f: string) => `${f.slice(8)}/${f.slice(5, 7)}`}
                  tick={{ fontSize: 11, fill: COLOR_TICK }}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={12}
                />
                <YAxis
                  tickFormatter={ejeMoneda}
                  tick={{ fontSize: 11, fill: COLOR_TICK }}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  cursor={{ fill: 'currentColor', fillOpacity: 0.05 }}
                  content={
                    <TooltipCinta<FilaDia>
                      titulo={(f) => formatearFechaAR(f.fecha)}
                      detalle={(f) =>
                        `${formatCurrency(f.total)} · ${formatNumber(f.tickets)} comprobantes`
                      }
                    />
                  }
                />
                <Bar
                  dataKey="total"
                  fill="url(#despachoDia)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={38}
                  animationDuration={480}
                  animationEasing="ease-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </Panel>
        </Reveal>

        <Reveal paso={6}>
          <Panel
            titulo="Ventas por hora"
            meta={horaPico !== null ? `pico ${horaPico}:00` : undefined}
          >
            <ResponsiveContainer width="100%" height={ALTO_GRAFICO}>
              <BarChart data={datos.porHora} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  className="text-zinc-400"
                />
                <XAxis
                  dataKey="hora"
                  tickFormatter={(h: number) => `${h}`}
                  tick={{ fontSize: 11, fill: COLOR_TICK }}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  interval="preserveStartEnd"
                  minTickGap={4}
                />
                <YAxis
                  tickFormatter={ejeMoneda}
                  tick={{ fontSize: 11, fill: COLOR_TICK }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
                <Tooltip
                  cursor={{ fill: 'currentColor', fillOpacity: 0.05 }}
                  content={
                    <TooltipCinta<FilaHora>
                      titulo={(h) => `${h.hora}:00 a ${h.hora}:59`}
                      detalle={(h) =>
                        `${formatCurrency(h.total)} · ${formatNumber(h.tickets)} comprobantes`
                      }
                    />
                  }
                />
                <Bar
                  dataKey="total"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={20}
                  animationDuration={480}
                  animationEasing="ease-out"
                >
                  {datos.porHora.map((h) => (
                    <Cell
                      key={h.hora}
                      fill="#c77a1f"
                      fillOpacity={horaPico === null || h.hora === horaPico ? 1 : 0.35}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Panel>
        </Reveal>
      </div>

      {/*
        CÓMO se compone. Las dos listas de participación van pegadas y con la
        misma pieza: son la misma pregunta cortada por dos criterios. Antes una
        estaba al lado de un gráfico y la otra abajo, y no se leían como pares.
      */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal paso={7}>
          <Panel titulo="Ventas por departamento" meta={`${datos.porDepartamento.length} rubros`}>
            {/*
              El controlador fiscal no guarda articulos: la caja carga por
              departamento. Este es todo el detalle de producto que existe.
            */}
            <ListaProporcion
              numerada
              vacio="Sin movimientos en el período."
              filas={datos.porDepartamento.map((d) => ({
                clave: d.codigo,
                etiqueta: d.descripcion,
                valor: formatCurrency(d.total),
                detalle: `${formatNumber(d.tickets)} comprobantes`,
                porcentaje: (d.total / (datos.kpis.facturacion || 1)) * 100,
                // La barra compara contra el rubro mas grande y el numero
                // contra la facturacion: la barra sirve para comparar filas
                // entre si, el porcentaje para dimensionar sobre el total.
                escala: (d.total / maxDepto) * 100,
              }))}
            />
          </Panel>
        </Reveal>

        <Reveal paso={8}>
          <Panel titulo="Formas de pago" meta={formatCurrency(totalPagos)}>
            <ListaProporcion
              vacio="Sin datos."
              filas={datos.porFormaPago.map((f) => ({
                clave: f.formaPago,
                etiqueta: f.formaPago,
                valor: formatCurrency(f.total),
                detalle: `${formatNumber(f.tickets)} comprobantes`,
                porcentaje: (f.total / totalPagos) * 100,
              }))}
            />
          </Panel>
        </Reveal>
      </div>

      {/* El control fiscal cierra la pantalla: es lo que se mira último. */}
      <Reveal paso={9}>
        <Panel
          titulo="Cierres Z"
          meta={
            datos.cierresZ.length > 0
              ? `${formatNumber(datos.cierresZ.length)} cierres en el período`
              : undefined
          }
        >
          {datos.cierresZ.length === 0 ? (
            <SinDatos>Subí el archivo de auditoría para controlar los cierres Z.</SinDatos>
          ) : (
            <>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    <th className="pb-2 font-medium">Z</th>
                    <th className="pb-2 font-medium">Fecha</th>
                    <th className="pb-2 text-right font-medium">Comprobantes</th>
                    {hayBloqueos && <th className="pb-2 text-right font-medium">Bloqueos</th>}
                    <th className="pb-2 text-right font-medium">Total</th>
                    <th className="pb-2 text-right font-medium">Dif. del día</th>
                  </tr>
                </thead>
                <tbody className="stagger-filas">
                  {cierres.map((z) => {
                    // La diferencia es del DIA: dos Z del mismo dia la comparten.
                    const diferencia = difPorFecha.get(z.fecha) ?? 0;
                    const descuadra = Math.abs(diferencia) > 1;
                    return (
                      <tr
                        key={z.numeroZ}
                        className="border-t border-zinc-100 transition-colors hover:bg-zinc-50/70 dark:border-white/5 dark:hover:bg-white/3"
                      >
                        <td className="py-2 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                          {z.numeroZ}
                        </td>
                        <td className="py-2 tabular-nums text-zinc-700 dark:text-zinc-200">
                          {formatearFechaAR(z.fecha)}
                        </td>
                        <td className="py-2 text-right tabular-nums text-zinc-500 dark:text-dark-text-secondary">
                          {formatNumber(z.comprobantes)}
                        </td>
                        {hayBloqueos && (
                          <td className="py-2 text-right tabular-nums">
                            {z.bloqueos > 0 ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                {formatNumber(z.bloqueos)}
                              </span>
                            ) : (
                              <span className="text-zinc-300 dark:text-zinc-600">—</span>
                            )}
                          </td>
                        )}
                        <td className="py-2 text-right tabular-nums text-zinc-900 dark:text-white">
                          {formatCurrency(z.importeTotal)}
                        </td>
                        <td
                          className={`py-2 text-right tabular-nums ${
                            descuadra
                              ? 'font-semibold text-amber-600 dark:text-amber-400'
                              : 'text-zinc-300 dark:text-zinc-600'
                          }`}
                        >
                          {descuadra ? formatCurrency(diferencia) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/*
                Ver 40 cierres de corrido no le sirve a nadie: se entra a
                mirar los ultimos y, si hace falta, se despliega el resto.
              */}
              {datos.cierresZ.length > 10 && (
                <button
                  type="button"
                  onClick={() => setVerTodosLosZ((v) => !v)}
                  className="mt-3 w-full rounded-lg border border-zinc-200 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:border-brand/40 hover:text-brand dark:border-dark-border dark:text-dark-text-secondary"
                >
                  {verTodosLosZ
                    ? 'Ver menos'
                    : `Ver los ${formatNumber(datos.cierresZ.length)} cierres del período`}
                </button>
              )}
            </>
          )}
        </Panel>
      </Reveal>
    </div>
  );
}
