'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumberInput, stripNonDigits } from '@/lib/format';
import { EntregasDiaPanel } from '../entregas/EntregasDiaPanel';
import type { ReventaCadete, ReventaCliente } from '@/types/database';

interface PedidosTabProps {
  clientesHook: {
    clientes: ReventaCliente[];
  };
  cadetesHook: {
    cadetes: ReventaCadete[];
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

interface EgresoCadete {
  id: string;
  egreso_reventa?: number | null;
  cadete_id: string;
  fecha: string;
  monto: number;
  monto_entregado?: number | null;
  egreso_realizado?: boolean | null;
  created_at: string;
}

export function PedidosTab({
  clientesHook,
  cadetesHook,
  saldosHook,
  tipo,
  showToast,
}: PedidosTabProps) {
  const { clientes } = clientesHook;
  const { cadetes } = cadetesHook;
  const { refetch, saldosMap } = saldosHook;
  const esLocal = tipo === 'local';

  const [fechaEntregas, setFechaEntregas] = useState('');
  const [pedidosDia, setPedidosDia] = useState<PedidoDia[]>([]);
  const [egresosDia, setEgresosDia] = useState<EgresoCadete[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);
  const [egresoModalOpen, setEgresoModalOpen] = useState(false);
  const [egresoTarget, setEgresoTarget] = useState<{
    egresoId: string;
    egresoNumero?: number | null;
    cadeteId: string;
    cadeteNombre: string;
    fecha: string;
    montoEntregado: number;
    egresoRealizado: boolean;
  } | null>(null);
  const [egresoMontoGastado, setEgresoMontoGastado] = useState('');
  const [egresoSaving, setEgresoSaving] = useState(false);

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

      if (!esLocal) {
        let egresosQuery = (supabase as any)
          .from('reventa_egresos')
          .select('id, egreso_reventa, cadete_id, fecha, monto, monto_entregado, egreso_realizado, created_at')
          .not('cadete_id', 'is', null);

        if (fechaEntregas && isValidDateString(fechaEntregas)) {
          egresosQuery = egresosQuery.eq('fecha', fechaEntregas);
        }

        const { data: egresosData, error: egresosError } = await egresosQuery;
        if (egresosError) {
          console.error('Error cargando egresos:', egresosError);
          setEgresosDia([]);
        } else {
          setEgresosDia(egresosData ?? []);
        }
      } else {
        setEgresosDia([]);
      }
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

  const egresosPorCadeteFecha = useMemo(() => {
    const map: Record<string, EgresoCadete> = {};
    egresosDia.forEach((egreso) => {
      if (!egreso.cadete_id || !egreso.fecha) return;
      const key = `${egreso.cadete_id}-${egreso.fecha}`;
      const actual = map[key];
      if (!actual) {
        map[key] = egreso;
        return;
      }
      const actualPendiente = !actual.egreso_realizado;
      const nuevoPendiente = !egreso.egreso_realizado;
      if (nuevoPendiente && !actualPendiente) {
        map[key] = egreso;
        return;
      }
      if (actualPendiente && !nuevoPendiente) {
        return;
      }
      if ((egreso.created_at ?? '') > (actual.created_at ?? '')) {
        map[key] = egreso;
      }
    });
    return map;
  }, [egresosDia]);

  const pedidosLocal = useMemo(
    () => pedidosConTotal.filter((pedido) => pedido.entregado && !pedido.cadete_id),
    [pedidosConTotal]
  );
  const pedidosCadete = useMemo(
    () => pedidosConTotal.filter((pedido) => pedido.cadete_id),
    [pedidosConTotal]
  );
  const pedidosMostrar = esLocal ? pedidosLocal : pedidosCadete;
  const tituloPanel = esLocal ? 'Pedidos entregados en local' : 'Envios';
  const egresoPreview = useMemo(() => {
    const monto = Number(egresoMontoGastado);
    if (!egresoTarget || !Number.isFinite(monto) || monto < 0) {
      return null;
    }
    const diferencia = egresoTarget.montoEntregado - monto;
    return {
      diferencia,
      estado: Math.abs(diferencia) < 0.01 ? 'completo' : diferencia > 0 ? 'devuelve' : 'reintegro',
    };
  }, [egresoMontoGastado, egresoTarget]);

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

  const handleAbrirEgreso = (pedido: PedidoDia & { totalPedido: number }) => {
    if (!pedido.entregado) {
      showToast('Primero registra la entrega.', 'info');
      return;
    }
    if (!pedido.cadete_id) {
      showToast('El pedido no tiene cadete asignado.', 'info');
      return;
    }
    const key = `${pedido.cadete_id}-${pedido.fecha_entrega}`;
    const egreso = egresosPorCadeteFecha[key];
    if (!egreso) {
      showToast('No hay egresos pendientes para este cadete en esa fecha.', 'info');
      return;
    }
    if (egreso.egreso_realizado) {
      showToast('El egreso ya fue realizado.', 'info');
      return;
    }

    const cadete = cadetes.find((c) => c.id === pedido.cadete_id);
    setEgresoTarget({
      egresoId: egreso.id,
      egresoNumero: egreso.egreso_reventa ?? null,
      cadeteId: egreso.cadete_id,
      cadeteNombre: cadete?.nombre ?? 'Cadete',
      fecha: egreso.fecha,
      montoEntregado: Number(egreso.monto_entregado ?? 0),
      egresoRealizado: Boolean(egreso.egreso_realizado),
    });
    setEgresoMontoGastado('');
    setEgresoModalOpen(true);
  };

  const handleConfirmarEgreso = async () => {
    if (!egresoTarget) return;
    const monto = Number(egresoMontoGastado);
    if (!Number.isFinite(monto) || monto < 0) {
      showToast('Ingresa un monto valido.', 'info');
      return;
    }

    setEgresoSaving(true);
    try {
      const { error: updateError } = await (supabase as any)
        .from('reventa_egresos')
        .update({
          monto,
          egreso_realizado: true,
        })
        .eq('id', egresoTarget.egresoId);

      if (updateError) throw updateError;

      await cargarPedidosDia();
      showToast('Egreso registrado.', 'success');
      setEgresoModalOpen(false);
      setEgresoTarget(null);
    } catch (err) {
      console.error('Error registrando egreso:', err);
      showToast('No se pudo registrar el egreso.', 'error');
    } finally {
      setEgresoSaving(false);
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

  const getEgresoEstado = useCallback(
    (pedido: PedidoDia) => {
      if (!pedido.cadete_id) return null;
      const key = `${pedido.cadete_id}-${pedido.fecha_entrega}`;
      const egreso = egresosPorCadeteFecha[key];
      if (!egreso || !egreso.egreso_realizado) return null;
      return { texto: 'Egreso realizado', completo: true };
    },
    [egresosPorCadeteFecha]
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
            filtrarEntregados={esLocal}
            obtenerEstadoEnvio={(pedido) => {
              if (!pedido.entregado) return 0;
              if (esLocal) {
                if (pedido.monto_pagado !== null && pedido.monto_pagado !== undefined) return 2;
                return 1;
              }
              if (pedido.cadete_id) {
                const key = `${pedido.cadete_id}-${pedido.fecha_entrega}`;
                const egreso = egresosPorCadeteFecha[key];
                if (egreso?.egreso_realizado) return 2;
              }
              return 1;
            }}
            obtenerPagoEstado={(pedido) => (esLocal ? getPagoEstado(pedido) : getEgresoEstado(pedido))}
            onRegistrarEntrega={!esLocal ? handleRegistrarEntrega : undefined}
            onRegistrarPago={!esLocal ? handleAbrirEgreso : undefined}
            registrarPagoLabel={!esLocal ? 'Registrar gasto' : undefined}
            estadoEnvioFinalLabel={!esLocal ? 'Egreso realizado' : undefined}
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

      {egresoModalOpen && egresoTarget && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                Registrar gasto
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEgresoModalOpen(false);
                  setEgresoTarget(null);
                }}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-3 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              <div>
                <span className="font-semibold text-primary-dark dark:text-white">Cadete:</span>{' '}
                {egresoTarget.cadeteNombre}
              </div>
              <div>
                <span className="font-semibold text-primary-dark dark:text-white">Fecha:</span>{' '}
                {egresoTarget.fecha}
              </div>
              <div>
                <span className="font-semibold text-primary-dark dark:text-white">Monto entregado:</span>{' '}
                {formatCurrency(egresoTarget.montoEntregado)}
              </div>
              {egresoTarget.egresoNumero ? (
                <div>
                  <span className="font-semibold text-primary-dark dark:text-white">Egreso:</span>{' '}
                  E{egresoTarget.egresoNumero}
                </div>
              ) : null}
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-white">
                Monto gastado
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field w-full"
                value={formatNumberInput(egresoMontoGastado)}
                onChange={(e) => setEgresoMontoGastado(stripNonDigits(e.target.value))}
                placeholder="0"
                autoFocus
              />
            </div>

            {egresoPreview && (
              <div
                className={`mt-3 rounded-md border p-3 text-sm ${
                  egresoPreview.estado === 'completo'
                    ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300'
                    : egresoPreview.estado === 'devuelve'
                      ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300'
                      : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
                }`}
              >
                {egresoPreview.estado === 'completo' && <div className="font-semibold">Sin devolucion</div>}
                {egresoPreview.estado === 'devuelve' && (
                  <div className="font-semibold">Devuelve: {formatCurrency(egresoPreview.diferencia)}</div>
                )}
                {egresoPreview.estado === 'reintegro' && (
                  <div className="font-semibold">Reintegro: {formatCurrency(Math.abs(egresoPreview.diferencia))}</div>
                )}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setEgresoModalOpen(false);
                  setEgresoTarget(null);
                }}
                disabled={egresoSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleConfirmarEgreso()}
                disabled={egresoSaving || !egresoPreview}
              >
                {egresoSaving ? 'Registrando...' : 'Registrar gasto'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
