'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDate } from '../../lib/dates';
import { EntregasDiaPanel } from '../entregas/EntregasDiaPanel';
import { EntregaQuickModal } from '../entregas/EntregaQuickModal';
import type { ReventaCadete, ReventaCliente } from '@/types/database';

interface PedidosTabProps {
  clientesHook: {
    clientes: ReventaCliente[];
    desbloquearCliente: (id: string) => Promise<{ success: boolean; error?: string }>;
  };
  saldosHook: {
    saldosMap: Record<string, number>;
    registrarAjusteEntrega: (params: any) => Promise<{ success: boolean; error?: string }>;
    refetch: () => Promise<void>;
  };
  productosHook: {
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
  monto_pagado?: number | null;
  saldo_previo?: number | null;
  items: Array<{
    cantidad: number;
    reventa_productos: { nombre: string; precio: number };
  }>;
}

export function PedidosTab({
  clientesHook,
  saldosHook,
  productosHook,
  cadetesHook,
  showToast,
}: PedidosTabProps) {
  const { clientes, desbloquearCliente } = clientesHook;
  const { saldosMap, registrarAjusteEntrega, refetch } = saldosHook;
  const { productosActivos } = productosHook;
  const { cadetes } = cadetesHook;

  const [fechaEntregas, setFechaEntregas] = useState(() => formatDate(new Date()));
  const [pedidosDia, setPedidosDia] = useState<PedidoDia[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);

  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [entregaSeleccionada, setEntregaSeleccionada] = useState<{
    clienteId: string;
    clienteNombre: string;
    saldoPrevio: number;
  } | null>(null);
  const [entregaFecha, setEntregaFecha] = useState(() => formatDate(new Date()));
  const [entregaPedidoId, setEntregaPedidoId] = useState<string | null>(null);
  const [entregaPedidoEntregado, setEntregaPedidoEntregado] = useState(false);
  const [entregaItems, setEntregaItems] = useState<Array<{ producto_id: string; cantidad: number | ''; precio: number }>>([]);
  const [entregaLoadingPedido, setEntregaLoadingPedido] = useState(false);
  const [entregaPedidoEncontrado, setEntregaPedidoEncontrado] = useState(false);
  const [revertirTarget, setRevertirTarget] = useState<{
    pedidoId: string;
    clienteId: string;
    clienteNombre: string;
  } | null>(null);

  const productosOrdenados = useMemo(
    () => productosActivos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [productosActivos]
  );

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const cargarPedidosDia = useCallback(async () => {
    if (!isValidDateString(fechaEntregas)) {
      setPedidosDia([]);
      setLoadingPedidos(false);
      return;
    }

    setLoadingPedidos(true);
    try {
      const baseSelect =
        'id, cliente_id, fecha_entrega, entregado, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))';
      const withPagosSelect =
        'id, cliente_id, fecha_entrega, entregado, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))';

      let { data, error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect)
        .eq('fecha_entrega', fechaEntregas);

      if (error) {
        const message = (error as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const fallback = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select(baseSelect)
            .eq('fecha_entrega', fechaEntregas);
          error = fallback.error;
          data = fallback.data;
        }
      }

      if (error) throw error;
      setPedidosDia(data ?? []);
    } catch (err) {
      console.error('Error cargando pedidos:', err);
      showToast('Error al cargar pedidos del dia', 'error');
    } finally {
      setLoadingPedidos(false);
    }
  }, [fechaEntregas, isValidDateString, showToast]);

  useEffect(() => {
    void cargarPedidosDia();
  }, [cargarPedidosDia]);

  const pedidosConTotal = useMemo(() => {
    return pedidosDia.map((pedido) => ({
      ...pedido,
      totalPedido: pedido.items.reduce(
        (acc, item) => acc + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
        0
      ),
    }));
  }, [pedidosDia]);

  const entregaTotalPedido = useMemo(
    () =>
      entregaItems.reduce((acc, item) => {
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + Number(item.precio ?? 0) * cantidad;
      }, 0),
    [entregaItems]
  );

  const cargarPedidoEntrega = useCallback(
    async (clienteId: string, fecha: string) => {
      if (!isValidDateString(fecha)) {
        setEntregaPedidoId(null);
        setEntregaPedidoEncontrado(false);
        setEntregaPedidoEntregado(false);
        setEntregaItems([]);
        setEntregaLoadingPedido(false);
        return;
      }

      setEntregaLoadingPedido(true);
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, entregado, items:reventa_pedido_items(producto_id, cantidad, reventa_productos(precio))')
          .eq('cliente_id', clienteId)
          .eq('fecha_entrega', fecha)
          .maybeSingle();

        if (error) throw error;

        if (!data?.id) {
          setEntregaPedidoId(null);
          setEntregaPedidoEncontrado(false);
          setEntregaPedidoEntregado(false);
          setEntregaItems([]);
          return;
        }

        const items = (data.items ?? []).map((item: any) => ({
          producto_id: item.producto_id,
          cantidad: item.cantidad,
          precio: Number(item.reventa_productos?.precio ?? 0),
        }));

        setEntregaPedidoId(data.id);
        setEntregaPedidoEncontrado(true);
        setEntregaPedidoEntregado(Boolean(data.entregado));
        setEntregaItems(items);
      } catch (err) {
        console.error('Error cargando pedido para entrega:', err);
        showToast('No se pudo cargar el pedido.', 'error');
        setEntregaPedidoId(null);
        setEntregaPedidoEncontrado(false);
        setEntregaPedidoEntregado(false);
        setEntregaItems([]);
      } finally {
        setEntregaLoadingPedido(false);
      }
    },
    [isValidDateString, showToast]
  );

