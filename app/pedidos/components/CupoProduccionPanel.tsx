'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  CAPACIDAD_PRODUCCION,
  FRANJAS_CUPO,
  consultarDisponibilidad,
  formatFechaLargaEs,
  type CupoFranja,
  type DisponibilidadCupo,
  type FranjaCupo,
} from '@/lib/capacidad';

const FECHAS_CON_CUPO = Object.keys(CAPACIDAD_PRODUCCION).sort();
const REFRESCO_MS = 60_000;

const ETIQUETA_FRANJA: Record<FranjaCupo, string> = {
  manana: 'Mañana',
  tarde: 'Tarde',
};

const miles = (n: number) => n.toLocaleString('es-AR');

type EstadoDia = { disponibilidad: DisponibilidadCupo } | { error: true } | null;

function colorBarra(porcentaje: number) {
  if (porcentaje >= 100) return 'bg-red-500';
  if (porcentaje >= 85) return 'bg-amber-500';
  return 'bg-emerald-500';
}

function Barra({ etiqueta, cupo }: { etiqueta: string; cupo: CupoFranja }) {
  const porcentaje = cupo.capacidad > 0 ? Math.min(100, Math.round((cupo.usadas / cupo.capacidad) * 100)) : 0;
  const agotada = cupo.restantes <= 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-1.5 whitespace-nowrap text-[11px] 2xl:text-xs">
        <span className="font-medium text-zinc-700 dark:text-zinc-200">
          {etiqueta}{' '}
          <span className="tabular-nums font-normal text-zinc-500 dark:text-zinc-400">
            {miles(cupo.usadas)}/{miles(cupo.capacidad)}
          </span>
        </span>
        <span className={`tabular-nums font-medium ${agotada ? 'text-red-600 dark:text-red-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
          {agotada ? 'Agotada' : `quedan ${miles(cupo.restantes)}`}
        </span>
      </div>
      <div
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
        role="progressbar"
        aria-label={`Cupo ${etiqueta}`}
        aria-valuemin={0}
        aria-valuemax={cupo.capacidad}
        aria-valuenow={Math.min(cupo.usadas, cupo.capacidad)}
      >
        {/* Se anima la escala y no el ancho: el compositor la resuelve sin recalcular layout. */}
        <div
          className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-(--ease-standard) ${colorBarra(porcentaje)}`}
          style={{ transform: `scaleX(${porcentaje / 100})` }}
        />
      </div>
    </div>
  );
}

function TarjetaDia({ fecha, estado, plano = false }: { fecha: string; estado: EstadoDia; plano?: boolean }) {
  const titulo = formatFechaLargaEs(fecha);
  return (
    <div className={plano ? 'py-2.5' : 'module-kpi px-3.5 py-3'}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium capitalize text-zinc-500 dark:text-zinc-400">{titulo}</p>
        {estado && !('error' in estado) && (
          <p className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
            {miles(estado.disponibilidad.usadas)}
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400"> / {miles(estado.disponibilidad.capacidad)}</span>
          </p>
        )}
      </div>
      {estado === null ? (
        <div className="mt-2 animate-pulse space-y-3" aria-label="Cargando cupo">
          <div className="h-6 w-24 rounded-md bg-zinc-100 dark:bg-zinc-800" />
          <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800" />
          <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800" />
        </div>
      ) : 'error' in estado ? (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">No se pudo calcular el cupo.</p>
      ) : (
        <>
          <div className="mt-2 space-y-2">
            {FRANJAS_CUPO.map((franja) => (
              <Barra key={franja} etiqueta={ETIQUETA_FRANJA[franja]} cupo={estado.disponibilidad.franjas[franja]} />
            ))}
          </div>
          {estado.disponibilidad.sinHorario > 0 && (
            <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              {miles(estado.disponibilidad.sinHorario)} sin horario (cuentan en las dos franjas).
            </p>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Cupo de producción de las fechas de fiestas: total del día y cada franja
 * (mañana = turnos 9 y 12 hs, tarde = 18 hs). Cuenta pedidos del local y
 * Sanguchitos online.
 */
export default function CupoProduccionPanel({ vertical = false }: { vertical?: boolean }) {
  const [estados, setEstados] = useState<Record<string, EstadoDia>>({});
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async (signal?: AbortSignal) => {
    setCargando(true);
    const resultados = await Promise.all(
      FECHAS_CON_CUPO.map(async (fecha): Promise<[string, EstadoDia]> => {
        try {
          return [fecha, { disponibilidad: await consultarDisponibilidad(fecha, signal) }];
        } catch (error) {
          if (signal?.aborted) throw error;
          console.error('Error consultando el cupo de producción', fecha, error);
          return [fecha, { error: true }];
        }
      })
    ).catch(() => null);
    if (signal?.aborted || !resultados) return;
    setEstados(Object.fromEntries(resultados));
    setCargando(false);
  }, []);

  useEffect(() => {
    const control = new AbortController();
    void cargar(control.signal);
    const intervalo = setInterval(() => void cargar(control.signal), REFRESCO_MS);
    return () => {
      control.abort();
      clearInterval(intervalo);
    };
  }, [cargar]);

  return (
    <section aria-label="Cupo de producción">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Cupo de producción</h2>
        <button
          type="button"
          onClick={() => void cargar()}
          disabled={cargando}
          className="btn-ghost btn-xs inline-flex items-center gap-1.5"
          aria-label="Actualizar cupo"
          title="Actualizar cupo"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
          {!vertical && 'Actualizar'}
        </button>
      </div>
      {/* En columna lateral: los días van uno debajo del otro dentro de una
          sola tarjeta, separados por una línea, para no apilar cuatro cajas. */}
      <div
        className={
          vertical
            ? 'card divide-y divide-zinc-100 px-3.5! py-1! dark:divide-zinc-800'
            : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4'
        }
      >
        {FECHAS_CON_CUPO.map((fecha) => (
          <TarjetaDia key={fecha} fecha={fecha} estado={estados[fecha] ?? null} plano={vertical} />
        ))}
      </div>
    </section>
  );
}
