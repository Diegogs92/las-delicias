'use client';

import { useEffect, useState } from 'react';
import { Timer, X, Clock, Box, CheckCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';

export default function ListaEsperaGlobal() {
  const [pedidosEnEspera, setPedidosEnEspera] = useState<Pedido[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [confirmingPedido, setConfirmingPedido] = useState<Pedido | null>(null);
  const [loading, setLoading] = useState(true);
  const { showToast, ToastContainer } = useToast();
  const { employeeId, userName } = useAuth();

  useLockBodyScroll(showModal || !!confirmingPedido);

  useEffect(() => {
    void fetchPedidosEnEspera();

    // Suscripción optimizada - escuchar TODOS los cambios en pedidos
    const channel = supabase
      .channel('pedidos-en-espera-realtime')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'pedidos'
        },
        (payload: any) => {
          console.log('Pedido actualizado:', payload);
          // Refetch si el pedido tiene o tenía en_espera=true, o cambió su estado
          const old_en_espera = payload.old?.en_espera;
          const new_en_espera = payload.new?.en_espera;
          const old_estado = payload.old?.estado_pedido;
          const new_estado = payload.new?.estado_pedido;

          if (old_en_espera || new_en_espera || old_estado !== new_estado) {
            void fetchPedidosEnEspera();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'pedidos'
        },
        (payload: any) => {
          console.log('Nuevo pedido creado:', payload);
          // Solo refetch si el nuevo pedido está en espera
          if (payload.new?.en_espera === true) {
            void fetchPedidosEnEspera();
          }
        }
      )
      .subscribe((status) => {
        console.log('Lista espera subscription:', status);
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const fetchPedidosEnEspera = async () => {
    try {
      setLoading(true);
      const { data: pedidos, error: pedidosError } = await supabase
        .from('pedidos')
        .select('id, codigo, precio_total, sena, fecha_retiro, hora_retiro, estado_pedido, estado_pago, en_espera, cliente:clientes(apellido_nombre), sandwiches(variedad, cantidad)')
        .eq('en_espera', true)
        .neq('estado_pedido', 'Entregado')
        .order('fecha_retiro', { ascending: true })
        .order('hora_retiro', { ascending: true });

      if (pedidosError) throw pedidosError;

      setPedidosEnEspera(pedidos as Pedido[]);
    } catch (err) {
      console.error('Error fetching pedidos en espera:', err);
    } finally {
      setLoading(false);
    }
  };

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

      const codigoPedido = pedido.codigo || `#${pedido.id}`;
      const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
      showToast(`Pedido entregado: ${codigoPedido} (${nombreCliente})`, 'success');
      
      await fetchPedidosEnEspera();
      
      // Cerrar modal si ya no hay pedidos en espera
      if (pedidosEnEspera.length <= 1) {
        setShowModal(false);
      }
    } catch (err) {
      console.error('Error entregando pedido:', err);
      showToast('No pudimos entregar el pedido.', 'error');
    }
  };

  const formatTime = (timeString?: string | null) => {
    if (!timeString) return 'Sin horario';
    return timeString.substring(0, 5);
  };

  const hayPedidosEnEspera = pedidosEnEspera.length > 0;

  return (
    <>
      {/* Botón flotante - SIEMPRE visible */}
      <button
        type="button"
        onClick={() => hayPedidosEnEspera && setShowModal(true)}
        disabled={loading}
        className={`fixed bottom-6 right-6 z-[9999] flex items-center gap-2 px-6 py-3 rounded-full shadow-2xl transition-all duration-300 hover:scale-105 font-semibold disabled:opacity-50 ${
          hayPedidosEnEspera
            ? 'bg-orange-600 text-white hover:bg-orange-700 animate-pulse'
            : 'bg-green-50 text-green-700 border-2 border-green-500 hover:bg-green-100'
        }`}
        title={hayPedidosEnEspera ? 'Ver lista de espera' : 'No hay clientes esperando'}
      >
        <Timer className="w-5 h-5" />
        <span className="whitespace-nowrap">
          {loading
            ? 'Cargando...'
            : hayPedidosEnEspera
              ? `Lista de espera (${pedidosEnEspera.length})`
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
                <h2 className="text-xl font-bold">Lista de Espera ({pedidosEnEspera.length})</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 transition-colors hover:text-gray-200"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="overflow-y-auto max-h-[calc(90vh-80px)] p-6">
              <div className="space-y-4">
                {pedidosEnEspera.map((pedido) => {
                  const totalSandwiches = pedido.sandwiches?.reduce(
                    (sum, s) => sum + Number(s.cantidad ?? 0),
                    0
                  ) ?? 0;
                  const cajasNecesarias = Math.ceil(totalSandwiches / 50);

                  return (
                    <div
                      key={pedido.id}
                      className="border border-orange-200 rounded-lg p-4 bg-orange-50 dark:bg-dark-hover dark:border-orange-400/30"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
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
                            {pedido.codigo || 'Sin código'}
                          </p>
                        </div>
                        <div>
                          <h4 className="text-xs font-semibold text-orange-800 dark:text-orange-400 mb-1">
                            Hora retiro
                          </h4>
                          <p className="text-sm font-bold text-primary-dark dark:text-white flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatTime(pedido.hora_retiro)}
                          </p>
                        </div>
                        <div>
                          <h4 className="text-xs font-semibold text-orange-800 dark:text-orange-400 mb-1">
                            Sandwiches
                          </h4>
                          <div className="space-y-1">
                            {pedido.sandwiches?.map((sandwich) => (
                              <p key={sandwich.id} className="text-xs text-primary-dark dark:text-dark-text-secondary">
                                {sandwich.cantidad}x {sandwich.variedad}
                              </p>
                            ))}
                          </div>
                        </div>
                        <div>
                          <h4 className="text-xs font-semibold text-orange-800 dark:text-orange-400 mb-1">
                            Cajas
                          </h4>
                          <div className="flex items-center gap-1 text-sm bg-amber-100 text-amber-800 px-2 py-1 rounded-full font-medium w-fit">
                            <Box className="w-3 h-3" />
                            <span>{cajasNecesarias} {cajasNecesarias === 1 ? 'caja' : 'cajas'}</span>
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
        <div className="fixed inset-0 z-[120] flex min-h-screen items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl dark:bg-dark-card p-6">
            <h3 className="mb-3 text-xl font-bold text-primary-dark dark:text-white">
              Entregar pedido
            </h3>
            <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
              ¿Confirmar entrega del pedido{' '}
              <span className="font-semibold">{confirmingPedido.codigo || `#${confirmingPedido.id}`}</span>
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
