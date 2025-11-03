'use client';

import { useEffect, useState } from 'react';
import { Timer, X, Clock, Box, CheckCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { useAuth } from '@/contexts/AuthContext';
import PedidoForm from '@/components/PedidoForm';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';

export default function ListaEsperaGlobal() {
  const [pedidosEnEspera, setPedidosEnEspera] = useState<Pedido[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingPedido, setEditingPedido] = useState<Pedido | null>(null);
  const [confirmingPedido, setConfirmingPedido] = useState<Pedido | null>(null);
  const { showToast, ToastContainer } = useToast();
  const { employeeId, userName } = useAuth();

  useLockBodyScroll(showModal || !!editingPedido || !!confirmingPedido);

  useEffect(() => {
    void fetchPedidosEnEspera();

    // Suscripción en tiempo real a cambios en pedidos
    const channel = supabase
      .channel('pedidos-en-espera-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pedidos',
          filter: 'en_espera=eq.true'
        },
        () => {
          void fetchPedidosEnEspera();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const fetchPedidosEnEspera = async () => {
    try {
      const { data: pedidos, error: pedidosError } = await supabase
        .from('pedidos')
        .select('*, cliente:clientes(*), sandwiches(*)')
        .eq('en_espera', true)
        .neq('estado', 'Entregado')
        .order('fecha_retiro', { ascending: true });

      if (pedidosError) throw pedidosError;

      setPedidosEnEspera(pedidos as Pedido[]);
    } catch (err) {
      console.error('Error fetching pedidos en espera:', err);
    }
  };

  const handleMarcarEntregado = (pedido: Pedido) => {
    const estadoActual = normalizeEstado(pedido.estado);

    if (estadoActual === 'entregado') {
      showToast('Este pedido ya fue entregado.', 'info');
      return;
    }

    // Si no está pagado o no está listo, abrir el formulario para completar
    if (!pedido.saldo_restante_pagado || estadoActual !== 'listo para entregar') {
      setEditingPedido(pedido);
      setShowModal(false);
      return;
    }

    // Si está todo listo, mostrar modal de confirmación
    setConfirmingPedido(pedido);
  };

  const entregarPedido = async (pedido: Pedido) => {
    setConfirmingPedido(null);
    try {
      const { error } = await (supabase as any)
        .from('pedidos')
        .update({ 
          estado: 'Entregado', 
          en_espera: false,
          empleado_entrega_pedido: employeeId 
        })
        .eq('id', pedido.id);

      if (error) throw error;

      const codigoPedido = pedido.codigo || `#${pedido.id}`;
      const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
      showToast(`${codigoPedido} (${nombreCliente}) entregado por ${userName}`, 'success');
      
      await fetchPedidosEnEspera();
      
      // Cerrar modal si ya no hay pedidos en espera
      if (pedidosEnEspera.length <= 1) {
        setShowModal(false);
      }
    } catch (err) {
      console.error('Error actualizando pedido:', err);
      showToast('No pudimos marcar el pedido como entregado.', 'error');
    }
  };

  const formatTime = (timeString?: string | null) => {
    if (!timeString) return 'Sin horario';
    return timeString.substring(0, 5);
  };

  if (pedidosEnEspera.length === 0) return null;

  return (
    <>
      {/* Botón flotante */}
      <button
        type="button"
        onClick={() => setShowModal(true)}
        className="fixed bottom-6 right-6 z-[9999] flex items-center gap-2 bg-orange-600 text-white px-6 py-3 rounded-full shadow-2xl hover:bg-orange-700 transition-all duration-300 hover:scale-105 font-semibold animate-pulse"
        title="Ver lista de espera"
      >
        <Timer className="w-5 h-5" />
        <span className="whitespace-nowrap">Lista de espera ({pedidosEnEspera.length})</span>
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
                      
                      {/* Estado del pedido */}
                      <div className="mt-3 flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          {!pedido.saldo_restante_pagado && (
                            <span className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded-full font-medium">
                              ⚠️ Saldo pendiente
                            </span>
                          )}
                          {normalizeEstado(pedido.estado) !== 'listo para entregar' && (
                            <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-1 rounded-full font-medium">
                              ⏳ {normalizeEstado(pedido.estado) || 'Pendiente'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMarcarEntregado(pedido);
                          }}
                          className="relative z-10 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 font-semibold cursor-pointer"
                        >
                          <CheckCircle className="w-4 h-4" />
                          {!pedido.saldo_restante_pagado || normalizeEstado(pedido.estado) !== 'listo para entregar' 
                            ? 'Completar y entregar' 
                            : 'Confirmar entrega'}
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

      {/* Modal de edición */}
      {editingPedido && (
        <div className="fixed inset-0 z-[110] flex min-h-screen items-center justify-center bg-black/50 px-4 py-6">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl bg-white shadow-2xl dark:bg-dark-card">
            <div className="sticky top-0 flex items-center justify-between bg-primary px-6 py-4 text-white dark:bg-dark-accent z-10">
              <h2 className="text-xl font-bold">Editar Pedido</h2>
              <button
                onClick={() => setEditingPedido(null)}
                className="p-1 transition-colors hover:text-gray-200"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6">
              <PedidoForm
                pedido={editingPedido}
                onSuccess={async () => {
                  setEditingPedido(null);
                  await fetchPedidosEnEspera();
                  showToast('Pedido actualizado correctamente.', 'success');
                }}
                onCancel={() => setEditingPedido(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación de entrega */}
      {confirmingPedido && (
        <div className="fixed inset-0 z-[120] flex min-h-screen items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl dark:bg-dark-card p-6">
            <h3 className="mb-3 text-xl font-bold text-primary-dark dark:text-white">
              Confirmar entrega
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
                onClick={() => entregarPedido(confirmingPedido)}
                className="rounded-lg bg-green-600 px-4 py-2 text-white transition-colors hover:bg-green-700"
              >
                Confirmar entrega
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </>
  );
}
