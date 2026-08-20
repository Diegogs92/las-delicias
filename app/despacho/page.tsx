'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Store, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import SkeletonLoader from '@/components/SkeletonLoader';
import ImportadorPem from './components/ImportadorPem';
import ResumenDespacho, { type ResumenDespachoData } from './components/ResumenDespacho';
import OperacionesDespacho from './components/OperacionesDespacho';

/**
 * Despacho: las operaciones que registró el controlador fiscal del mostrador.
 *
 * Los datos entran importando los .PEM que emite el equipo (cinta testigo y
 * auditoría). Son reportes por período cerrado: esto no es tiempo real ni
 * pretende serlo.
 */

function primerDiaDelMes(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-01`;
}

function ultimoDiaDelMes(fecha: Date): string {
  const ultimo = new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0);
  return `${ultimo.getFullYear()}-${String(ultimo.getMonth() + 1).padStart(2, '0')}-${String(
    ultimo.getDate()
  ).padStart(2, '0')}`;
}

export default function DespachoPage() {
  const { isAdmin, isDeveloper, isLoading: cargandoAuth, username } = useAuth();
  const hoy = useMemo(() => new Date(), []);

  const [desde, setDesde] = useState(() => primerDiaDelMes(hoy));
  const [hasta, setHasta] = useState(() => ultimoDiaDelMes(hoy));
  const [datos, setDatos] = useState<ResumenDespachoData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch(
        `/api/despacho/resumen?desde=${desde}&hasta=${hasta}`
      ).then((r) => r.json());

      if (!respuesta.ok) throw new Error(respuesta.error ?? 'No se pudo cargar el resumen.');
      setDatos(respuesta.resumen as ResumenDespachoData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el resumen.');
    } finally {
      setCargando(false);
    }
  }, [desde, hasta]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (cargandoAuth) return <SkeletonLoader />;

  if (!isAdmin && !isDeveloper) {
    return (
      <div className="app-module mx-auto max-w-screen-2xl">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white">Acceso restringido</h1>
        <p className="mt-2 text-sm text-zinc-500 dark:text-dark-text-secondary">
          Despacho muestra la facturación fiscal del mostrador. Solo lo ven administradores.
        </p>
      </div>
    );
  }

  return (
    <div className="app-module module-despacho mx-auto max-w-screen-2xl space-y-6">
      <header className="module-hero flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-zinc-900 dark:text-zinc-50 sm:text-xl">
            <Store className="h-5 w-5 text-brand" />
            Despacho
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Operaciones registradas por el controlador fiscal del mostrador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className="h-10 rounded-md border border-zinc-300 bg-white px-2 text-sm dark:border-dark-border dark:bg-dark-card dark:text-white"
          />
          <span className="text-sm text-zinc-500">a</span>
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className="h-10 rounded-md border border-zinc-300 bg-white px-2 text-sm dark:border-dark-border dark:bg-dark-card dark:text-white"
          />
          <button
            type="button"
            onClick={() => void cargar()}
            className="module-tab inline-flex h-10 items-center gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </header>

      <ImportadorPem
        usuario={username}
        onImportado={(periodo) => {
          // Saltar al periodo del archivo recien importado. Sin esto el filtro
          // se queda en el mes actual y la pantalla dice "no hay operaciones"
          // justo despues de una importacion exitosa: parece que fallo.
          if (periodo) {
            setDesde(periodo.desde);
            setHasta(periodo.hasta);
          } else {
            void cargar();
          }
        }}
      />

      {error && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {cargando && !datos ? (
        <SkeletonLoader />
      ) : datos && datos.kpis.tickets > 0 ? (
        <>
          <ResumenDespacho datos={datos} />
          <OperacionesDespacho desde={desde} hasta={hasta} />
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center dark:border-dark-border">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            No hay operaciones cargadas en este período.
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-dark-text-secondary">
            Subí la cinta testigo del mes desde el pendrive de la registradora.
          </p>
        </div>
      )}
    </div>
  );
}
