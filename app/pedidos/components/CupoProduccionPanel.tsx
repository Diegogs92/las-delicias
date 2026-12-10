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
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{etiqueta}</span>
        <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
          {miles(cupo.usadas)} / {miles(cupo.capacidad)}
        </span>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700"
        role="progressbar"
        aria-label={`Cupo ${etiqueta}`}
        aria-valuemin={0}
        aria-valuemax={cupo.capacidad}
        aria-valuenow={Math.min(cupo.usadas, cupo.capacidad)}
      >
        <div className={`h-full rounded-full transition-all ${colorBarra(porcentaje)}`} style={{ width: `${porcentaje}%` }} />
      </div>
      <p className={`mt-1 text-[11px] font-medium ${agotada ? 'text-red-600 dark:text-red-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
        {agotada ? 'Agotada' : `Quedan ${miles(cupo.restantes)}`}
      </p>
    </div>
  );
}

function TarjetaDia({ fecha, estado }: { fecha: string; estado: EstadoDia }) {
  const titulo = formatFechaLargaEs(fecha);
  return (
    <div className="card-raise rounded-md border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-xs font-semibold capitalize text-zinc-700 dark:text-zinc-200">{titulo}</p>
      {estado === null ? (
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Cargando…</p>
      ) : 'error' in estado ? (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">No se pudo calcular el cupo.</p>
      ) : (
        <>
          <p className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
            {miles(estado.disponibilidad.usadas)}
            <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
              {' '}
              / {miles(estado.disponibilidad.capacidad)}
            </span>
          </p>
          <div className="mt-3 space-y-3">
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
export default function CupoProduccionPanel() {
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
          className="btn-secondary btn-sm inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {FECHAS_CON_CUPO.map((fecha) => (
          <TarjetaDia key={fecha} fecha={fecha} estado={estados[fecha] ?? null} />
        ))}
      </div>
    </section>
  );
}
