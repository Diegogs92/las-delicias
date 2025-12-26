'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { formatDate, formatDateDisplay } from '../../lib/dates';
import { calcularTotalPedido } from '../../lib/calculations';
import { EntregasDiaPanel } from '../entregas/EntregasDiaPanel';
import { EntregaQuickModal } from '../entregas/EntregaQuickModal';
import type { ReventaCliente, ReventaCadete } from '@/types/database';

interface ClientesTabProps {
  clientesHook: {
    clientes: ReventaCliente[];
    loading: boolean;
    crearCliente: (nombre: string) => Promise<{ success: boolean; error?: string }>;
    actualizarCliente: (id: string, nombre: string) => Promise<{ success: boolean; error?: string }>;
    eliminarCliente: (id: string) => Promise<{ success: boolean; error?: string }>;
    desbloquearCliente: (id: string) => Promise<{ success: boolean; error?: string }>;
    refetch: () => Promise<void>;
  };
  saldosHook: {
    saldosMap: Record<string, number>;
    registrarAjusteEntrega: (params: any) => Promise<{ success: boolean; error?: string }>;
    refetch: () => Promise<void>;
  };
  productosHook: {
    productos: any[];
    productosActivos: any[];
  };
  cadetesHook: {
    cadetes: ReventaCadete[];
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface PedidoDia {
  id: string;
  cliente_id: string;
  fecha_entrega: string;
  entregado: boolean;
  items: Array<{
    cantidad: number;
    reventa_productos: { precio: number };
  }>;
}

export function ClientesTab({
  clientesHook,
  saldosHook,
  productosHook,
  cadetesHook,
  showToast,
}: ClientesTabProps) {
  const { clientes, loading, crearCliente, actualizarCliente, eliminarCliente, desbloquearCliente } = clientesHook;
  const { saldosMap, registrarAjusteEntrega } = saldosHook;
  const { productosActivos } = productosHook;
  const { cadetes } = cadetesHook;

  // Estado
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');
  const [fechaEntregas, setFechaEntregas] = useState(() => formatDate(new Date()));
  const [pedidosDia, setPedidosDia] = useState<PedidoDia[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);

  // Modal de entrega rápida
  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [entregaSeleccionada, setEntregaSeleccionada] = useState<{
    pedidoId: string;
    clienteId: string;
    clienteNombre: string;
    totalPedido: number;
    saldoPrevio: number;
  } | null>(null);

  // Cargar pedidos del día
  const cargarPedidosDia = useCallback(async () => {
    setLoadingPedidos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id, cliente_id, fecha_entrega, entregado, items:reventa_pedido_items(cantidad, reventa_productos(precio))')
        .eq('fecha_entrega', fechaEntregas);

      if (error) throw error;
      setPedidosDia(data ?? []);
    } catch (err) {
      console.error('Error cargando pedidos:', err);
      showToast('Error al cargar pedidos del día', 'error');
    } finally {
      setLoadingPedidos(false);
    }
  }, [fechaEntregas, showToast]);

  useEffect(() => {
    void cargarPedidosDia();
  }, [cargarPedidosDia]);

  // Calcular total de cada pedido
  const pedidosConTotal = useMemo(() => {
    return pedidosDia.map((pedido) => ({
      ...pedido,
      totalPedido: pedido.items.reduce(
        (acc, item) => acc + item.cantidad * item.reventa_productos.precio,
        0
      ),
    }));
  }, [pedidosDia]);

  // Handlers
  const handleCrearCliente = async () => {
    if (!nuevoNombre.trim()) return;

    const result = await crearCliente(nuevoNombre);
    if (result.success) {
      showToast('Cliente creado exitosamente', 'success');
      setNuevoNombre('');
    } else {
      showToast(result.error ?? 'Error al crear cliente', 'error');
    }
  };

  const handleActualizarCliente = async () => {
    if (!editandoId || !editandoNombre.trim()) return;

    const result = await actualizarCliente(editandoId, editandoNombre);
    if (result.success) {
      showToast('Cliente actualizado', 'success');
      setEditandoId(null);
      setEditandoNombre('');
    } else {
      showToast(result.error ?? 'Error al actualizar cliente', 'error');
    }
  };

  const handleEliminarCliente = async (id: string, nombre: string) => {
    if (!confirm(`¿Eliminar al cliente "${nombre}"?`)) return;

    const result = await eliminarCliente(id);
    if (result.success) {
      showToast('Cliente eliminado', 'success');
    } else {
      showToast(result.error ?? 'Error al eliminar cliente', 'error');
    }
  };

  const handleDesbloquearCliente = async (id: string) => {
    const result = await desbloquearCliente(id);
    if (result.success) {
      showToast('Cliente desbloqueado', 'success');
    } else {
      showToast(result.error ?? 'Error al desbloquear cliente', 'error');
    }
  };

  const handleAbrirEntrega = (pedidoId: string, clienteId: string) => {
    const pedido = pedidosConTotal.find((p) => p.id === pedidoId);
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!pedido || !cliente) return;

    const saldoPrevio = saldosMap[clienteId] ?? 0;

    setEntregaSeleccionada({
      pedidoId,
      clienteId,
      clienteNombre: cliente.nombre,
      totalPedido: pedido.totalPedido,
      saldoPrevio,
    });
    setEntregaModalOpen(true);
  };

