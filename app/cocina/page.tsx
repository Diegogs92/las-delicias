'use client';

export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import type { CSSProperties, KeyboardEvent } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { ChefHat, Check, CheckCircle, PackageCheck, TabletSmartphone, RotateCcw, X } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado, stripLeadingZeros, formatCodigoDisplay } from '@/lib/pedidos/utils';
import { emitListaEsperaRefresh } from '@/lib/listaEsperaEvents';
import { formatNumber } from '@/lib/format';
import {
  contarSandwiches,
  firmaTablero,
  lineasDeCocina,
  moverPedidoAListo,
  type TableroCocina,
} from '@/lib/cocina/tablero';
import PedidosSubnav from '@/app/pedidos/components/PedidosSubnav';

const obtenerNumeroPedido = (pedido: Pedido) => {
  const digits = (pedido.codigo ?? '').replace(/\D/g, '');
  if (digits) {
    const numero = Number(digits);
    const base = Number.isNaN(numero) ? digits : numero.toString();
    return stripLeadingZeros(base);
  }
  const backupDigits = pedido.id.replace(/\D/g, '');
  if (backupDigits) return stripLeadingZeros(backupDigits).slice(-4);
  return stripLeadingZeros(pedido.id.slice(0, 4).toUpperCase());
};

const unidadesTexto = (cantidad: number) =>
  `${formatNumber(cantidad)} unidad${cantidad !== 1 ? 'es' : ''}`;

// Nombre de la transicion de vista por pedido: la misma tarjeta se desliza de
// una columna a la otra en lugar de desaparecer y aparecer.
const estiloTransicion = (pedido: Pedido) =>
  ({ viewTransitionName: `pedido-${pedido.id.replace(/[^a-zA-Z0-9_-]/g, '')}` }) as CSSProperties;

/**
 * Aplica un cambio del tablero con View Transitions cuando el navegador las
 * soporta, la pestaña esta a la vista y no se pidio movimiento reducido. Si
 * no, el cambio se aplica directo.
 */
const aplicarConTransicion = (cambio: () => void) => {
  if (typeof document === 'undefined') {
    cambio();
    return;
  }
  const doc = document as Document & { startViewTransition?: (callback: () => void) => unknown };
  const reducir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reducir || document.visibilityState !== 'visible') {
    cambio();
    return;
  }
  doc.startViewTransition(() => flushSync(cambio));
};

const TABLERO_VACIO: TableroCocina = { enPreparacion: [], listos: [] };

