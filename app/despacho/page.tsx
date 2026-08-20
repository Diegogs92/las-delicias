'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Store, RefreshCw, FileUp, X, AlertCircle, CalendarX2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import SkeletonLoader from '@/components/SkeletonLoader';
import { formatearFechaAR } from '@/lib/fechas';
import ImportadorPem from './components/ImportadorPem';
import ResumenDespacho, { type ResumenDespachoData } from './components/ResumenDespacho';
import OperacionesDespacho from './components/OperacionesDespacho';
import { Reveal } from './components/ui';

/**
 * Despacho: las operaciones que registró el controlador fiscal del mostrador.
 *
 * Los datos entran importando los .PEM que emite el equipo (cinta testigo y
 * auditoría). Son reportes por período cerrado: esto no es tiempo real ni
 * pretende serlo.
 *
 * La pantalla se lee de arriba hacia abajo en un orden fijo: qué período estoy
 * mirando → cuánto se facturó → cómo se compone → comprobante por comprobante.
 * El importador NO participa de esa lectura, así que vive plegado detrás de un
 * botón: se usa una vez por mes y no puede competir con los números.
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
  const [importador, setImportador] = useState(false);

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

  /*
    Los atajos se marcan comparando el rango real y no recordando cuál se tocó
    último: mover una fecha a mano tiene que apagar el atajo, porque ya no es
    ese período.
  */
  const rangoActivo = (rango: { desde: string; hasta: string }) =>
    desde === rango.desde && hasta === rango.hasta;

  const atajos = disponible
    ? [
        { etiqueta: 'Todo', rango: disponible },
        { etiqueta: 'Este mes', rango: mes(0) },
        { etiqueta: 'Mes anterior', rango: mes(-1) },
      ]
    : [];
  const hayAtajoActivo = atajos.some((a) => rangoActivo(a.rango));

  const claseFecha =
    'h-8 border-0 bg-transparent px-1 text-sm tabular-nums text-zinc-700 outline-none focus:ring-0 dark:text-zinc-100';

  return (
    <div className="app-module module-despacho mx-auto max-w-screen-2xl space-y-5">
      <header className="module-hero space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Store className="h-[18px] w-[18px]" />
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-xl">
                Despacho
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Operaciones registradas por el controlador fiscal del mostrador.
                {disponible && (
                  <>
                    {' '}
                    Hay comprobantes del{' '}
                    <span className="tabular-nums text-zinc-600 dark:text-zinc-300">
                      {formatearFechaAR(disponible.desde)}
                    </span>{' '}
                    al{' '}
                    <span className="tabular-nums text-zinc-600 dark:text-zinc-300">
                      {formatearFechaAR(disponible.hasta)}
                    </span>
                    .
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void cargar()}
              title="Actualizar"
              aria-label="Actualizar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500 transition-colors hover:border-brand/40 hover:text-brand dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary"
            >
              <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setImportador((v) => !v)}
              aria-expanded={importador}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors ${
                importador
                  ? 'border-brand/40 bg-brand/10 text-brand'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-brand/40 hover:text-brand dark:border-dark-border dark:bg-dark-card dark:text-dark-text-secondary'
              }`}
            >
              {importador ? <X className="h-4 w-4" /> : <FileUp className="h-4 w-4" />}
              Importar .PEM
            </button>
          </div>
        </div>

        {/*
          Los atajos y las dos fechas son UN control: elegir período. Van en una
          sola barra para que se lean así y no como cuatro botones sueltos.
        */}
        <div className="flex flex-wrap items-center gap-2">
          {atajos.length > 0 && (
            <div className="inline-flex items-center gap-0.5 rounded-full border border-zinc-200 bg-white p-0.5 dark:border-dark-border dark:bg-dark-card">
              {atajos.map((a) => {
                const activo = rangoActivo(a.rango);
                return (
                  <button
                    key={a.etiqueta}
                    type="button"
                    onClick={() => aplicar(a.rango)}
                    className={`h-8 rounded-full px-3 text-sm transition-colors ${
                      activo
                        ? 'bg-brand text-white shadow-none dark:bg-brand-tint dark:text-zinc-950'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-dark-text-secondary dark:hover:bg-white/5 dark:hover:text-zinc-100'
                    }`}
                  >
                    {a.etiqueta}
                  </button>
                );
              })}
            </div>
          )}

          <div
            className={`inline-flex items-center gap-1 rounded-full border bg-white px-2 py-0.5 transition-colors dark:bg-dark-card ${
              hayAtajoActivo
                ? 'border-zinc-200 dark:border-dark-border'
                : 'border-brand/40 dark:border-brand/40'
            }`}
          >
            <input
              type="date"
              value={desde}
              max={hasta}
              onChange={(e) => setDesde(e.target.value)}
              aria-label="Desde"
              className={claseFecha}
            />
            <span className="text-zinc-300 dark:text-zinc-600">→</span>
            <input
              type="date"
              value={hasta}
              min={desde}
              onChange={(e) => setHasta(e.target.value)}
              aria-label="Hasta"
              className={claseFecha}
            />
          </div>
        </div>
      </header>

      {importador && (
        <div className="reveal-rows">
          <div>
            <ImportadorPem
              usuario={username}
              onImportado={(periodo) => {
                // Después de importar, pararse sobre el período del archivo y
                // volver a preguntar qué rango hay cargado: recién entró data.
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
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          <AlertCircle className="mt-px h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {cargando && !datos ? (
        <SkeletonLoader />
      ) : datos && datos.kpis.tickets > 0 ? (
        <>
          <ResumenDespacho datos={datos} />
          <Reveal paso={10}>
            <OperacionesDespacho desde={desde} hasta={hasta} />
          </Reveal>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-zinc-300 px-6 py-12 text-center dark:border-dark-border">
          <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-white/5 dark:text-zinc-500">
            <CalendarX2 className="h-5 w-5" />
          </span>
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            No hay operaciones entre el {formatearFechaAR(desde)} y el {formatearFechaAR(hasta)}.
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-dark-text-secondary">
            {disponible
              ? 'Probá con “Todo” para ver el período completo que está cargado.'
              : 'Subí la cinta testigo del mes desde el pendrive de la registradora.'}
          </p>
          {!disponible && (
            <button
              type="button"
              onClick={() => setImportador(true)}
              className="btn-primary mt-4 inline-flex h-9 items-center gap-2 px-4 text-sm"
            >
              <FileUp className="h-4 w-4" />
              Importar .PEM
            </button>
          )}
        </div>
      )}
    </div>
  );
}
