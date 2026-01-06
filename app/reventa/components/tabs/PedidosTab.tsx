'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { EntregasDiaPanel } from '../entregas/EntregasDiaPanel';
import type { ReventaCliente } from '@/types/database';

interface PedidosTabProps {
  clientesHook: {
    clientes: ReventaCliente[];
  };
  saldosHook: {
    refetch: () => Promise<void>;
  };
  tipo: 'local' | 'enviados';
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface PedidoDia {
  id: string;
  cliente_id: string;
  fecha_entrega: string;
  entregado: boolean;
  cadete_id?: string | null;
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
  tipo,
  showToast,
}: PedidosTabProps) {
  const { clientes } = clientesHook;
  const { refetch } = saldosHook;

  const [fechaEntregas, setFechaEntregas] = useState('');
  const [pedidosDia, setPedidosDia] = useState<PedidoDia[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);

  const [revertirTarget, setRevertirTarget] = useState<{
    pedidoId: string;
    clienteId: string;
    clienteNombre: string;
    pedidoFecha: string;
  } | null>(null);

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const cargarPedidosDia = useCallback(async () => {
    setLoadingPedidos(true);
    try {
      const baseSelect =
        'id, cliente_id, fecha_entrega, entregado, cadete_id, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))';
      const withPagosSelect =
        'id, cliente_id, fecha_entrega, entregado, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))';

      let query = (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect)
        .eq('entregado', true);

      if (fechaEntregas && isValidDateString(fechaEntregas)) {
        query = query.eq('fecha_entrega', fechaEntregas);
      }

      let { data, error } = await query;

      if (error) {
        const message = (error as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          let fallbackQuery = (supabase as any)
            .from('reventa_pedidos_dia')
            .select(baseSelect)
            .eq('entregado', true);

          if (fechaEntregas && isValidDateString(fechaEntregas)) {
            fallbackQuery = fallbackQuery.eq('fecha_entrega', fechaEntregas);
          }

          const fallback = await fallbackQuery;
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

  const pedidosLocal = useMemo(
    () => pedidosConTotal.filter((pedido) => pedido.entregado && !pedido.cadete_id),
    [pedidosConTotal]
  );
  const pedidosCadete = useMemo(
    () => pedidosConTotal.filter((pedido) => pedido.entregado && pedido.cadete_id),
    [pedidosConTotal]
  );
  const esLocal = tipo === 'local';
  const pedidosMostrar = esLocal ? pedidosLocal : pedidosCadete;
  const tituloPanel = esLocal ? 'Pedidos entregados en local' : 'Pedidos enviados';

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

      let deleteError = null;
      if (revertirTarget.pedidoId) {
        const deleteResponse = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('pedido_id', revertirTarget.pedidoId);
        deleteError = deleteResponse.error;
        if (deleteError) {
          const message = (deleteError as any)?.message ?? '';
          if (message.toLowerCase().includes('pedido_id')) {
            const fallback = await (supabase as any)
              .from('reventa_pagos_ajustes')
              .delete()
              .eq('cliente_id', revertirTarget.clienteId)
              .eq('pedido_fecha', revertirTarget.pedidoFecha);
            deleteError = fallback.error;
          }
        }
      } else {
        const fallback = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('cliente_id', revertirTarget.clienteId)
          .eq('pedido_fecha', revertirTarget.pedidoFecha);
        deleteError = fallback.error;
      }

      if (deleteError) throw deleteError;

      const { error: deleteMovimientosError } = await (supabase as any)
        .from('reventa_pedido_movimientos')
        .delete()
        .eq('pedido_id', revertirTarget.pedidoId);

      if (deleteMovimientosError) throw deleteMovimientosError;

      await refetch();
      await cargarPedidosDia();
      showToast('Entrega revertida.', 'success');
      setRevertirTarget(null);
    } catch (err) {
      console.error('Error revirtiendo entrega:', err);
      showToast('No se pudo revertir la entrega.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              {tituloPanel}
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              {tituloPanel}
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
            <button
              type="button"
              className="mt-2 text-xs font-semibold text-primary hover:underline dark:text-primary-light"
              onClick={() => setFechaEntregas('')}
            >
              Ver todas
            </button>
          </div>
        </div>

        {loadingPedidos ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando pedidos...
          </p>
        ) : (
          <EntregasDiaPanel
            fecha={fechaEntregas}
            pedidos={pedidosMostrar}
            clientes={clientes}
            titulo={tituloPanel}
            mostrarTitulo={false}
            mostrarPago={esLocal ? undefined : () => false}
            mostrarEstadoEnvio={!esLocal}
            onRevertir={(pedidoId, clienteId, pedidoFecha) => {
              const cliente = clientes.find((c) => c.id === clienteId);
              setRevertirTarget({
                pedidoId,
                clienteId,
                clienteNombre: cliente?.nombre ?? 'cliente',
                pedidoFecha,
              });
            }}
          />
        )}
      </div>

      {revertirTarget && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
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

    </div>
  );
}