  const handleConfirmarEntrega = async (params: {
    montoPagado: number;
    cadeteId: string;
    nota: string;
  }) => {
    if (!entregaSeleccionada) return;

    try {
      // 1. Marcar pedido como entregado
      const { error: updateError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update({
          entregado: true,
          cadete_id: params.cadeteId || null,
        })
        .eq('id', entregaSeleccionada.pedidoId);

      if (updateError) throw updateError;

      // 2. Registrar ajuste de saldo
      await registrarAjusteEntrega({
        clienteId: entregaSeleccionada.clienteId,
        fechaPedido: fechaEntregas,
        montoPagado: params.montoPagado,
        totalPedido: entregaSeleccionada.totalPedido,
        saldoPrevio: entregaSeleccionada.saldoPrevio,
      });

      showToast('Entrega registrada exitosamente', 'success');
      await cargarPedidosDia();
      setEntregaModalOpen(false);
      setEntregaSeleccionada(null);
    } catch (err) {
      console.error('Error confirmando entrega:', err);
      showToast('Error al confirmar entrega', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sección de gestión de clientes */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Clientes
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              {clientes.length} {clientes.length === 1 ? 'cliente' : 'clientes'}
            </h2>
          </div>
          <div className="flex-1" />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Nombre del nuevo cliente"
              className="input-field"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleCrearCliente()}
            />
            <button
              type="button"
              className="btn-primary flex items-center gap-2"
              onClick={() => void handleCrearCliente()}
            >
              <Plus size={16} />
              Agregar
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando...</p>
        ) : (
          <div className="space-y-2">
            {clientes.map((cliente) => {
              const saldo = saldosMap[cliente.id] ?? 0;
              const esEdicion = editandoId === cliente.id;

              return (
                <div
                  key={cliente.id}
                  className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                >
                  {esEdicion ? (
                    <>
                      <input
                        type="text"
                        className="input-field flex-1"
                        value={editandoNombre}
                        onChange={(e) => setEditandoNombre(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleActualizarCliente()}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => void handleActualizarCliente()}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        className="btn-secondary text-sm"
                        onClick={() => {
                          setEditandoId(null);
                          setEditandoNombre('');
                        }}
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 font-medium text-primary-dark dark:text-white">
                        {cliente.nombre}
                      </span>

                      {/* Badge de saldo */}
                      {Math.abs(saldo) > 0.01 && (
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            saldo > 0
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                              : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                          }`}
                        >
                          {saldo > 0 ? 'A favor: ' : 'Deuda: '}
                          {formatCurrency(Math.abs(saldo))}
                        </span>
                      )}

                      {/* Badge de bloqueado */}
                      {cliente.bloqueado && (
                        <button
                          type="button"
                          onClick={() => void handleDesbloquearCliente(cliente.id)}
                          className="rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                          title={cliente.bloqueado_razon ?? 'Cliente bloqueado'}
                        >
                          🔒 Bloqueado
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditandoId(cliente.id);
                          setEditandoNombre(cliente.nombre);
                        }}
                        className="rounded p-1 hover:bg-primary/10"
                      >
                        <Pencil size={16} className="text-primary" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEliminarCliente(cliente.id, cliente.nombre)}
                        className="rounded p-1 hover:bg-red-100"
                      >
                        <Trash2 size={16} className="text-red-600" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Panel de entregas del día */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Entregas
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              Pedidos del día
            </h2>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-primary-dark dark:text-white">Fecha</label>
            <input
              type="date"
              className="input-field"
              value={fechaEntregas}
              onChange={(e) => setFechaEntregas(e.target.value)}
            />
          </div>
        </div>

        {loadingPedidos ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando pedidos...
          </p>
        ) : (
          <EntregasDiaPanel
            fecha={fechaEntregas}
            pedidos={pedidosConTotal}
            clientes={clientes}
            saldosMap={saldosMap}
            onVerEditar={(pedidoId, clienteId) => {
              // TODO: Implementar modal de edición de pedido
              showToast('Edición de pedido - Por implementar', 'info');
            }}
            onEntregar={handleAbrirEntrega}
            onDesbloquearCliente={handleDesbloquearCliente}
          />
        )}
      </div>

      {/* Modal de entrega rápida */}
      {entregaSeleccionada && (
        <EntregaQuickModal
          isOpen={entregaModalOpen}
          onClose={() => {
            setEntregaModalOpen(false);
            setEntregaSeleccionada(null);
          }}
          clienteNombre={entregaSeleccionada.clienteNombre}
          totalPedido={entregaSeleccionada.totalPedido}
          saldoPrevio={entregaSeleccionada.saldoPrevio}
          cadetes={cadetes}
          onConfirmar={handleConfirmarEntrega}
        />
      )}
    </div>
  );
}
