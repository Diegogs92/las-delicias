'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Timer, X, Clock, CheckCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { formatNumber } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado, formatCodigoDisplay } from '@/lib/pedidos/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useEmployeePanel } from '@/contexts/EmployeePanelContext';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import {
  emitListaEsperaRefresh,
  subscribeListaEsperaRefresh,
  type ListaEsperaEventSource,
} from '@/lib/listaEsperaEvents';

export default function ListaEsperaGlobal() {
  const pathname = usePathname();
  const isCocinaView = pathname?.startsWith('/cocina');
  const isPedidosEnEsperaView = pathname?.startsWith('/pedidos-en-espera');
  const isReventaView = pathname?.startsWith('/reventa');
  const { isPanelOpen } = useEmployeePanel();
  const [pedidosEnEspera, setPedidosEnEspera] = useState<Pedido[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [confirmingPedido, setConfirmingPedido] = useState<Pedido | null>(null);
  const [loading, setLoading] = useState(true);
  const { showToast, ToastContainer } = useToast();
  const { employeeId, userName } = useAuth();

  useLockBodyScroll(showModal || !!confirmingPedido);

  const fetchPedidosEnEspera = useCallback(
    async (options?: { broadcast?: ListaEsperaEventSource; silent?: boolean }) => {
      try {
        if (!options?.silent) {
          setLoading(true);
        }
        const { data: pedidos, error: pedidosError } = await supabase
          .from('pedidos')
          .select(
            'id, codigo, precio_total, sena, fecha_retiro, hora_retiro, estado_pedido, estado_pago, en_espera, cliente:clientes(apellido_nombre), sandwiches(variedad, cantidad)'
          )
          .eq('en_espera', true)
          .neq('estado_pedido', 'Entregado')
          .order('fecha_retiro', { ascending: true })
          .order('hora_retiro', { ascending: true });

        if (pedidosError) throw pedidosError;

        const registros = (pedidos as Pedido[]) ?? [];
        setPedidosEnEspera(registros);
        if (options?.broadcast) {
          emitListaEsperaRefresh(options.broadcast);
        }
        return registros;
      } catch (err) {
        console.error('Error fetching pedidos en espera:', err);
        return [];
      } finally {
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const shouldRefetch = (payload: RealtimePostgresChangesPayload<Pedido>) => {
      const nuevo = payload.new as Pedido | null;
      const anterior = payload.old as Pedido | null;
      const nuevoEnEspera = Boolean(nuevo?.en_espera);
      const anteriorEnEspera = Boolean(anterior?.en_espera);
      return nuevoEnEspera || anteriorEnEspera;
    };

    void fetchPedidosEnEspera();

    const channel = supabase
      .channel('pedidos-en-espera-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          if (shouldRefetch(payload as RealtimePostgresChangesPayload<Pedido>)) {
            void fetchPedidosEnEspera({ broadcast: 'realtime', silent: true });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPedidosEnEspera]);

  useEffect(() => {
    return subscribeListaEsperaRefresh((source) => {
      if (source === 'realtime') return;
      void fetchPedidosEnEspera({ silent: true });
    });
  }, [fetchPedidosEnEspera]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden) return;
      void fetchPedidosEnEspera({ silent: true });
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchPedidosEnEspera]);

  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) {
        void fetchPedidosEnEspera({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetchPedidosEnEspera]);

  const handleOpenModal = useCallback(async () => {
    const pedidos = await fetchPedidosEnEspera();
    if (pedidos.length === 0) {
      showToast('No hay clientes en lista de espera en este momento.', 'info');
      setShowModal(false);
      return;
    }
    setShowModal(true);
  }, [fetchPedidosEnEspera, showToast]);

  const handleMarcarListo = (pedido: Pedido) => {
    // Desde lista de espera: entregar directamente
    setConfirmingPedido(pedido);
  };

  const marcarListoPedido = async (pedido: Pedido) => {
    setConfirmingPedido(null);
    try {
      // Validar que el pedido esté completamente pagado
      if (pedido.estado_pago !== 'Pagado totalmente') {
        showToast('El pedido debe estar pagado totalmente para poder entregarse.', 'error');
        return;
      }

      const { error } = await (supabase as any)
        .from('pedidos')
        .update({
          estado_pedido: 'Entregado',
          en_espera: false,
          empleado_entrega_pedido_id: employeeId
        })
        .eq('id', pedido.id);

      if (error) throw error;

      const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id}`);
      const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
      showToast(`Pedido entregado: ${codigoPedido} (${nombreCliente})`, 'success');

      await fetchPedidosEnEspera({ broadcast: 'manual', silent: true });
      emitListaEsperaRefresh();

      // Cerrar modal si ya no hay pedidos en espera
      if (pedidosEnEspera.length <= 1) {
        setShowModal(false);
      }
    } catch (err) {
      console.error('Error entregando pedido:', err);
      showToast('No pudimos entregar el pedido.', 'error');
    }
  };

  const hayPedidosEnEspera = pedidosEnEspera.length > 0;

  // Ocultar la UI de lista de espera en la vista de cocina (incluye /cocina?vista=tablet)
  if (isCocinaView || isPedidosEnEsperaView || isReventaView) {
    return null;
  }

  return (
    <>
      {/* Botón flotante - SIEMPRE visible */}
      <button
        type="button"
        onClick={handleOpenModal}
        disabled={loading}
        className={`fixed bottom-10 sm:bottom-16 lg:bottom-12 z-[9999] flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 rounded-lg shadow-lg transition-colors duration-150 font-semibold disabled:opacity-50 ${isPanelOpen ? 'right-[calc(50%+20px)] lg:right-[540px]' : 'right-3 sm:right-6'
          } ${hayPedidosEnEspera
            ? 'bg-orange-600 text-white hover:bg-orange-700 animate-pulse'
            : 'border border-slate-300/70 bg-white/58 text-slate-600 backdrop-blur-md hover:border-green-400/70 hover:bg-green-50/85 hover:text-green-700 dark:border-white/20 dark:bg-white/10 dark:text-slate-200 dark:hover:border-green-400/60 dark:hover:bg-green-900/35 dark:hover:text-green-200'
          }`}
        title={hayPedidosEnEspera ? 'Ver lista de espera' : 'Actualizar lista de espera'}
      >
        <Timer className="w-5 h-5" />
        <span className="whitespace-nowrap">
          {loading
            ? 'Actualizando...'
            : hayPedidosEnEspera
              ? `Lista de espera (${formatNumber(pedidosEnEspera.length)})`
              : 'No hay clientes esperando'}
        </span>
      </button>

      {/* Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-[100] flex min-h-screen items-center justify-center bg-black/60 px-4 py-6"
          onClick={(e) => {
            // Cerrar modal si se hace clic en el backdrop
            if (e.target === e.currentTarget) {
              setShowModal(false);
            }
          }}
        >
          <div className="w-full max-w-5xl max-h-[90vh] overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-dark-card">
            <div className="sticky top-0 flex items-center justify-between bg-orange-600 px-6 py-4 text-white z-10">
              <div className="flex items-center gap-3">
                <Timer className="w-6 h-6" />
                <h2 className="text-xl font-bold">Lista de Espera ({formatNumber(pedidosEnEspera.length)})</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 transition-colors hover:text-slate-200"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="overflow-y-auto max-h-[calc(90vh-80px)] p-4 sm:p-6">
              <div className="space-y-4">
                {pedidosEnEspera.map((pedido) => {
                  return (
                    <div
                      key={pedido.id}
                      className="border border-orange-200 rounded-lg p-4 bg-orange-50 dark:bg-dark-hover dark:border-orange-400/30"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div>
                          <h4 className="text-xs font-semibold text-orange-800 dark:text-orange-400 mb-1">
                            Cliente
                          </h4>
                          <p className="text-sm font-bold text-primary-dark dark:text-white">
                            {pedido.cliente?.apellido_nombre || 'Cliente desconocido'}
                          </p>
                        </div>
                        <div>
                          <h4 className="text-xs font-semibold text-orange-800 dark:text-orange-400 mb-1">
                            Pedido #
                          </h4>
                          <p className="text-sm font-bold text-primary-dark dark:text-white">
                            {formatCodigoDisplay(pedido.codigo, 'Sin código')}
                          </p>
                        </div>
                        <div>
                          <h4 className="text-xs font-semibold text-orange-800 dark:text-orange-400 mb-1">
                            Turno retiro
                          </h4>
                          <p className="text-sm font-bold text-primary-dark dark:text-white flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatHoraRetiroDisplay(pedido.hora_retiro) || 'Sin turno'}
                          </p>
                        </div>
                        <div>
                          <h4 className="text-xs font-semibold text-orange-800 dark:text-orange-400 mb-1">
                            Unidades
                          </h4>
                          <div className="space-y-1">
                            {pedido.sandwiches?.map((sandwich) => (
                              <p key={sandwich.id} className="text-xs text-primary-dark dark:text-dark-text-secondary">
                                {formatNumber(sandwich.cantidad)}x {sandwich.variedad}
                              </p>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Botón de acción */}
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMarcarListo(pedido);
                          }}
                          className="relative z-10 bg-green-600 text-white px-6 py-2.5 rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 font-semibold cursor-pointer shadow-md hover:shadow-lg"
                        >
                          <CheckCircle className="w-5 h-5" />
                          Entregar pedido
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación de entrega */}
      {confirmingPedido && (
        <div className="fixed inset-0 z-[120] flex min-h-screen items-center justify-center bg-black/60 px-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl dark:bg-dark-card p-6 my-auto">
            <h3 className="mb-3 text-xl font-bold text-primary-dark dark:text-white">
              Entregar pedido
            </h3>
            <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
              ¿Confirmar entrega del pedido{' '}
              <span className="font-semibold">
                {formatCodigoDisplay(confirmingPedido.codigo, `#${confirmingPedido.id}`)}
              </span>
              {' '}({confirmingPedido.cliente?.apellido_nombre || 'Cliente'})?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmingPedido(null)}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => marcarListoPedido(confirmingPedido)}
                className="rounded-lg bg-green-600 px-4 py-2 text-white transition-colors hover:bg-green-700"
              >
                Entregar pedido
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </>
  );
}