export default function CocinaPage() {
  const searchParams = useSearchParams();
  const vistaActual = searchParams.get('vista')?.toLowerCase();
  const esVistaTablet = vistaActual === 'tablet';
  const { showToast, ToastContainer } = useToast();
  const [tablero, setTablero] = useState<TableroCocina>(TABLERO_VACIO);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pedidoAConfirmar, setPedidoAConfirmar] = useState<Pedido | null>(null);
  const [showListosModal, setShowListosModal] = useState(false);
  const [showEnPreparacionModal, setShowEnPreparacionModal] = useState(false);
  const tableroRef = useRef<TableroCocina>(TABLERO_VACIO);
  const cargadoRef = useRef(false);

  const enPreparacion = tablero.enPreparacion;
  const pedidosListos = tablero.listos;

  const actualizarTablero = useCallback((siguiente: TableroCocina, conTransicion: boolean) => {
    const cambio = () => {
      tableroRef.current = siguiente;
      setTablero(siguiente);
    };
    if (conTransicion) aplicarConTransicion(cambio);
    else cambio();
  }, []);

  const fetchPedidos = useCallback(async (options?: { silent?: boolean }) => {
    try {
      if (!options?.silent) {
        setLoading(true);
      }
      const { data, error } = await supabase
        .from('pedidos')
        .select('id, codigo, estado_pedido, en_espera, created_at, cliente:clientes(apellido_nombre), sandwiches(id, cantidad, variedad, tipo_pan)')
        .in('estado_pedido', ['En preparación', 'Listo para entregar'])
        .order('created_at', { ascending: true });

      if (error) throw error;

      const registros = (data as Pedido[]) ?? [];

      // Eliminar duplicados por ID
      const uniqueRegistros = registros.filter((pedido, index, self) =>
        index === self.findIndex((p) => p.id === pedido.id)
      );

      const siguiente: TableroCocina = {
        enPreparacion: uniqueRegistros.filter(
          (pedido) => normalizeEstado(pedido.estado_pedido) === 'en preparacion'
        ),
        listos: uniqueRegistros.filter(
          (pedido) => normalizeEstado(pedido.estado_pedido) === 'listo para entregar'
        ),
      };

      // Solo se anima cuando un pedido entra, sale o cambia de columna; los
      // refrescos sin cambios no disparan la transicion.
      const cambioColumnas =
        cargadoRef.current && firmaTablero(siguiente) !== firmaTablero(tableroRef.current);
      actualizarTablero(siguiente, cambioColumnas);
      cargadoRef.current = true;
    } catch (error) {
      console.error('Error cargando pedidos de cocina:', error);
      showToast('No pudimos actualizar la vista de cocina.', 'error');
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, [showToast, actualizarTablero]);

  // Respaldo del realtime: solo corre con la pestaña visible. Al volver a
  // verla refresca una vez y retoma el intervalo.
  useEffect(() => {
    void fetchPedidos();
    let fallback: ReturnType<typeof setInterval> | null = null;

    const iniciar = () => {
      if (fallback !== null) return;
      fallback = setInterval(() => {
        void fetchPedidos({ silent: true });
      }, 12000);
    };
    const detener = () => {
      if (fallback === null) return;
      clearInterval(fallback);
      fallback = null;
    };
    const handleVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        void fetchPedidos({ silent: true });
        iniciar();
      } else {
        detener();
      }
    };

    if (document.visibilityState === 'visible') iniciar();
    document.addEventListener('visibilitychange', handleVisibilidad);
    return () => {
      detener();
      document.removeEventListener('visibilitychange', handleVisibilidad);
    };
  }, [fetchPedidos]);

  useEffect(() => {
    const shouldRefetch = (payload: { new: Pedido | null; old: Pedido | null }) => {
      const nuevo = payload.new;
      const anterior = payload.old;
      const estadosSeguidos = new Set(['En preparación', 'Listo para entregar']);
      return (
        (nuevo && estadosSeguidos.has(nuevo.estado_pedido)) ||
        (anterior && estadosSeguidos.has(anterior.estado_pedido))
      );
    };

    const channel = supabase
      .channel('cocina-pedidos-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          if (shouldRefetch(payload as any)) {
            void fetchPedidos({ silent: true });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPedidos]);

  const handleClickPedido = useCallback((pedido: Pedido) => {
    setPedidoAConfirmar(pedido);
    setShowConfirmModal(true);
  }, []);

  const handleConfirmarListo = useCallback(
    async () => {
      if (!pedidoAConfirmar) return;
      const pedido = pedidoAConfirmar;

      const estadoActual = normalizeEstado(pedido.estado_pedido);
      if (estadoActual !== 'en preparacion') {
        showToast('Sólo podés marcar como listo un pedido en preparación.', 'info');
        setShowConfirmModal(false);
        setPedidoAConfirmar(null);
        return;
      }

      // Optimista: el pedido pasa a "Listo" al instante. Si la base rechaza
      // el cambio, el tablero vuelve a como estaba y se avisa.
      const previo = tableroRef.current;
      setUpdatingId(pedido.id);
      setShowConfirmModal(false);
      setPedidoAConfirmar(null);
      actualizarTablero(moverPedidoAListo(previo, pedido.id), true);

      try {
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ estado_pedido: 'Listo para entregar' })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`);
        showToast(`Pedido ${codigoPedido} pasó a listo para entregar.`, 'success');
        emitListaEsperaRefresh();
        await fetchPedidos({ silent: true });
      } catch (error) {
        console.error('Error marcando pedido como listo:', error);
        actualizarTablero(previo, true);
        showToast('No pudimos actualizar el pedido.', 'error');
        void fetchPedidos({ silent: true });
      } finally {
        setUpdatingId(null);
      }
    },
    [pedidoAConfirmar, fetchPedidos, showToast, actualizarTablero]
  );

  const handleCancelarConfirmacion = useCallback(() => {
    setShowConfirmModal(false);
    setPedidoAConfirmar(null);
  }, []);

  const handleVolverAPreparacion = useCallback(
    async (pedido: Pedido) => {
      try {
        setUpdatingId(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ estado_pedido: 'En preparación' })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`);
        showToast(`Pedido ${codigoPedido} volvió a preparación.`, 'success');
        emitListaEsperaRefresh();
        await fetchPedidos({ silent: true });
      } catch (error) {
        console.error('Error devolviendo pedido a preparación:', error);
        showToast('No pudimos actualizar el pedido.', 'error');
      } finally {
        setUpdatingId(null);
      }
    },
    [fetchPedidos, showToast]
  );

  const handleVolverAPendiente = useCallback(
    async (pedido: Pedido) => {
      try {
        setUpdatingId(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ estado_pedido: 'Pendiente de cocina' })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`);
        showToast(`Pedido ${codigoPedido} volvió a pendiente de cocina.`, 'success');
        await fetchPedidos({ silent: true });
      } catch (error) {
        console.error('Error devolviendo pedido a pendiente:', error);
        showToast('No pudimos actualizar el pedido.', 'error');
      } finally {
        setUpdatingId(null);
      }
    },
    [fetchPedidos, showToast]
  );

  const resumen = useMemo(() => {
    const totalPrep = enPreparacion.length;
    const totalListos = pedidosListos.length;
    const sandwichesPrep = enPreparacion.reduce((sum, pedido) => sum + contarSandwiches(pedido), 0);
    const sandwichesListos = pedidosListos.reduce((sum, pedido) => sum + contarSandwiches(pedido), 0);
    return { totalPrep, totalListos, sandwichesPrep, sandwichesListos };
  }, [enPreparacion, pedidosListos]);

  return (
    <div className="text-zinc-900 dark:text-zinc-50">
      <div className="app-module module-cocina mx-auto w-full max-w-screen-2xl space-y-4">
        <header className="module-hero flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ChefHat className="h-5 w-5 text-brand" aria-hidden="true" />
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Cocina</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEnPreparacionModal(true)}
              className="module-kpi flex min-h-12 items-baseline gap-2 rounded-xl px-3.5 py-2 text-left"
            >
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">En preparación</span>
              <span className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
                {formatNumber(resumen.totalPrep)}
              </span>
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {unidadesTexto(resumen.sandwichesPrep)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowListosModal(true)}
              className="module-kpi flex min-h-12 items-baseline gap-2 rounded-xl px-3.5 py-2 text-left"
            >
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Listos</span>
              <span className="text-lg font-semibold tabular-nums text-(--badge-green-fg)">
                {formatNumber(resumen.totalListos)}
              </span>
              <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {unidadesTexto(resumen.sandwichesListos)}
              </span>
            </button>
            {!esVistaTablet && (
              <Link
                href="/cocina?vista=tablet"
                target="_blank"
                rel="noopener noreferrer"
                prefetch={false}
                className="btn-secondary btn-sm inline-flex min-h-10 items-center gap-2"
              >
                <TabletSmartphone className="h-4 w-4" aria-hidden="true" />
                Ir a vista de tablet
              </Link>
            )}
          </div>
        </header>

        {!esVistaTablet && <PedidosSubnav />}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_18rem]">
          {/* Columna 1: en preparacion. Tocar la tarjeta abre la confirmacion. */}
          <section aria-labelledby="cocina-col-prep" className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 id="cocina-col-prep" className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                En preparación
              </h2>
              <span className="badge-info tabular-nums">{formatNumber(enPreparacion.length)} pedidos</span>
            </div>

            {loading ? (
              <div className="cocina-grid" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={`pedido-skeleton-${index}`}
                    className="rounded-xl border border-card-border bg-card p-4 shadow-card"
                  >
                    <div className="flex animate-pulse flex-col gap-3">
                      <div className="flex items-start justify-between">
                        <div className="h-11 w-20 rounded-md bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-5 w-16 rounded-md bg-zinc-100 dark:bg-zinc-800" />
                      </div>
                      <div className="h-5 w-40 max-w-full rounded-md bg-zinc-100 dark:bg-zinc-800" />
                      <div className="space-y-2">
                        <div className="h-4 rounded bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-4 w-4/5 rounded bg-zinc-100 dark:bg-zinc-800" />
                        <div className="h-4 w-3/5 rounded bg-zinc-100 dark:bg-zinc-800" />
                      </div>
                      <div className="h-12 rounded-lg bg-zinc-50 dark:bg-zinc-800/50" />
                    </div>
                  </div>
                ))}
              </div>
            ) : enPreparacion.length === 0 ? (
              <div className="rounded-xl border border-dashed border-card-border bg-card px-4 py-10 text-center">
                <ChefHat className="mx-auto mb-3 h-8 w-8 text-zinc-300 dark:text-zinc-600" aria-hidden="true" />
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  No hay pedidos en preparación
                </h3>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  Los pedidos aparecerán aquí apenas entren a cocina.
                </p>
              </div>
            ) : (
              <div className="cocina-grid">
                {enPreparacion.map((pedido) => {
                  const numeroPedido = obtenerNumeroPedido(pedido);
                  const isEnEspera = Boolean(pedido.en_espera);
                  const estaActualizando = updatingId === pedido.id;
                  const estaSeleccionado = showConfirmModal && pedidoAConfirmar?.id === pedido.id;
                  const grupos = lineasDeCocina(pedido);
                  const unidades = contarSandwiches(pedido);

                  const handleCardAction = () => {
                    if (!estaActualizando) {
                      handleClickPedido(pedido);
                    }
                  };

                  const handleCardKeyDown = (event: KeyboardEvent<HTMLElement>) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleCardAction();
                    }
                  };

                  return (
                    <article
                      key={pedido.id}
                      role="button"
                      tabIndex={0}
                      aria-disabled={estaActualizando}
                      aria-label={`Marcar pedido ${numeroPedido} como listo para entregar`}
                      onClick={handleCardAction}
                      onKeyDown={handleCardKeyDown}
                      style={estiloTransicion(pedido)}
                      data-cocina-card=""
                      className={`module-kpi group flex flex-col gap-3 rounded-xl p-4 font-normal text-zinc-900 select-none focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 dark:text-zinc-50 ${
                        estaActualizando ? 'cursor-progress opacity-60' : 'cursor-pointer'
                      } ${isEnEspera ? 'cocina-espera' : ''} ${estaSeleccionado ? 'ring-3 ring-brand/30' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-5xl font-bold leading-none tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                          {numeroPedido}
                        </p>
                        <div className="flex flex-col items-end gap-1.5 pt-0.5">
                          <span className="badge-neutral tabular-nums">{unidadesTexto(unidades)}</span>
                          {isEnEspera && <span className="badge-danger">En espera</span>}
                        </div>
                      </div>

                      <p className="truncate text-lg font-semibold leading-tight text-zinc-800 dark:text-zinc-100">
                        {pedido.cliente?.apellido_nombre || 'Cliente'}
                      </p>

                      {grupos.length > 0 && (
                        <div className="space-y-2.5">
                          {grupos.map((grupo) => (
                            <div key={grupo.tipoPan ?? 'sin-pan'}>
                              <p className="mb-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                                {grupo.tipoPan ?? 'Sin pan indicado'}
                              </p>
                              <ul className="space-y-1">
                                {grupo.items.map((item) => (
                                  <li key={item.variedad} className="flex items-baseline gap-2 text-base leading-snug">
                                    <span className="min-w-[2.25rem] text-right text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                                      {formatNumber(item.cantidad)}
                                    </span>
                                    <span className="text-zinc-400 dark:text-zinc-500" aria-hidden="true">×</span>
                                    <span className="min-w-0 font-medium text-zinc-800 dark:text-zinc-100">
                                      {item.variedad}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      )}

                      <span className="cocina-accion mt-auto flex min-h-12 items-center justify-center gap-2 rounded-lg text-base font-semibold">
                        <Check className="h-5 w-5" aria-hidden="true" />
                        {estaActualizando ? 'Procesando...' : 'Marcar listo'}
                      </span>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Columna 2: listos para entregar. Solo lectura; para devolver un
              pedido a preparacion se usa el resumen "Listos" de arriba. */}
          <section aria-labelledby="cocina-col-listos" className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 id="cocina-col-listos" className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                Listo para entregar
              </h2>
              <span className="badge-success tabular-nums">{formatNumber(pedidosListos.length)}</span>
            </div>

            {loading ? (
              <div className="space-y-2" aria-hidden="true">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={`listo-skeleton-${index}`}
                    className="flex animate-pulse items-center gap-3 rounded-xl border border-card-border bg-card p-3"
                  >
                    <div className="h-8 w-12 rounded-md bg-zinc-100 dark:bg-zinc-800" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-4 w-3/4 rounded bg-zinc-100 dark:bg-zinc-800" />
                      <div className="h-3 w-1/2 rounded bg-zinc-100 dark:bg-zinc-800" />
                    </div>
                  </div>
                ))}
              </div>
            ) : pedidosListos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-card-border bg-card px-4 py-6 text-center">
                <PackageCheck className="mx-auto mb-2 h-6 w-6 text-zinc-300 dark:text-zinc-600" aria-hidden="true" />
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Todavía no hay pedidos listos.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {pedidosListos.map((pedido) => {
                  const cantidad = contarSandwiches(pedido);
                  return (
                    <li
                      key={pedido.id}
                      style={estiloTransicion(pedido)}
                      className={`flex items-center gap-3 rounded-xl border border-card-border bg-card p-3 shadow-card ${
                        updatingId === pedido.id ? 'opacity-70' : ''
                      }`}
                    >
                      <span className="min-w-[3rem] rounded-lg bg-(--badge-green-bg) px-2 py-1 text-center text-2xl font-bold leading-none tabular-nums text-(--badge-green-fg)">
                        {obtenerNumeroPedido(pedido)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                          {pedido.cliente?.apellido_nombre || 'Cliente'}
                        </p>
                        <p className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                          {unidadesTexto(cantidad)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
      <ToastContainer />
      <style jsx global>{`
        .cocina-grid {
          display: grid;
          align-items: start;
          gap: 0.75rem;
          grid-template-columns: repeat(auto-fill, minmax(15.5rem, 1fr));
        }

        /* Boton visible de la tarjeta: verde pastel, nunca relleno solido. */
        .cocina-accion {
          background-color: var(--badge-green-bg);
          color: var(--badge-green-fg);
          transition: background-color var(--duration-fast) var(--ease-standard);
        }

        @media (hover: hover) and (pointer: fine) {
          .module-kpi:hover .cocina-accion {
            background-color: color-mix(in oklab, var(--badge-green-fg) 14%, var(--badge-green-bg));
          }
        }

        /* Pedido en espera: halo rojo suave que late; no toca el borde para
           no pelearse con el hover. */
        @keyframes cocinaEspera {
          0%,
          100% {
            box-shadow: 0 0 0 0 color-mix(in oklab, var(--badge-red-fg) 0%, transparent);
          }
          50% {
            box-shadow: 0 0 0 4px color-mix(in oklab, var(--badge-red-fg) 28%, transparent);
          }
        }

        .cocina-espera {
          animation: cocinaEspera 2s ease-in-out infinite;
        }

        /* Cambio de columna: la tarjeta se desliza 220ms con salida suave. El
           resto de la pantalla no se anima. */
        ::view-transition-group(*) {
          animation-duration: 220ms;
          animation-timing-function: var(--ease-standard);
        }

        ::view-transition-old(root),
        ::view-transition-new(root) {
          animation: none;
        }

        @media (prefers-reduced-motion: reduce) {
          .cocina-espera {
            animation: none;
            box-shadow: 0 0 0 2px color-mix(in oklab, var(--badge-red-fg) 30%, transparent);
          }

          ::view-transition-group(*),
          ::view-transition-old(*),
          ::view-transition-new(*) {
            animation: none;
          }
        }
      `}</style>

      {/* Modal de confirmación */}
      {showConfirmModal && pedidoAConfirmar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cocina-confirmar-titulo"
        >
          <div className="w-full max-w-sm rounded-modal bg-popover p-6 shadow-popover">
            <div className="text-center">
              <p id="cocina-confirmar-titulo" className="mb-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
                Pedido
              </p>
              <p className="mb-1 text-7xl font-bold leading-none tabular-nums text-zinc-900 dark:text-zinc-50">
                {obtenerNumeroPedido(pedidoAConfirmar)}
              </p>
              <p className="mb-6 truncate text-base text-zinc-600 dark:text-zinc-300">
                {pedidoAConfirmar.cliente?.apellido_nombre || 'Cliente'}
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCancelarConfirmacion}
                  className="btn-secondary flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl! text-lg font-semibold"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                  No
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarListo}
                  className="btn-success flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl! text-lg font-semibold"
                >
                  <CheckCircle className="h-5 w-5" aria-hidden="true" />
                  Listo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de pedidos listos */}
      {showListosModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cocina-listos-titulo"
        >
          <div className="w-full max-w-2xl rounded-modal bg-popover shadow-popover">
            <div className="flex items-center justify-between border-b border-card-border px-5 py-3">
              <h2 id="cocina-listos-titulo" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                Listos para entregar
              </h2>
              <button
                type="button"
                onClick={() => setShowListosModal(false)}
                className="btn-icon btn-icon-ghost h-11 w-11"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4">
              {pedidosListos.length === 0 ? (
                <div className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                  No hay pedidos listos para entregar
                </div>
              ) : (
                <div className="space-y-2">
                  {pedidosListos.map((pedido) => {
                    const numeroPedido = obtenerNumeroPedido(pedido);
                    const estaActualizando = updatingId === pedido.id;
                    const cantidadSandwiches = contarSandwiches(pedido);

                    return (
                      <button
                        key={pedido.id}
                        type="button"
                        onClick={() => !estaActualizando && handleVolverAPreparacion(pedido)}
                        disabled={estaActualizando}
                        className="flex w-full items-center justify-between gap-4 rounded-xl border border-card-border p-3 text-left transition-colors duration-150 hover:border-(--hover-border) hover:bg-(--hover-row) disabled:cursor-wait disabled:opacity-60"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          <span className="flex h-12 min-w-12 items-center justify-center rounded-lg bg-(--badge-green-bg) px-2 text-lg font-bold tabular-nums text-(--badge-green-fg)">
                            {numeroPedido}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-zinc-900 dark:text-zinc-50">
                              {pedido.cliente?.apellido_nombre || 'Cliente'}
                            </p>
                            <p className="text-sm text-zinc-500 dark:text-zinc-400">
                              {unidadesTexto(cantidadSandwiches)}
                            </p>
                          </div>
                        </div>
                        {estaActualizando ? (
                          <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-600" />
                        ) : (
                          <RotateCcw className="h-5 w-5 text-zinc-400" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de pedidos en preparación */}
      {showEnPreparacionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cocina-prep-titulo"
        >
          <div className="w-full max-w-2xl rounded-modal bg-popover shadow-popover">
            <div className="flex items-center justify-between border-b border-card-border px-5 py-3">
              <h2 id="cocina-prep-titulo" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                En preparación
              </h2>
              <button
                type="button"
                onClick={() => setShowEnPreparacionModal(false)}
                className="btn-icon btn-icon-ghost h-11 w-11"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-4">
              {enPreparacion.length === 0 ? (
                <div className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                  No hay pedidos en preparación
                </div>
              ) : (
                <div className="space-y-2">
                  {enPreparacion.map((pedido) => {
                    const numeroPedido = obtenerNumeroPedido(pedido);
                    const estaActualizando = updatingId === pedido.id;
                    const cantidadSandwiches = contarSandwiches(pedido);

                    return (
                      <button
                        key={pedido.id}
                        type="button"
                        onClick={() => !estaActualizando && handleVolverAPendiente(pedido)}
                        disabled={estaActualizando}
                        className="flex w-full items-center justify-between gap-4 rounded-xl border border-card-border p-3 text-left transition-colors duration-150 hover:border-(--hover-border) hover:bg-(--hover-row) disabled:cursor-wait disabled:opacity-60"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          <span className="flex h-12 min-w-12 items-center justify-center rounded-lg bg-(--badge-orange-bg) px-2 text-lg font-bold tabular-nums text-(--badge-orange-fg)">
                            {numeroPedido}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-zinc-900 dark:text-zinc-50">
                              {pedido.cliente?.apellido_nombre || 'Cliente'}
                            </p>
                            <p className="text-sm text-zinc-500 dark:text-zinc-400">
                              {unidadesTexto(cantidadSandwiches)}
                            </p>
                          </div>
                        </div>
                        {estaActualizando ? (
                          <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-600" />
                        ) : (
                          <RotateCcw className="h-5 w-5 text-zinc-400" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