  useEffect(() => {
    if (!entregaModalOpen || !entregaSeleccionada) return;
    void cargarPedidoEntrega(entregaSeleccionada.clienteId, entregaFecha);
  }, [entregaModalOpen, entregaSeleccionada, entregaFecha, cargarPedidoEntrega]);

  const addEntregaItem = useCallback(() => {
    setEntregaItems((prev) => [...prev, { producto_id: '', cantidad: '', precio: 0 }]);
  }, []);

  const removeEntregaItem = useCallback((index: number) => {
    setEntregaItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateEntregaItem = useCallback(
    (index: number, field: 'producto_id' | 'cantidad', value: string) => {
      setEntregaItems((prev) =>
        prev.map((item, i) => {
          if (i !== index) return item;
          if (field === 'producto_id') {
            const producto = productosActivos.find((p) => p.id === value);
            return {
              ...item,
              producto_id: value,
              precio: Number(producto?.precio ?? 0),
            };
          }
          return {
            ...item,
            cantidad: value === '' ? '' : Number(value),
          };
        })
      );
    },
    [productosActivos]
  );

  const handleAbrirEntrega = (pedidoId: string, clienteId: string) => {
    const pedido = pedidosConTotal.find((p) => p.id === pedidoId);
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!pedido || !cliente) return;

    const saldoPrevio = saldosMap[clienteId] ?? 0;

    setEntregaSeleccionada({
      clienteId,
      clienteNombre: cliente.nombre,
      saldoPrevio,
    });
    setEntregaFecha(pedido.fecha_entrega);
    setEntregaModalOpen(true);
  };

  const handleRevertirEntrega = async () => {
    if (!revertirTarget) return;
    try {
      const revertPayload: Record<string, any> = {
        entregado: false,
        cadete_id: null,
        monto_pagado: null,
        saldo_previo: null,
      };
      let { error: updateError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update(revertPayload)
        .eq('id', revertirTarget.pedidoId);

      if (updateError) {
        const message = (updateError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const retry = await (supabase as any)
            .from('reventa_pedidos_dia')
            .update({
              entregado: false,
              cadete_id: null,
            })
            .eq('id', revertirTarget.pedidoId);
          updateError = retry.error;
        }
      }

      if (updateError) throw updateError;

      const { error: deleteError } = await (supabase as any)
        .from('reventa_pagos_ajustes')
        .delete()
        .eq('cliente_id', revertirTarget.clienteId)
        .eq('pedido_fecha', fechaEntregas);

      if (deleteError) throw deleteError;

      await refetch();
      await cargarPedidosDia();
      showToast('Entrega revertida.', 'success');
      setRevertirTarget(null);
    } catch (err) {
      console.error('Error revirtiendo entrega:', err);
      showToast('No se pudo revertir la entrega.', 'error');
    }
  };

  const handleConfirmarEntrega = async (params: {
    montoPagado: number;
    cadeteId: string;
    nota: string;
    fecha: string;
    items: Array<{ producto_id: string; cantidad: number }>;
  }) => {
    if (!entregaSeleccionada || !entregaPedidoId) return;
    if (entregaPedidoEntregado) {
      showToast('El pedido ya fue entregado. Reverti la entrega para cargarlo de nuevo.', 'info');
      return;
    }

    try {
      const { error: deleteItemsError } = await (supabase as any)
        .from('reventa_pedido_items')
        .delete()
        .eq('pedido_id', entregaPedidoId);

      if (deleteItemsError) throw deleteItemsError;

      const { error: insertItemsError } = await (supabase as any)
        .from('reventa_pedido_items')
        .insert(
          params.items.map((item) => ({
            pedido_id: entregaPedidoId,
            producto_id: item.producto_id,
            cantidad: item.cantidad,
          }))
        );

      if (insertItemsError) throw insertItemsError;

      const updatePayload: Record<string, any> = {
        entregado: true,
        cadete_id: params.cadeteId || null,
        monto_pagado: params.montoPagado,
        saldo_previo: entregaSeleccionada.saldoPrevio,
      };
      let { error: updateError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update(updatePayload)
        .eq('id', entregaPedidoId);

      if (updateError) {
        const message = (updateError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const retry = await (supabase as any)
            .from('reventa_pedidos_dia')
            .update({
              entregado: true,
              cadete_id: params.cadeteId || null,
            })
            .eq('id', entregaPedidoId);
          updateError = retry.error;
        }
      }

      if (updateError) throw updateError;

      await registrarAjusteEntrega({
        clienteId: entregaSeleccionada.clienteId,
        fechaPedido: params.fecha,
        montoPagado: params.montoPagado,
        totalPedido: entregaTotalPedido,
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

  const handleDesbloquearCliente = async (clienteId: string) => {
    const result = await desbloquearCliente(clienteId);
    if (result.success) {
      showToast('Cliente desbloqueado', 'success');
    } else {
      showToast(result.error ?? 'Error al desbloquear cliente', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Pedidos
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              Pedidos del dia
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
            onEntregar={handleAbrirEntrega}
            onRevertir={(pedidoId, clienteId) => {
              const cliente = clientes.find((c) => c.id === clienteId);
              setRevertirTarget({
                pedidoId,
                clienteId,
                clienteNombre: cliente?.nombre ?? 'cliente',
              });
            }}
            onDesbloquearCliente={handleDesbloquearCliente}
          />
        )}
      </div>

      {revertirTarget && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                Revertir entrega
              </h3>
              <button
                type="button"
                onClick={() => setRevertirTarget(null)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              Revertir entrega del pedido de &quot;{revertirTarget.clienteNombre}&quot;?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setRevertirTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="btn-primary" onClick={() => void handleRevertirEntrega()}>
                Revertir entrega
              </button>
            </div>
          </div>
        </div>
      )}

      {entregaSeleccionada && (
        <EntregaQuickModal
          isOpen={entregaModalOpen}
          onClose={() => {
            setEntregaModalOpen(false);
            setEntregaSeleccionada(null);
            setEntregaPedidoId(null);
            setEntregaPedidoEncontrado(false);
            setEntregaPedidoEntregado(false);
            setEntregaItems([]);
          }}
          clienteNombre={entregaSeleccionada.clienteNombre}
          totalPedido={entregaTotalPedido}
          saldoPrevio={entregaSeleccionada.saldoPrevio}
          cadetes={cadetes}
          fecha={entregaFecha}
          onFechaChange={setEntregaFecha}
          items={entregaItems}
          productos={productosOrdenados}
          loadingPedido={entregaLoadingPedido}
          pedidoEncontrado={entregaPedidoEncontrado}
          pedidoEntregado={entregaPedidoEntregado}
          onAddItem={addEntregaItem}
          onRemoveItem={removeEntregaItem}
          onUpdateItem={updateEntregaItem}
          onConfirmar={handleConfirmarEntrega}
        />
      )}
    </div>
  );
}
