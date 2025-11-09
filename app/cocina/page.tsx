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

const obtenerNumeroPedido = (pedido: Pedido) => {
  const digits = (pedido.codigo ?? '').replace(/\D/g, '');
  if (digits) {
    const numero = Number(digits);
    return Number.isNaN(numero) ? digits : numero.toString();
  }
  const backupDigits = pedido.id.replace(/\D/g, '');
  if (backupDigits) return backupDigits.slice(-4);
  return pedido.id.slice(0, 4).toUpperCase();
};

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
              <div className="grid auto-rows-fr gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {enPreparacion.map((pedido) => {
                  const totalSandwiches = contarSandwiches(pedido);
                  const numeroPedido = obtenerNumeroPedido(pedido);
                  const nombreCliente = pedido.cliente?.apellido_nombre ?? 'Cliente sin nombre';
                  const estaActualizando = updatingId === pedido.id;
                  return (
                    <article
                      key={pedido.id}
                      className="group relative flex aspect-square flex-col rounded-2xl border border-primary/15 bg-white/95 p-4 text-primary-dark shadow-sm transition hover:shadow-xl focus-within:ring-2 focus-within:ring-primary/40 dark:border-dark-border dark:bg-dark-card dark:text-white"
                    >
                      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                        <p className="text-[11px] uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                          Pedido
                        </p>
                        <h3 className="text-5xl font-black leading-none">{numeroPedido}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMarcarListo(pedido)}
                        disabled={estaActualizando}
                        className="mt-auto w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-900/50 dark:bg-emerald-900/10 dark:text-emerald-200"
                      >
                        {estaActualizando ? '...' : 'Listo para entregar'}
                      </button>

                      <div className="pointer-events-none absolute inset-x-3 top-3 bottom-[4.5rem] translate-y-2 rounded-2xl bg-primary-dark/90 p-4 text-white opacity-0 shadow-2xl backdrop-blur-md transition-all duration-200 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100 group-focus-within:pointer-events-auto">
                        <div className="flex h-full flex-col gap-3 text-sm">
                          <div>
                            <p className="text-[10px] uppercase tracking-[0.3em] text-primary-light/80">
                              Detalle del pedido
                            </p>
                            <p className="mt-1 flex items-center gap-2 text-base font-semibold">
                              <User className="h-4 w-4" />
                              <span className="line-clamp-2">{nombreCliente}</span>
                            </p>
                            <p className="mt-1 flex items-center gap-2 text-sm font-medium text-primary-light">
                              <Sandwich className="h-4 w-4" />
                              {totalSandwiches.toLocaleString('es-AR')} sandwiches
                            </p>
                          </div>
                          <div className="flex-1 overflow-y-auto rounded-xl bg-white/5 p-2 text-xs font-medium text-white/90">
                            {(pedido.sandwiches ?? []).length === 0 ? (
                              <p className="text-white/70">Sin variedades cargadas</p>
                            ) : (
                              (pedido.sandwiches ?? []).map((item) => (
                                <div
                                  key={`${pedido.id}-${item.variedad}-${item.tipo_pan}`}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-white/10 px-2 py-1"
                                >
                                  <span className="truncate">
                                    {item.variedad}
                                    {item.tipo_pan ? ` - ${item.tipo_pan}` : ''}
                                  </span>
                                  <span className="font-semibold text-primary-light">x{item.cantidad}</span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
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
