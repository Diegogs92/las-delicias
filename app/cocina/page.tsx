'use client';

export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { KeyboardEvent } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { ChefHat, Check, CheckCircle, TabletSmartphone } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado, stripLeadingZeros, formatCodigoDisplay } from '@/lib/pedidos/utils';
import { emitListaEsperaRefresh } from '@/lib/listaEsperaEvents';
import { formatNumber } from '@/lib/format';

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

export default function CocinaPage() {
  const searchParams = useSearchParams();
  const vistaActual = searchParams.get('vista')?.toLowerCase();
  const esVistaTablet = vistaActual === 'tablet';
  const { showToast, ToastContainer } = useToast();
  const [enPreparacion, setEnPreparacion] = useState<Pedido[]>([]);
  const [resumenListos, setResumenListos] = useState({
    totalListos: 0,
    sandwichesListos: 0,
  });
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pedidoAConfirmar, setPedidoAConfirmar] = useState<Pedido | null>(null);
  const [showListosModal, setShowListosModal] = useState(false);
  const [pedidosListos, setPedidosListos] = useState<Pedido[]>([]);
  const [showEnPreparacionModal, setShowEnPreparacionModal] = useState(false);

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

      const enPrep = uniqueRegistros.filter(
        (pedido) => normalizeEstado(pedido.estado_pedido) === 'en preparacion'
      );
      const listosParaEntrega = uniqueRegistros.filter(
        (pedido) => normalizeEstado(pedido.estado_pedido) === 'listo para entregar'
      );

      setEnPreparacion(enPrep);
      setPedidosListos(listosParaEntrega);
      setResumenListos({
        totalListos: listosParaEntrega.length,
        sandwichesListos: listosParaEntrega.reduce(
          (sum, pedido) => sum + contarSandwiches(pedido),
          0
        ),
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
    }, 12000);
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

  const handleClickPedido = useCallback((pedido: Pedido) => {
    setPedidoAConfirmar(pedido);
    setShowConfirmModal(true);
  }, []);

  const handleConfirmarListo = useCallback(
    async () => {
      if (!pedidoAConfirmar) return;

      const estadoActual = normalizeEstado(pedidoAConfirmar.estado_pedido);
      if (estadoActual !== 'en preparacion') {
        showToast('Sólo podés marcar como listo un pedido en preparación.', 'info');
        setShowConfirmModal(false);
        setPedidoAConfirmar(null);
        return;
      }

      try {
        setUpdatingId(pedidoAConfirmar.id);
        setShowConfirmModal(false);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ estado_pedido: 'Listo para entregar' })
          .eq('id', pedidoAConfirmar.id);

        if (error) throw error;

        const codigoPedido = formatCodigoDisplay(pedidoAConfirmar.codigo, `#${pedidoAConfirmar.id.slice(0, 4).toUpperCase()}`);
        showToast(`Pedido ${codigoPedido} pasó a listo para entregar.`, 'success');
        emitListaEsperaRefresh();
        await fetchPedidos({ silent: true });
      } catch (error) {
        console.error('Error marcando pedido como listo:', error);
        showToast('No pudimos actualizar el pedido.', 'error');
      } finally {
        setUpdatingId(null);
        setPedidoAConfirmar(null);
      }
    },
    [pedidoAConfirmar, fetchPedidos, showToast]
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
    const totalListos = resumenListos.totalListos;
    const sandwichesPrep = enPreparacion.reduce((sum, pedido) => sum + contarSandwiches(pedido), 0);
    const sandwichesListos = resumenListos.sandwichesListos;
    return { totalPrep, totalListos, sandwichesPrep, sandwichesListos };
  }, [enPreparacion, resumenListos]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-6 text-slate-900 dark:text-white">
      <div className="mx-auto w-full max-w-screen-2xl space-y-6">
        <header className="rounded-xl bg-white p-6 shadow-sm border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] font-semibold text-slate-500 mb-1">
                Cocina
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Control de preparación
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Gestioná los pedidos que están entrando y saliendo de cocina en tiempo real.
              </p>
            </div>
            <div className="flex w-full flex-col gap-4 md:w-auto md:items-end">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowEnPreparacionModal(true)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-center transition-all hover:bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 mb-1">
                    En preparación
                  </p>
                  <div className="flex items-baseline justify-center gap-1">
                    <p className="text-3xl font-black text-slate-900 dark:text-white">{formatNumber(resumen.totalPrep)}</p>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatNumber(resumen.sandwichesPrep)} unidades
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setShowListosModal(true)}
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-center transition-all hover:bg-emerald-100/80 hover:border-emerald-300 dark:border-emerald-900/30 dark:bg-emerald-900/10 dark:hover:bg-emerald-900/20"
                >
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                    Listos
                  </p>
                  <div className="flex items-baseline justify-center gap-1">
                    <p className="text-3xl font-black text-emerald-700 dark:text-emerald-400">{formatNumber(resumen.totalListos)}</p>
                  </div>
                  <p className="text-xs text-emerald-600/80 dark:text-emerald-500/80">
                    {formatNumber(resumen.sandwichesListos)} unidades
                  </p>
                </button>
              </div>
              {!esVistaTablet && (
                <Link
                  href="/cocina?vista=tablet"
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <TabletSmartphone className="h-4 w-4" />
                  Ir a vista de tablet
                </Link>
              )}
            </div>
          </div>
        </header>

        <section className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-white px-5 py-4 shadow-sm border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <ChefHat className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">En preparación</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Presioná el botón cuando el pedido salga de cocina.
                </p>
              </div>
            </div>
            <span className="rounded-lg bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
              {formatNumber(enPreparacion.length)} pedidos
            </span>
          </div>

          {loading ? (
            <div className="grid auto-rows-fr gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 10 }).map((_, index) => (
                <div
                  key={`pedido-skeleton-${index}`}
                  className="aspect-square rounded-xl border border-slate-200 bg-white p-5 shadow-sm animate-pulse dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex h-full flex-col items-center justify-center gap-3">
                    <div className="h-3 w-16 rounded bg-slate-100 dark:bg-slate-800/50" />
                    <div className="h-16 w-24 rounded bg-slate-100 dark:bg-slate-800/50" />
                  </div>
                </div>
              ))}
            </div>
          ) : enPreparacion.length === 0 ? (
            <div className="rounded-xl bg-white py-16 px-4 text-center border border-slate-200 dashed dark:bg-slate-900 dark:border-slate-800">
              <div className="mx-auto w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4 dark:bg-slate-800">
                <ChefHat className="h-8 w-8 text-slate-300 dark:text-slate-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                No hay pedidos en preparación
              </h3>
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                Los pedidos aparecerán aquí apenas entren a cocina.
              </p>
            </div>
          ) : (
            <div className="grid auto-rows-fr gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {enPreparacion.map((pedido) => {
                const numeroPedido = obtenerNumeroPedido(pedido);
                const isEnEspera = Boolean(pedido.en_espera);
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
                    className={`group relative flex aspect-square flex-col rounded-xl border bg-white p-5 text-slate-900 shadow-sm transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 hover:-translate-y-0.5 hover:shadow-md hover:border-primary/40 dark:bg-slate-900 dark:text-white dark:border-slate-700 ${estaActualizando
                      ? 'cursor-progress opacity-60'
                      : 'cursor-pointer'
                      } ${isEnEspera ? 'waiting-pulse border-red-200 dark:border-red-900/50' : 'border-slate-200'
                      }`}
                  >
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                      <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-slate-400 dark:text-slate-500">
                        Pedido
                      </p>
                      <div className="relative flex w-full flex-1 items-center justify-center">
                        <h3
                          className={`${numeroSizeClass} font-bold leading-none tracking-tight ${showConfirmModal && pedidoAConfirmar?.id === pedido.id ? 'opacity-0' : 'opacity-100'} transition-opacity duration-200`}
                        >
                          {numeroPedido}
                        </h3>
                        {showConfirmModal && pedidoAConfirmar?.id === pedido.id && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-sm dark:bg-emerald-900/40 dark:text-emerald-400">
                              <Check className="h-10 w-10 md:h-12 md:w-12" />
                              <span className="sr-only">
                                Marcar pedido {numeroPedido} como listo para entregar
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    {estaActualizando && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-white/70 text-sm font-semibold text-slate-900 backdrop-blur-sm dark:bg-slate-900/70 dark:text-white">
                        Procesando...
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <ToastContainer />
      <style jsx global>{`
        @keyframes waitingPulse {
          0% {
            box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.1);
            border-color: rgba(239, 68, 68, 0.3);
          }
          60% {
            box-shadow: 0 0 0 8px rgba(239, 68, 68, 0);
            border-color: rgba(239, 68, 68, 0.5);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(239, 68, 68, 0);
            border-color: rgba(239, 68, 68, 0.3);
          }
        }

        .waiting-pulse {
          animation: waitingPulse 2s ease-in-out infinite;
        }
      `}</style>

      {/* Modal de confirmación */}
      {showConfirmModal && pedidoAConfirmar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl dark:bg-dark-card">
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
                <CheckCircle className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h2 className="mb-2 text-2xl font-bold text-slate-900 dark:text-white">
                ¿Marcar como listo?
              </h2>
              <p className="mb-6 text-slate-500 dark:text-dark-text-secondary">
                El pedido <span className="font-bold">{obtenerNumeroPedido(pedidoAConfirmar)}</span> pasará a &quot;Listo para entregar&quot;
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCancelarConfirmacion}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-700 transition-all hover:-translate-y-0.5 hover:bg-gray-50 hover:shadow-md dark:border-dark-border dark:bg-dark-hover dark:text-white dark:hover:bg-dark-bg"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarListo}
                  className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg hover:shadow-emerald-500/30 dark:bg-emerald-700 dark:hover:bg-emerald-800"
                >
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de pedidos listos */}
      {showListosModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl dark:bg-dark-card">
            <div className="border-b border-gray-200 px-6 py-4 dark:border-dark-border">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                    Pedidos listos para entregar
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
                    Click en un pedido para devolverlo a preparación
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowListosModal(false)}
                  className="rounded-full p-2 text-primary-dark hover:bg-gray-100 dark:text-white dark:hover:bg-dark-hover"
                >
                  <span className="text-2xl">×</span>
                </button>
              </div>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-6">
              {pedidosListos.length === 0 ? (
                <div className="py-12 text-center text-slate-500 dark:text-dark-text-secondary">
                  No hay pedidos listos para entregar
                </div>
              ) : (
                <div className="space-y-3">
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
                        className="w-full rounded-2xl border border-primary/10 bg-white/90 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:bg-gray-50 hover:shadow-md disabled:opacity-60 disabled:cursor-wait dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-bg"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
                              <span className="text-lg font-black text-emerald-700 dark:text-emerald-300">
                                {numeroPedido}
                              </span>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {pedido.cliente?.apellido_nombre || 'Cliente'}
                              </p>
                              <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
                                {formatNumber(cantidadSandwiches)} unidad{cantidadSandwiches !== 1 ? 'es' : ''}
                              </p>
                            </div>
                          </div>
                          {estaActualizando ? (
                            <span className="text-sm font-semibold text-slate-700 dark:text-white">
                              Procesando...
                            </span>
                          ) : (
                            <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                              Volver a preparación
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )
      }

      {/* Modal de pedidos en preparación */}
      {
        showEnPreparacionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl dark:bg-dark-card">
              <div className="border-b border-gray-200 px-6 py-4 dark:border-dark-border">
                <button
                  type="button"
                  onClick={() => setShowEnPreparacionModal(false)}
                  className="rounded-full p-2 text-primary-dark transition-all hover:-translate-y-0.5 hover:bg-gray-100 hover:shadow-sm dark:text-white dark:hover:bg-dark-hover"
                >
                  <span className="text-2xl">×</span>
                </button>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                      Pedidos en preparación
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
                      Click en un pedido para devolverlo a pendiente de cocina
                    </p>
                  </div>
                </div>
              </div>

              <div className="max-h-[60vh] overflow-y-auto p-6">
                {enPreparacion.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 dark:text-dark-text-secondary">
                    No hay pedidos en preparación
                  </div>
                ) : (
                  <div className="space-y-3">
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
                          className="w-full rounded-2xl border border-primary/10 bg-white/90 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:bg-gray-50 hover:shadow-md disabled:opacity-60 disabled:cursor-wait dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-bg"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/40">
                                <span className="text-lg font-black text-blue-700 dark:text-blue-300">
                                  {numeroPedido}
                                </span>
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {pedido.cliente?.apellido_nombre || 'Cliente'}
                                </p>
                                <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
                                  {formatNumber(cantidadSandwiches)} unidad{cantidadSandwiches !== 1 ? 'es' : ''}
                                </p>
                              </div>
                            </div>
                            {estaActualizando ? (
                              <span className="text-sm font-semibold text-slate-700 dark:text-white">
                                Procesando...
                              </span>
                            ) : (
                              <span className="text-sm font-semibold text-orange-600 dark:text-orange-400">
                                Volver a pendiente
                              </span>
                            )}
                          </div>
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
