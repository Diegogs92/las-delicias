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
    <div className="min-h-screen bg-gradient-to-b from-primary-light/30 via-white to-primary-light/10 dark:from-dark-bg dark:via-dark-card dark:to-dark-bg px-4 py-6 text-primary-dark dark:text-white">
      <div className="mx-auto w-full max-w-screen-2xl space-y-6">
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
                <button
                  type="button"
                  onClick={() => setShowEnPreparacionModal(true)}
                  className="rounded-2xl border border-primary/20 bg-white/90 px-4 py-3 text-center transition-all hover:-translate-y-0.5 hover:bg-gray-50 hover:shadow-lg hover:border-primary/40 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-bg"
                >
                  <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                    En preparación
                  </p>
                  <p className="text-3xl font-black text-primary-dark dark:text-white">{formatNumber(resumen.totalPrep)}</p>
                  <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                    {formatNumber(resumen.sandwichesPrep)} unidades
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                    Click para gestionar
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setShowListosModal(true)}
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center transition-all hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow-lg hover:border-emerald-300 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:hover:bg-emerald-900/30"
                >
                  <p className="text-xs uppercase tracking-[0.3em] text-emerald-700 dark:text-emerald-300">
                    Listos para entregar
                  </p>
                  <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400">{formatNumber(resumen.totalListos)}</p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    {formatNumber(resumen.sandwichesListos)} unidades
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Click para gestionar
                  </p>
                </button>
              </div>
              {!esVistaTablet && (
                <Link
                  href="/cocina?vista=tablet"
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-white hover:text-emerald-600 hover:shadow-lg hover:shadow-emerald-200/40 dark:border-emerald-900/40 dark:bg-emerald-900/30 dark:text-emerald-200"
                >
                  <TabletSmartphone className="h-4 w-4" />
                  Ir a vista de tablet
                </Link>
              )}
            </div>
          </div>
        </header>

        <section className="space-y-4">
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
              {formatNumber(enPreparacion.length)} pedidos
            </span>
          </div>

          {loading ? (
            <div className="grid auto-rows-fr gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 10 }).map((_, index) => (
                <div
                  key={`pedido-skeleton-${index}`}
                  className="aspect-square rounded-2xl border border-primary/10 bg-white/80 p-5 shadow-sm animate-pulse dark:border-dark-border dark:bg-dark-card/70"
                >
                  <div className="flex h-full flex-col items-center justify-center gap-3">
                    <div className="h-3 w-16 rounded bg-gray-200 dark:bg-gray-700" />
                    <div className="h-16 w-24 rounded bg-gray-200 dark:bg-gray-700" />
                  </div>
                </div>
              ))}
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
            <div className="grid auto-rows-fr gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {enPreparacion.map((pedido) => {
                const numeroPedido = obtenerNumeroPedido(pedido);
                const isEnEspera = Boolean(pedido.en_espera);
                const numeroLength = numeroPedido.length;
                const numeroSizeClass =
                  numeroLength >= 5
                    ? 'text-6xl md:text-7xl'
                    : numeroLength === 4
                    ? 'text-7xl md:text-8xl'
                    : 'text-8xl md:text-9xl';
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
                    className={`group relative flex aspect-square flex-col rounded-2xl border border-primary/15 bg-white/95 p-5 text-primary-dark shadow-sm transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 hover:-translate-y-0.5 hover:shadow-lg hover:border-primary/30 dark:border-dark-border dark:bg-dark-card dark:text-white ${
                      estaActualizando
                        ? 'cursor-progress opacity-60'
                        : 'cursor-pointer'
                    } ${
                      isEnEspera ? 'waiting-pulse border-red-400 shadow-[0_0_0_0_rgba(248,113,113,0.35)]' : ''
                    }`}
                  >
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                      <p className="text-[11px] uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                        Pedido
                      </p>
                      <div className="relative flex w-full flex-1 items-center justify-center">
                        <h3
                          className={`${numeroSizeClass} font-black leading-none ${showConfirmModal && pedidoAConfirmar?.id === pedido.id ? 'opacity-0' : 'opacity-100'} transition-opacity duration-200`}
                        >
                          {numeroPedido}
                        </h3>
                        {showConfirmModal && pedidoAConfirmar?.id === pedido.id && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-100 to-emerald-200 text-emerald-700 shadow-lg dark:from-emerald-900/40 dark:to-emerald-800/30 dark:text-emerald-200">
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
      </div>
      <ToastContainer />
      <style jsx global>{`
        @keyframes waitingPulse {
          0% {
            box-shadow: 0 0 0 0 rgba(248, 113, 113, 0.45);
            border-color: rgba(248, 113, 113, 0.5);
          }
          60% {
            box-shadow: 0 0 0 12px rgba(248, 113, 113, 0);
            border-color: rgba(248, 113, 113, 0.6);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(248, 113, 113, 0);
            border-color: rgba(248, 113, 113, 0.5);
          }
        }

        .waiting-pulse {
          animation: waitingPulse 1.4s ease-in-out infinite;
          background: linear-gradient(180deg, rgba(254, 242, 242, 0.65) 0%, rgba(255, 255, 255, 0.95) 100%);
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
              <h2 className="mb-2 text-2xl font-bold text-primary-dark dark:text-white">
                ¿Marcar como listo?
              </h2>
              <p className="mb-6 text-primary-dark/70 dark:text-dark-text-secondary">
                El pedido <span className="font-bold">{obtenerNumeroPedido(pedidoAConfirmar)}</span> pasará a &quot;Listo para entregar&quot;
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCancelarConfirmacion}
                  className="flex-1 rounded-xl border border-primary/20 bg-white px-4 py-3 font-semibold text-primary-dark transition-all hover:-translate-y-0.5 hover:bg-gray-50 hover:shadow-md dark:border-dark-border dark:bg-dark-hover dark:text-white dark:hover:bg-dark-bg"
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
                  <h2 className="text-2xl font-bold text-primary-dark dark:text-white">
                    Pedidos listos para entregar
                  </h2>
                  <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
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
                <div className="py-12 text-center text-primary-dark/60 dark:text-dark-text-secondary">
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
                              <p className="font-semibold text-primary-dark dark:text-white">
                                {pedido.cliente?.apellido_nombre || 'Cliente'}
                              </p>
                              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
                                {formatNumber(cantidadSandwiches)} unidad{cantidadSandwiches !== 1 ? 'es' : ''}
                              </p>
                            </div>
                          </div>
                          {estaActualizando ? (
                            <span className="text-sm font-semibold text-primary-dark dark:text-white">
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
      )}

      {/* Modal de pedidos en preparación */}
      {showEnPreparacionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl dark:bg-dark-card">
            <div className="border-b border-gray-200 px-6 py-4 dark:border-dark-border">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-primary-dark dark:text-white">
                    Pedidos en preparación
                  </h2>
                  <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
                    Click en un pedido para devolverlo a pendiente de cocina
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEnPreparacionModal(false)}
                  className="rounded-full p-2 text-primary-dark transition-all hover:-translate-y-0.5 hover:bg-gray-100 hover:shadow-sm dark:text-white dark:hover:bg-dark-hover"
                >
                  <span className="text-2xl">×</span>
                </button>
              </div>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-6">
              {enPreparacion.length === 0 ? (
                <div className="py-12 text-center text-primary-dark/60 dark:text-dark-text-secondary">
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
                              <p className="font-semibold text-primary-dark dark:text-white">
                                {pedido.cliente?.apellido_nombre || 'Cliente'}
                              </p>
                              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
                                {formatNumber(cantidadSandwiches)} unidad{cantidadSandwiches !== 1 ? 'es' : ''}
                              </p>
                            </div>
                          </div>
                          {estaActualizando ? (
                            <span className="text-sm font-semibold text-primary-dark dark:text-white">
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
