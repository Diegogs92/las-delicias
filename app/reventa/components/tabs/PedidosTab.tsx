'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumberInput, stripNonDigits } from '@/lib/format';
import { calcularDiferenciaPago } from '../../lib/calculations';
import { EntregasDiaPanel } from '../entregas/EntregasDiaPanel';
import type { ReventaCliente } from '@/types/database';

interface PedidosTabProps {
  clientesHook: {
    clientes: ReventaCliente[];
  };
  saldosHook: {
    saldosMap: Record<string, number>;
    registrarAjusteEntrega: (params: {
      pedidoId?: string | null;
      clienteId: string;
      fechaPedido: string;
      montoPagado: number;
      totalPedido: number;
      saldoPrevio: number;
    }) => Promise<{ success: boolean; error?: string }>;
    refetch: () => Promise<void>;
  };
  tipo: 'local' | 'enviados';
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface PedidoDia {
  id: string;
  cliente_id: string;
  pedido_reventa?: number | null;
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
  const { refetch, saldosMap, registrarAjusteEntrega } = saldosHook;
  const esLocal = tipo === 'local';

  const [fechaEntregas, setFechaEntregas] = useState('');
  const [pedidosDia, setPedidosDia] = useState<PedidoDia[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);
  const [pagoModalOpen, setPagoModalOpen] = useState(false);
  const [pagoTarget, setPagoTarget] = useState<{
    pedidoId: string;
    clienteId: string;
    clienteNombre: string;
    pedidoFecha: string;
    totalPedido: number;
    montoPagadoActual: number;
  } | null>(null);
  const [pagoMonto, setPagoMonto] = useState('');
  const [pagoSaving, setPagoSaving] = useState(false);

  const [revertirTarget, setRevertirTarget] = useState<{
    pedidoId: string;
    clienteId: string;
    clienteNombre: string;
    pedidoFecha: string;
  } | null>(null);
  const [eliminarTarget, setEliminarTarget] = useState<{
    pedidoId: string;
    clienteId: string;
    clienteNombre: string;
    pedidoFecha: string;
  } | null>(null);
  const [eliminarSaving, setEliminarSaving] = useState(false);

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const cargarPedidosDia = useCallback(async () => {
    setLoadingPedidos(true);
    try {
      const baseSelect =
        'id, cliente_id, pedido_reventa, fecha_entrega, entregado, cadete_id, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))';
      const withPagosSelect =
        'id, cliente_id, pedido_reventa, fecha_entrega, entregado, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))';

      let query = (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect);

      if (fechaEntregas && isValidDateString(fechaEntregas)) {
        query = query.eq('fecha_entrega', fechaEntregas);
      }

      let { data, error } = await query;

      if (error) {
        const message = (error as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          let fallbackQuery = (supabase as any)
            .from('reventa_pedidos_dia')
            .select(baseSelect);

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
  }, [esLocal, fechaEntregas, isValidDateString, showToast]);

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
    () => pedidosConTotal.filter((pedido) => pedido.cadete_id !== null && pedido.cadete_id !== undefined),
    [pedidosConTotal]
  );
  const pedidosMostrar = esLocal ? pedidosLocal : pedidosCadete;
  const tituloPanel = esLocal ? 'Pedidos entregados en local' : 'Envíos';
  const saldoPrevioPago = pagoTarget ? (saldosMap[pagoTarget.clienteId] ?? 0) : 0;
  const totalEsperadoPago = pagoTarget
    ? pagoTarget.totalPedido - saldoPrevioPago - pagoTarget.montoPagadoActual
    : 0;
  const pagoPreview = useMemo(() => {
    const monto = Number(pagoMonto);
    if (!pagoTarget || !Number.isFinite(monto) || monto <= 0) {
      return null;
    }

    return calcularDiferenciaPago(monto, totalEsperadoPago);
  }, [pagoMonto, pagoTarget, totalEsperadoPago]);

  const handleRegistrarEntrega = async (pedido: PedidoDia & { totalPedido: number }) => {
    if (pedido.entregado) return;
    try {
      const { error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update({ entregado: true })
        .eq('id', pedido.id);

      if (error) throw error;
      await cargarPedidosDia();
      showToast('Entrega registrada.', 'success');
    } catch (err) {
      console.error('Error registrando entrega:', err);
      showToast('No se pudo registrar la entrega.', 'error');
    }
  };

  const handleAbrirPago = async (pedido: PedidoDia & { totalPedido: number }) => {
    if (!pedido.entregado) {
      try {
        const { error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .update({ entregado: true })
          .eq('id', pedido.id);
        if (error) throw error;
        await cargarPedidosDia();
      } catch (err) {
        console.error('Error marcando entrega:', err);
        showToast('No se pudo marcar la entrega.', 'error');
        return;
      }
    }
    const cliente = clientes.find((c) => c.id === pedido.cliente_id);
    setPagoTarget({
      pedidoId: pedido.id,
      clienteId: pedido.cliente_id,
      clienteNombre: cliente?.nombre ?? 'cliente',
      pedidoFecha: pedido.fecha_entrega,
      totalPedido: pedido.totalPedido,
      montoPagadoActual: Number(pedido.monto_pagado ?? 0),
    });
    setPagoMonto('');
    setPagoModalOpen(true);
  };

  const handleConfirmarPago = async () => {
    if (!pagoTarget) return;
    const monto = Number(pagoMonto);
    if (!Number.isFinite(monto) || monto <= 0) {
      showToast('Ingresa un monto valido.', 'info');
      return;
    }
    if (monto - totalEsperadoPago > 0.01) {
      showToast('El monto supera el saldo pendiente.', 'info');
      return;
    }

    setPagoSaving(true);
    try {
      const montoPagadoTotal = pagoTarget.montoPagadoActual + monto;
      if (pagoTarget.pedidoId) {
        const { error: deleteError } = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('pedido_id', pagoTarget.pedidoId);
        if (deleteError) throw deleteError;
      }
      const resultado = await registrarAjusteEntrega({
        pedidoId: pagoTarget.pedidoId,
        clienteId: pagoTarget.clienteId,
        fechaPedido: pagoTarget.pedidoFecha,
        montoPagado: montoPagadoTotal,
        totalPedido: pagoTarget.totalPedido,
        saldoPrevio: saldoPrevioPago,
      });

      if (!resultado.success) {
        throw new Error(resultado.error ?? 'No se pudo registrar el pago.');
      }

      const { error: updateError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update({
          monto_pagado: montoPagadoTotal,
          saldo_previo: saldoPrevioPago,
        })
        .eq('id', pagoTarget.pedidoId);

      if (updateError) throw updateError;

      await refetch();
      await cargarPedidosDia();
      showToast('Pago registrado.', 'success');
      setPagoModalOpen(false);
      setPagoTarget(null);
    } catch (err) {
      console.error('Error registrando pago:', err);
      showToast('No se pudo registrar el pago.', 'error');
    } finally {
      setPagoSaving(false);
    }
  };

  const getPagoEstado = useCallback(
    (pedido: PedidoDia & { totalPedido: number }) => {
      if (pedido.monto_pagado === null || pedido.monto_pagado === undefined) {
        return null;
      }
      const saldoPrevio = pedido.saldo_previo ?? (saldosMap[pedido.cliente_id] ?? 0);
      const totalEsperado = pedido.totalPedido - saldoPrevio;
      const diferencia = Number(pedido.monto_pagado) - totalEsperado;
      const completo = Math.abs(diferencia) < 0.01;
      return {
        texto: completo ? 'Pagado completamente' : 'Pagado parcialmente',
        completo,
      };
    },
    [saldosMap]
  );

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
      }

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
      } else {
        const legacyDelete = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('cliente_id', revertirTarget.clienteId)
          .eq('pedido_fecha', revertirTarget.pedidoFecha)
          .is('pedido_id', null);
        if (legacyDelete.error) {
          const message = (legacyDelete.error as any)?.message ?? '';
          if (message.toLowerCase().includes('pedido_id')) {
            const fallback = await (supabase as any)
              .from('reventa_pagos_ajustes')
              .delete()
              .eq('cliente_id', revertirTarget.clienteId)
              .eq('pedido_fecha', revertirTarget.pedidoFecha);
            deleteError = fallback.error;
          } else {
            deleteError = legacyDelete.error;
          }
        }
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

  const handleEliminarPedido = async () => {
    if (!eliminarTarget) return;
    setEliminarSaving(true);
    try {
      const { error: deleteItemsError } = await (supabase as any)
        .from('reventa_pedido_items')
        .delete()
        .eq('pedido_id', eliminarTarget.pedidoId);
      if (deleteItemsError) throw deleteItemsError;

      const { error: deleteMovimientosError } = await (supabase as any)
        .from('reventa_pedido_movimientos')
        .delete()
        .eq('pedido_id', eliminarTarget.pedidoId);
      if (deleteMovimientosError) throw deleteMovimientosError;

      let deletePagosError: any = null;
      if (eliminarTarget.pedidoId) {
        const deleteResponse = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('pedido_id', eliminarTarget.pedidoId);
        deletePagosError = deleteResponse.error;
      }

      if (deletePagosError) {
        const message = (deletePagosError as any)?.message ?? '';
        if (message.toLowerCase().includes('pedido_id')) {
          const fallback = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .delete()
            .eq('cliente_id', eliminarTarget.clienteId)
            .eq('pedido_fecha', eliminarTarget.pedidoFecha);
          deletePagosError = fallback.error;
        }
      } else {
        const legacyDelete = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('cliente_id', eliminarTarget.clienteId)
          .eq('pedido_fecha', eliminarTarget.pedidoFecha)
          .is('pedido_id', null);
        if (legacyDelete.error) {
          const message = (legacyDelete.error as any)?.message ?? '';
          if (message.toLowerCase().includes('pedido_id')) {
            const fallback = await (supabase as any)
              .from('reventa_pagos_ajustes')
              .delete()
              .eq('cliente_id', eliminarTarget.clienteId)
              .eq('pedido_fecha', eliminarTarget.pedidoFecha);
            deletePagosError = fallback.error;
          } else {
            deletePagosError = legacyDelete.error;
          }
        }
      }

      if (deletePagosError) throw deletePagosError;

      const { error: deletePedidoError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .delete()
        .eq('id', eliminarTarget.pedidoId);
      if (deletePedidoError) throw deletePedidoError;

      await refetch();
      await cargarPedidosDia();
      showToast('Pedido eliminado.', 'success');
      setEliminarTarget(null);
    } catch (err) {
      console.error('Error eliminando pedido:', err);
      showToast('No se pudo eliminar el pedido.', 'error');
    } finally {
      setEliminarSaving(false);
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
            filtrarEntregados={esLocal}
            obtenerEstadoEnvio={(pedido) => {
              if (!pedido.entregado) return 0;
              if (pedido.monto_pagado !== null && pedido.monto_pagado !== undefined) return 2;
              return 1;
            }}
            obtenerPagoEstado={(pedido) => getPagoEstado(pedido)}
            onRegistrarEntrega={!esLocal ? handleRegistrarEntrega : undefined}
            onRegistrarPago={!esLocal ? (pedido) => void handleAbrirPago(pedido) : undefined}
            onEliminar={(pedido) => {
              const cliente = clientes.find((c) => c.id === pedido.cliente_id);
              setEliminarTarget({
                pedidoId: pedido.id,
                clienteId: pedido.cliente_id,
                clienteNombre: cliente?.nombre ?? 'cliente',
                pedidoFecha: pedido.fecha_entrega,
              });
            }}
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
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-primary-dark dark:text-white">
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
            <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
              Revertir entrega del pedido de &quot;{revertirTarget.clienteNombre}&quot;?
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className="btn-secondary text-sm" onClick={() => setRevertirTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="btn-primary text-sm" onClick={() => void handleRevertirEntrega()}>
                Revertir
              </button>
            </div>
          </div>
        </div>
      )}

      {pagoModalOpen && pagoTarget && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-primary-dark dark:text-white">
                Registrar pago
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPagoModalOpen(false);
                  setPagoTarget(null);
                }}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-2 text-xs text-primary-dark/70 dark:text-dark-text-secondary">
              <div className="flex justify-between">
                <span className="font-semibold text-primary-dark dark:text-white">Cliente:</span>
                <span>{pagoTarget.clienteNombre}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-primary-dark dark:text-white">Total pedido:</span>
                <span>{formatCurrency(pagoTarget.totalPedido)}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-primary-dark dark:text-white">Saldo previo:</span>
                <span>{formatCurrency(saldoPrevioPago)}</span>
              </div>
              {pagoTarget.montoPagadoActual > 0 ? (
                <div className="flex justify-between">
                  <span className="font-semibold text-primary-dark dark:text-white">Pagado previamente:</span>
                  <span>{formatCurrency(pagoTarget.montoPagadoActual)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-primary/20 pt-2 dark:border-dark-border">
                <span className="font-semibold text-primary-dark dark:text-white">Saldo pendiente:</span>
                <span className="font-bold text-primary dark:text-primary-light">{formatCurrency(totalEsperadoPago)}</span>
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-primary-dark dark:text-white">
                Monto recibido
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field w-full"
                value={formatNumberInput(pagoMonto)}
                onChange={(e) => setPagoMonto(stripNonDigits(e.target.value))}
                placeholder="0"
                autoFocus
              />
            </div>

            {pagoPreview && (
              <div
                className={`mt-2.5 rounded-md border p-2.5 text-xs ${
                  pagoPreview.estado === 'completo'
                    ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300'
                    : pagoPreview.estado === 'a_favor'
                      ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300'
                      : 'border-amber-300 bg-amber-50 text-primary-dark dark:border-amber-700 dark:bg-amber-900/20 dark:text-white'
                }`}
              >
                {pagoPreview.estado === 'completo' && <div className="font-semibold">Pago completo</div>}
                {pagoPreview.estado === 'a_favor' && (
                  <div className="font-semibold">Excedente: {formatCurrency(pagoPreview.diferencia)}</div>
                )}
                {pagoPreview.estado === 'falta' && (
                  <div className="font-semibold">Falta: {formatCurrency(Math.abs(pagoPreview.diferencia))}</div>
                )}
              </div>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => {
                  setPagoModalOpen(false);
                  setPagoTarget(null);
                }}
                disabled={pagoSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm"
                onClick={() => void handleConfirmarPago()}
                disabled={pagoSaving || !pagoPreview}
              >
                {pagoSaving ? 'Registrando...' : 'Registrar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {eliminarTarget && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-primary-dark dark:text-white">
                Eliminar pedido
              </h3>
              <button
                type="button"
                onClick={() => setEliminarTarget(null)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
              Eliminar el pedido de &quot;{eliminarTarget.clienteNombre}&quot;?
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setEliminarTarget(null)}
                disabled={eliminarSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm bg-red-600 hover:bg-red-700"
                onClick={() => void handleEliminarPedido()}
                disabled={eliminarSaving}
              >
                {eliminarSaving ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}


