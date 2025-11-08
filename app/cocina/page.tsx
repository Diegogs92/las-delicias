'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { ChefHat, CheckCircle, User, Sandwich } from 'lucide-react';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { emitListaEsperaRefresh } from '@/lib/listaEsperaEvents';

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

export default function CocinaPage() {
  const { showToast, ToastContainer } = useToast();
  const [enPreparacion, setEnPreparacion] = useState<Pedido[]>([]);
  const [listos, setListos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [highlightReadyIds, setHighlightReadyIds] = useState<Set<string>>(new Set());
  const readyHighlightTimeout = useRef<NodeJS.Timeout | null>(null);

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

      setEnPreparacion(enPrep);
      setListos((prev) => {
        const prevIds = new Set(prev.map((p) => p.id));
        const nuevos = listosParaEntrega.filter((pedido) => !prevIds.has(pedido.id)).map((p) => p.id);
        if (nuevos.length > 0) {
          setHighlightReadyIds(new Set(nuevos));
          if (readyHighlightTimeout.current) clearTimeout(readyHighlightTimeout.current);
          readyHighlightTimeout.current = setTimeout(() => setHighlightReadyIds(new Set()), 1400);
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
  }, [showToast]);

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

        const codigoPedido = pedido.codigo || `#${pedido.id.slice(0, 4).toUpperCase()}`;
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
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {enPreparacion.map((pedido) => {
                  const totalSandwiches = contarSandwiches(pedido);
                  return (
                    <article
                      key={pedido.id}
                      className="grid h-full grid-rows-[auto_auto_1fr_auto] gap-3 rounded-2xl border border-primary/15 bg-white/95 p-4 shadow-sm transition hover:shadow-lg dark:border-dark-border dark:bg-dark-card aspect-square overflow-hidden"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.25em] text-primary-dark/60 dark:text-dark-text-secondary">
                          <span>Pedido</span>
                          <span className="rounded-full bg-primary-light/80 px-2 py-0.5 text-[10px] font-semibold tracking-[0.1em] text-primary-dark dark:bg-dark-hover dark:text-white">
                            {formatFechaBonita(pedido.fecha_retiro)}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-2xl font-black leading-tight text-primary-dark dark:text-white">
                            #{pedido.codigo ?? pedido.id.slice(0, 4).toUpperCase()}
                          </h3>
                          <span className="text-xs font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                            {formatHoraRetiroDisplay(pedido.hora_retiro) ?? 'Sin horario'}
                          </span>
                        </div>
                        <p className="flex items-start gap-1.5 text-sm font-semibold text-primary-dark/80 dark:text-dark-text leading-snug max-h-12 overflow-hidden">
                          <User className="h-4 w-4 mt-0.5 flex-shrink-0" />
                          <span className="break-words">
                            {pedido.cliente?.apellido_nombre ?? 'Cliente sin nombre'}
                          </span>
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-primary-dark dark:text-white">
                        <div className="rounded-2xl border border-primary/10 bg-primary-light/60 px-3 py-2 dark:border-dark-border dark:bg-dark-hover">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-dark/70 dark:text-dark-text-secondary">
                            Turno
                          </p>
                          <p className="text-lg font-bold">
                            {formatHoraRetiroDisplay(pedido.hora_retiro) ?? 'Sin horario'}
                          </p>
                          <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                            {pedido.fecha_retiro ? formatFechaBonita(pedido.fecha_retiro) : 'Sin fecha'}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 rounded-2xl border border-primary/10 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary dark:bg-dark-hover">
                            <Sandwich className="h-6 w-6" />
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-dark/70 dark:text-dark-text-secondary">
                              Total sándwiches
                            </p>
                            <p className="text-2xl font-black leading-tight">
                              {totalSandwiches.toLocaleString('es-AR')}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2 rounded-2xl border border-primary/10 bg-white/95 p-3 text-primary-dark dark:border-dark-border dark:bg-dark-hover overflow-y-auto">
                        {(pedido.sandwiches ?? []).map((item) => (
                          <div
                            key={`${pedido.id}-${item.variedad}-${item.tipo_pan}`}
                            className="flex items-start justify-between gap-2 rounded-xl bg-primary-light/40 px-3 py-1.5 text-sm font-semibold text-primary-dark dark:bg-dark-card dark:text-dark-text"
                          >
                            <span className="flex-1 leading-snug break-words">
                              {item.variedad}
                              {item.tipo_pan ? ` · ${item.tipo_pan}` : ''}
                            </span>
                            <span className="text-primary font-bold whitespace-nowrap">
                              x{item.cantidad}
                            </span>
                          </div>
                        ))}
                        {(pedido.sandwiches?.length ?? 0) === 0 && (
                          <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
                            Sin variedades cargadas
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMarcarListo(pedido)}
                        disabled={updatingId === pedido.id}
                        className="mt-auto w-full rounded-2xl bg-emerald-600 px-4 py-2.5 text-base font-semibold text-white shadow-lg transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {updatingId === pedido.id ? 'Actualizando...' : 'Marcar listo para entregar'}
                      </button>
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
                listos.map((pedido) => (
                  <div
                    key={pedido.id}
                    className={`rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 shadow-sm dark:border-emerald-900/40 dark:bg-emerald-900/20 ${
                      highlightReadyIds.has(pedido.id) ? 'cocina-ready-highlight' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-lg font-bold">
                        #{pedido.codigo ?? pedido.id.slice(0, 4).toUpperCase()}
                      </p>
                      <span className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
                        {formatHoraRetiroDisplay(pedido.hora_retiro) ?? 'Sin horario'}
                      </span>
                    </div>
                    <p className="text-base text-emerald-800/80">
                      {pedido.cliente?.apellido_nombre ?? 'Cliente sin nombre'}
                    </p>
                    <p className="text-sm text-emerald-800/70">
                      {formatFechaBonita(pedido.fecha_retiro)} · {contarSandwiches(pedido)} sandwiches
                    </p>
                  </div>
                ))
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
            transform: scale(1);
          }
          50% {
            box-shadow: 0 0 20px 8px rgba(16, 185, 129, 0.25);
            transform: scale(1.01);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
            transform: scale(1);
          }
        }
        .cocina-ready-highlight {
          animation: cocina-ready-pulse 1.5s ease-out;
        }
      `}</style>
    </div>
  );
}
