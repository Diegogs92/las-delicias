'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { ChefHat, Check, CheckCircle, TabletSmartphone } from 'lucide-react';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado, stripLeadingZeros, formatCodigoDisplay } from '@/lib/pedidos/utils';
import { emitListaEsperaRefresh } from '@/lib/listaEsperaEvents';
import { useOrderSounds } from '@/hooks/useOrderSounds';

const formatFechaBonita = (fecha?: string | null) => {
  if (!fecha) return 'Sin fecha';
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return fecha;
  }
};

const contarSandwiches = (pedido: Pedido) =>
  (pedido.sandwiches ?? []).reduce((sum, item) => sum + Number(item.cantidad ?? 0), 0);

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

const READY_HIGHLIGHT_ANIMATION_MS = 1100;
const READY_REMOVAL_ANIMATION_MS = 420;

const haveSameOrder = (prev: Pedido[], next: Pedido[]) =>
  prev.length === next.length && prev.every((pedido, index) => pedido.id === next[index]?.id);

export default function CocinaPage() {
  const searchParams = useSearchParams();
  const vistaActual = searchParams.get('vista')?.toLowerCase();
  const esVistaTablet = vistaActual === 'tablet';
  const { showToast, ToastContainer } = useToast();
  const [enPreparacion, setEnPreparacion] = useState<Pedido[]>([]);
  const [listos, setListos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [highlightReadyIds, setHighlightReadyIds] = useState<Set<string>>(new Set());
  const [removingReadyIds, setRemovingReadyIds] = useState<Set<string>>(new Set());
  const readyHighlightTimeout = useRef<NodeJS.Timeout | null>(null);
  const readyRemovalTimeout = useRef<NodeJS.Timeout | null>(null);
  const { playEnterSound, playExitSound } = useOrderSounds();
  const kitchenPresenceSnapshot = useRef<Set<string>>(new Set());
  const kitchenSnapshotHydrated = useRef(false);

  const fetchPedidos = useCallback(async (options?: { silent?: boolean }) => {
    try {
      if (!options?.silent) {
        setLoading(true);
      }
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, cliente:clientes(apellido_nombre), sandwiches(*)')
        .in('estado_pedido', ['En preparación', 'Listo para entregar'])
        .order('fecha_retiro', { ascending: true })
        .order('hora_retiro', { ascending: true });

      if (error) throw error;

      const registros = (data as Pedido[]) ?? [];
      const enPrep = registros.filter(
        (pedido) => normalizeEstado(pedido.estado_pedido) === 'en preparacion'
      );
      const listosParaEntrega = registros.filter(
        (pedido) => normalizeEstado(pedido.estado_pedido) === 'listo para entregar'
      );

      const nextKitchenIds = new Set([...enPrep, ...listosParaEntrega].map((pedido) => pedido.id));
      const prevKitchenIds = kitchenPresenceSnapshot.current;
      const enteredKitchen = [...nextKitchenIds].filter((id) => !prevKitchenIds.has(id));
      const exitedKitchen = [...prevKitchenIds].filter((id) => !nextKitchenIds.has(id));

      if (kitchenSnapshotHydrated.current) {
        if (enteredKitchen.length > 0) {
          playEnterSound();
        }
        if (exitedKitchen.length > 0) {
          playExitSound();
        }
      } else {
        kitchenSnapshotHydrated.current = true;
      }

      kitchenPresenceSnapshot.current = nextKitchenIds;

      setEnPreparacion(enPrep);
      const triggerHighlight = (ids: string[]) => {
        setHighlightReadyIds(new Set(ids));
        if (readyHighlightTimeout.current) clearTimeout(readyHighlightTimeout.current);
        readyHighlightTimeout.current = setTimeout(
          () => setHighlightReadyIds(new Set()),
          READY_HIGHLIGHT_ANIMATION_MS
        );
      };

      setListos((prev) => {
        const prevIds = new Set(prev.map((p) => p.id));
        const nextIds = new Set(listosParaEntrega.map((p) => p.id));
        const removed = prev.filter((pedido) => !nextIds.has(pedido.id)).map((p) => p.id);
        const added = listosParaEntrega.filter((pedido) => !prevIds.has(pedido.id)).map((p) => p.id);

        if (removed.length > 0) {
          setRemovingReadyIds(new Set(removed));
          if (readyRemovalTimeout.current) clearTimeout(readyRemovalTimeout.current);
          readyRemovalTimeout.current = setTimeout(() => {
            setRemovingReadyIds(new Set());
            setListos(listosParaEntrega);
            if (added.length > 0) {
              triggerHighlight(added);
            }
          }, READY_REMOVAL_ANIMATION_MS);
          return prev;
        }

        if (added.length > 0) {
          triggerHighlight(added);
        }

        if (haveSameOrder(prev, listosParaEntrega)) {
          return prev;
        }

        return listosParaEntrega;
      });
    } catch (error) {
      console.error('Error cargando pedidos de cocina:', error);
      showToast('No pudimos actualizar la vista de cocina.', 'error');
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, [playEnterSound, playExitSound, showToast]);

  useEffect(() => {
    void fetchPedidos();
    const fallback = setInterval(() => {
      void fetchPedidos({ silent: true });
    }, 8000);
    return () => clearInterval(fallback);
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

  useEffect(() => {
    return () => {
      if (readyHighlightTimeout.current) clearTimeout(readyHighlightTimeout.current);
      if (readyRemovalTimeout.current) clearTimeout(readyRemovalTimeout.current);
    };
  }, []);

  const handleMarcarListo = useCallback(
    async (pedido: Pedido) => {
      const estadoActual = normalizeEstado(pedido.estado_pedido);
      if (estadoActual !== 'en preparacion') {
        showToast('Sólo podés marcar como listo un pedido en preparación.', 'info');
        return;
      }

      try {
        setUpdatingId(pedido.id);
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
        showToast('No pudimos actualizar el pedido.', 'error');
      } finally {
        setUpdatingId(null);
      }
    },
    [fetchPedidos, showToast]
  );

  const resumen = useMemo(() => {
    const totalPrep = enPreparacion.length;
    const totalListos = listos.length;
    const sandwichesPrep = enPreparacion.reduce((sum, pedido) => sum + contarSandwiches(pedido), 0);
    const sandwichesListos = listos.reduce((sum, pedido) => sum + contarSandwiches(pedido), 0);
    return { totalPrep, totalListos, sandwichesPrep, sandwichesListos };
  }, [enPreparacion, listos]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-light/30 via-white to-primary-light/10 dark:from-dark-bg dark:via-dark-card dark:to-dark-bg px-4 py-6 text-primary-dark dark:text-white">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <header className="rounded-3xl bg-white/90 p-6 shadow-xl dark:bg-dark-card">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.4em] text-primary-dark/70 dark:text-dark-text-secondary">
                Cocina
              </p>
              <h1 className="text-4xl font-extrabold tracking-tight text-primary-dark dark:text-white">
                Control de preparación
              </h1>
              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
                Gestioná los pedidos que están entrando y saliendo de cocina en tiempo real.
              </p>
            </div>
            <div className="flex w-full flex-col gap-4 md:w-auto md:items-end">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-primary/20 bg-white/90 px-4 py-3 text-center dark:border-dark-border dark:bg-dark-hover">
                  <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                    En preparación
                  </p>
                  <p className="text-3xl font-black text-primary-dark">{resumen.totalPrep}</p>
                  <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                    {resumen.sandwichesPrep.toLocaleString('es-AR')} sándwiches
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center dark:border-emerald-900/40 dark:bg-emerald-900/20">
                  <p className="text-xs uppercase tracking-[0.3em] text-emerald-700">
                    Listos para entregar
                  </p>
                  <p className="text-3xl font-black text-emerald-600">{resumen.totalListos}</p>
                  <p className="text-xs text-emerald-700">
                    {resumen.sandwichesListos.toLocaleString('es-AR')} sándwiches
                  </p>
                </div>
              </div>
              {!esVistaTablet && (
                <Link
                  href="/cocina?vista=tablet"
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-white hover:text-emerald-600 dark:border-emerald-900/40 dark:bg-emerald-900/30 dark:text-emerald-200"
                >
                  <TabletSmartphone className="h-4 w-4" />
                  Ir a vista de tablet
                </Link>
              )}
            </div>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between rounded-3xl bg-white/90 px-5 py-4 shadow-lg dark:bg-dark-card">
              <div className="flex items-center gap-3">
                <ChefHat className="h-6 w-6 text-primary" />
                <div>
                  <h2 className="text-2xl md:text-3xl font-extrabold text-primary-dark dark:text-white">En preparación</h2>
                  <p className="text-base text-primary-dark/70 dark:text-dark-text-secondary">
                    Presioná el botón cuando el pedido salga de cocina.
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-primary-light/30 px-4 py-1 text-sm font-semibold text-primary-dark dark:bg-dark-hover dark:text-white">
                {enPreparacion.length} pedidos
              </span>
            </div>

            {loading ? (
              <div className="rounded-3xl bg-white/80 p-10 text-center text-primary-dark/70 shadow-lg dark:bg-dark-card">
                Actualizando pedidos...
              </div>
            ) : enPreparacion.length === 0 ? (
              <div className="rounded-3xl bg-white/90 p-10 text-center shadow-lg dark:bg-dark-card">
                <ChefHat className="mx-auto h-16 w-16 text-primary/70 dark:text-dark-accent" />
                <h3 className="mt-4 text-2xl font-bold text-primary-dark dark:text-white">
                  No hay pedidos en preparación
                </h3>
                <p className="mt-2 text-primary-dark/60 dark:text-dark-text-secondary">
                  Los pedidos aparecerán aquí apenas entren a cocina.
                </p>
              </div>
            ) : (
              <div className="grid auto-rows-fr gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {enPreparacion.map((pedido) => {
                  const numeroPedido = obtenerNumeroPedido(pedido);
                  const numeroLength = numeroPedido.length;
                  const numeroSizeClass =
                    numeroLength >= 5
                      ? 'text-5xl md:text-6xl'
                      : numeroLength === 4
                      ? 'text-6xl md:text-7xl'
                      : 'text-7xl md:text-8xl';
                  const estaActualizando = updatingId === pedido.id;

                  const handleCardAction = () => {
                    if (!estaActualizando) {
                      void handleMarcarListo(pedido);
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
                      className={`group relative flex aspect-square flex-col rounded-2xl border border-primary/15 bg-white/95 p-5 text-primary-dark shadow-sm transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-dark-border dark:bg-dark-card dark:text-white ${
                        estaActualizando
                          ? 'cursor-progress opacity-60'
                          : 'cursor-pointer hover:-translate-y-1 hover:border-emerald-300 hover:bg-emerald-50 dark:hover:border-emerald-600 dark:hover:bg-emerald-900/20'
                      }`}
                    >
                      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                        <p className="text-[11px] uppercase tracking-[0.4em] text-primary-dark/60 transition group-hover:text-emerald-700 dark:text-dark-text-secondary dark:group-hover:text-emerald-300">
                          Pedido
                        </p>
                        <div className="relative flex w-full flex-1 items-center justify-center">
                          <h3
                            className={`${numeroSizeClass} font-black leading-none transition duration-200 group-hover:opacity-0 group-focus-within:opacity-0`}
                          >
                            {numeroPedido}
                          </h3>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-100 to-emerald-200 text-emerald-700 opacity-0 shadow-lg transition duration-200 group-hover:scale-100 group-hover:opacity-100 group-focus-within:scale-100 group-focus-within:opacity-100 dark:from-emerald-900/40 dark:to-emerald-800/30 dark:text-emerald-200">
                              <Check className="h-10 w-10 md:h-12 md:w-12" />
                              <span className="sr-only">
                                Marcar pedido {numeroPedido} como listo para entregar
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                      {estaActualizando && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-white/70 text-sm font-semibold text-primary-dark backdrop-blur dark:bg-dark-card/70 dark:text-white">
                          Procesando...
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="rounded-3xl border border-emerald-200 bg-white/95 p-4 shadow-xl dark:border-emerald-900/30 dark:bg-dark-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle className="h-6 w-6 text-emerald-600" />
                <div>
                  <h2 className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    Listos para entregar
                  </h2>
                  <p className="text-xs uppercase tracking-[0.3em] text-emerald-700/70">
                    Cola de retiro
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-600/10 px-4 py-1 text-base font-semibold text-emerald-700">
                {listos.length} pedidos
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {listos.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-emerald-300 px-4 py-6 text-center text-sm text-emerald-700 dark:text-emerald-200">
                  Aún no hay pedidos listos esperando retiro.
                </p>
              ) : (
                listos.map((pedido) => {
                  const isRemoving = removingReadyIds.has(pedido.id);
                  const shouldHighlight = highlightReadyIds.has(pedido.id) && !isRemoving;

                  return (
                    <div
                      key={pedido.id}
                      className={`rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 shadow-sm dark:border-emerald-900/40 dark:bg-emerald-900/20 ${
                        shouldHighlight ? 'cocina-ready-highlight' : ''
                      } ${isRemoving ? 'cocina-ready-leave' : ''}`}
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-lg font-bold">
                          {formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`)}
                        </p>
                        <span className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
                          {formatHoraRetiroDisplay(pedido.hora_retiro) ?? 'Sin horario'}
                        </span>
                      </div>
                      <p className="text-base text-emerald-800/80">
                        {pedido.cliente?.apellido_nombre ?? 'Cliente sin nombre'}
                      </p>
                      <p className="text-sm text-emerald-800/70">
                        {formatFechaBonita(pedido.fecha_retiro)} • {contarSandwiches(pedido)} sandwiches
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>
      <ToastContainer />
      <style jsx>{`
        @keyframes cocina-ready-pulse {
          0% {
            box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.4);
            transform: translateY(-6px) scale(0.97);
            opacity: 0.9;
          }
          55% {
            box-shadow: 0 25px 45px -25px rgba(16, 185, 129, 0.45);
            transform: translateY(0) scale(1);
            opacity: 1;
          }
          100% {
            box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
            transform: translateY(0) scale(1);
            opacity: 1;
          }
        }
        .cocina-ready-highlight {
          animation: cocina-ready-pulse 0.95s cubic-bezier(0.22, 0.61, 0.36, 1);
        }
        @keyframes cocina-ready-leave {
          0% {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0px);
          }
          30% {
            opacity: 0.85;
            transform: translateY(-4px) scale(0.995);
          }
          100% {
            opacity: 0;
            transform: translateY(18px) scale(0.92);
            filter: blur(6px);
          }
        }
        .cocina-ready-leave {
          animation: cocina-ready-leave 0.42s cubic-bezier(0.2, 0.75, 0.4, 1) forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .cocina-ready-highlight,
          .cocina-ready-leave {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
