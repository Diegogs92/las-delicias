'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Store, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import SkeletonLoader from '@/components/SkeletonLoader';
import { formatearFechaAR } from '@/lib/fechas';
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

function aIso(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(
    fecha.getDate()
  ).padStart(2, '0')}`;
}

function mes(desplazamiento: number): { desde: string; hasta: string } {
  const hoy = new Date();
  const primero = new Date(hoy.getFullYear(), hoy.getMonth() + desplazamiento, 1);
  const ultimo = new Date(hoy.getFullYear(), hoy.getMonth() + desplazamiento + 1, 0);
  return { desde: aIso(primero), hasta: aIso(ultimo) };
}

export default function DespachoPage() {
  const { isAdmin, isDeveloper, isLoading: cargandoAuth, username } = useAuth();

  // Arranca en el mes corriente solo hasta que se sabe qué hay cargado.
  const mesActual = useMemo(() => mes(0), []);
  const [desde, setDesde] = useState(mesActual.desde);
  const [hasta, setHasta] = useState(mesActual.hasta);
  const [disponible, setDisponible] = useState<{ desde: string; hasta: string } | null>(null);

  const [datos, setDatos] = useState<ResumenDespachoData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /*
    Al entrar, la pantalla se para sobre TODO lo importado y no sobre el mes
    corriente. Abrir Despacho y leer "no hay operaciones" porque el filtro cayó
    en un mes sin datos hace pensar que la importación falló.
  */
  useEffect(() => {
    let vigente = true;
    fetch('/api/despacho/periodo')
      .then((r) => r.json())
      .then((r) => {
        if (!vigente || !r.ok || !r.periodo?.desde) return;
        setDisponible(r.periodo);
        setDesde(r.periodo.desde);
        setHasta(r.periodo.hasta);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch(`/api/despacho/resumen?desde=${desde}&hasta=${hasta}`).then(
        (r) => r.json()
      );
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

  const aplicar = (rango: { desde: string; hasta: string }) => {
    setDesde(rango.desde);
    setHasta(rango.hasta);
  };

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

  const esTodo = Boolean(disponible && desde === disponible.desde && hasta === disponible.hasta);
  const claseAtajo = (activo: boolean) =>
    `h-9 rounded-md border px-3 text-sm transition-colors ${
      activo
        ? 'border-brand bg-brand/10 font-medium text-brand'
        : 'border-zinc-300 text-zinc-600 hover:border-brand hover:text-brand dark:border-dark-border dark:text-dark-text-secondary'
    }`;
  const claseFecha =
    'h-9 rounded-md border border-zinc-300 bg-white px-2 text-sm dark:border-dark-border dark:bg-dark-card dark:text-white';

  return (
    <div className="app-module module-despacho mx-auto max-w-screen-2xl space-y-6">
      <header className="module-hero flex flex-wrap items-start justify-between gap-3">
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
          {disponible && (
            <>
              <button type="button" onClick={() => aplicar(disponible)} className={claseAtajo(esTodo)}>
                Todo
              </button>
              <button type="button" onClick={() => aplicar(mes(0))} className={claseAtajo(false)}>
                Este mes
              </button>
              <button type="button" onClick={() => aplicar(mes(-1))} className={claseAtajo(false)}>
                Mes anterior
              </button>
              <span className="mx-1 h-6 w-px bg-zinc-300 dark:bg-dark-border" />
            </>
          )}

          <input
            type="date"
            value={desde}
            max={hasta}
            onChange={(e) => setDesde(e.target.value)}
            className={claseFecha}
          />
          <span className="text-sm text-zinc-500">a</span>
          <input
            type="date"
            value={hasta}
            min={desde}
            onChange={(e) => setHasta(e.target.value)}
            className={claseFecha}
          />
          <button
            type="button"
            onClick={() => void cargar()}
            className="module-tab inline-flex h-9 items-center gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </header>

      {disponible && (
        <p className="-mt-3 text-xs text-zinc-500 dark:text-dark-text-secondary">
          Hay comprobantes cargados del {formatearFechaAR(disponible.desde)} al{' '}
          {formatearFechaAR(disponible.hasta)}.
        </p>
      )}

      <ImportadorPem
        usuario={username}
        onImportado={(periodo) => {
          // Después de importar, pararse sobre el período del archivo y volver
          // a preguntar qué rango hay cargado: recién entró data nueva.
          fetch('/api/despacho/periodo')
            .then((r) => r.json())
            .then((r) => {
              if (r.ok && r.periodo?.desde) setDisponible(r.periodo);
            })
            .catch(() => {});

          if (periodo) aplicar(periodo);
          else void cargar();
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
            No hay operaciones entre el {formatearFechaAR(desde)} y el {formatearFechaAR(hasta)}.
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-dark-text-secondary">
            {disponible
              ? 'Probá con “Todo” para ver el período completo que está cargado.'
              : 'Subí la cinta testigo del mes desde el pendrive de la registradora.'}
          </p>
        </div>
      )}
    </div>
  );
}
