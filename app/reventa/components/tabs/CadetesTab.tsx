'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, History } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { ReventaCadete } from '@/types/database';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatDateDisplay } from '../../lib/dates';

interface CadetesTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
    loading: boolean;
    crearCadete: (nombre: string) => Promise<{ success: boolean; error?: string }>;
    actualizarCadete: (id: string, nombre: string) => Promise<{ success: boolean; error?: string }>;
    eliminarCadete: (id: string) => Promise<{ success: boolean; error?: string }>;
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export function CadetesTab({ cadetesHook, showToast }: CadetesTabProps) {
  const { cadetes, loading, crearCadete, actualizarCadete, eliminarCadete } = cadetesHook;

  const [nuevoNombre, setNuevoNombre] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');
  const [historialCadete, setHistorialCadete] = useState<ReventaCadete | null>(null);
  const [historialLoading, setHistorialLoading] = useState(false);
  const [historialPedidos, setHistorialPedidos] = useState<
    Array<{
      id: string;
      pedido_reventa?: number | null;
      fecha_entrega: string;
      cliente_id: string;
      monto_pagado?: number | null;
      saldo_previo?: number | null;
      cliente?: { nombre?: string | null } | null;
      items: Array<{ cantidad: number; reventa_productos: { nombre: string; precio: number } }>;
    }>
  >([]);
  const [historialFechaFiltro, setHistorialFechaFiltro] = useState('');
  const [historialEgresos, setHistorialEgresos] = useState<
    Array<{
      id: string;
      fecha: string;
      egreso_reventa?: number | null;
      concepto: string;
      monto: number;
      monto_entregado?: number | null;
      egreso_realizado?: boolean | null;
      observaciones?: string | null;
      created_at: string;
    }>
  >([]);
  const [enviosEnCursoMap, setEnviosEnCursoMap] = useState<Record<string, boolean>>({});
  const [egresosEnCursoMap, setEgresosEnCursoMap] = useState<Record<string, boolean>>({});
  const [enviosLoading, setEnviosLoading] = useState(false);

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const historialPedidosFiltrados = useMemo(() => {
    if (!historialFechaFiltro || !isValidDateString(historialFechaFiltro)) {
      return historialPedidos;
    }
    return historialPedidos.filter((pedido) => pedido.fecha_entrega === historialFechaFiltro);
  }, [historialFechaFiltro, historialPedidos, isValidDateString]);

  const historialEgresosFiltrados = useMemo(() => {
    if (!historialFechaFiltro || !isValidDateString(historialFechaFiltro)) {
      return historialEgresos;
    }
    return historialEgresos.filter((egreso) => egreso.fecha === historialFechaFiltro);
  }, [historialEgresos, historialFechaFiltro, isValidDateString]);

  const historialMovimientos = useMemo(() => {
    const movimientos: Array<{
      tipo: 'pedido' | 'egreso';
      fecha: string;
      created_at?: string;
      pedido?: (typeof historialPedidosFiltrados)[number];
      egreso?: (typeof historialEgresosFiltrados)[number];
    }> = [];

    historialPedidosFiltrados.forEach((pedido) => {
      movimientos.push({
        tipo: 'pedido',
        fecha: pedido.fecha_entrega,
        created_at: (pedido as any).created_at ?? '',
        pedido,
      });
    });

    historialEgresosFiltrados.forEach((egreso) => {
      movimientos.push({
        tipo: 'egreso',
        fecha: egreso.fecha,
        created_at: egreso.created_at,
        egreso,
      });
    });

    movimientos.sort((a, b) => {
      if (a.fecha !== b.fecha) {
        return a.fecha > b.fecha ? -1 : 1;
      }
      return (a.created_at ?? '') > (b.created_at ?? '') ? -1 : 1;
    });

    return movimientos;
  }, [historialPedidosFiltrados, historialEgresosFiltrados]);

  const cargarEnviosEnCurso = useCallback(async () => {
    setEnviosLoading(true);
    try {
      const [enviosResponse, egresosResponse] = await Promise.all([
        (supabase as any)
          .from('reventa_pedidos_dia')
          .select('cadete_id')
          .not('cadete_id', 'is', null)
          .eq('entregado', false),
        (supabase as any)
          .from('reventa_egresos')
          .select('cadete_id')
          .not('cadete_id', 'is', null)
          .eq('egreso_realizado', false),
      ]);

      if (enviosResponse.error) throw enviosResponse.error;
      const nextEnvios: Record<string, boolean> = {};
      (enviosResponse.data ?? []).forEach((row: any) => {
        if (row?.cadete_id) nextEnvios[row.cadete_id] = true;
      });
      setEnviosEnCursoMap(nextEnvios);

      if (egresosResponse.error) {
        const message = (egresosResponse.error as any)?.message ?? '';
        if (message.toLowerCase().includes('egreso_realizado')) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('cadete_id, monto')
            .not('cadete_id', 'is', null);
          if (fallback.error) throw fallback.error;
          const nextEgresos: Record<string, boolean> = {};
          (fallback.data ?? []).forEach((row: any) => {
            if (!row?.cadete_id) return;
            const monto = Number(row?.monto ?? 0);
            if (monto <= 0) nextEgresos[row.cadete_id] = true;
          });
          setEgresosEnCursoMap(nextEgresos);
        } else {
          throw egresosResponse.error;
        }
      } else {
        const nextEgresos: Record<string, boolean> = {};
        (egresosResponse.data ?? []).forEach((row: any) => {
          if (row?.cadete_id) nextEgresos[row.cadete_id] = true;
        });
        setEgresosEnCursoMap(nextEgresos);
      }
    } catch (err) {
      console.error('Error cargando envios en curso:', err);
      setEnviosEnCursoMap({});
      setEgresosEnCursoMap({});
    } finally {
      setEnviosLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarEnviosEnCurso();
  }, [cargarEnviosEnCurso, cadetes.length]);

  const openHistorialCadete = useCallback(
    async (cadete: ReventaCadete) => {
      setHistorialCadete(cadete);
      setHistorialLoading(true);
      setHistorialFechaFiltro('');
      try {
        const pedidosResponse = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, pedido_reventa, fecha_entrega, cliente_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))')
          .eq('cadete_id', cadete.id)
          .eq('entregado', true)
          .order('fecha_entrega', { ascending: false });

        if (pedidosResponse.error) throw pedidosResponse.error;

        const pedidos = pedidosResponse.data ?? [];
        const clienteIds = Array.from(
          new Set((pedidos ?? []).map((pedido: any) => pedido?.cliente_id).filter(Boolean))
        );
        let clientesMap: Record<string, string> = {};

        if (clienteIds.length > 0) {
          const clientesResponse = await (supabase as any)
            .from('reventa_clientes')
            .select('id, nombre')
            .in('id', clienteIds);

          if (clientesResponse.error) {
            console.error('Error cargando clientes del cadete:', clientesResponse.error);
          } else {
            clientesMap = (clientesResponse.data ?? []).reduce((acc: Record<string, string>, row: any) => {
              if (row?.id) acc[row.id] = row?.nombre ?? '';
              return acc;
            }, {});
          }
        }

        const pedidosConCliente = pedidos.map((pedido: any) => ({
          ...pedido,
          cliente: { nombre: clientesMap[pedido.cliente_id] ?? 'Cliente' },
        }));
        setHistorialPedidos(pedidosConCliente);

        const egresosResponse = await (supabase as any)
          .from('reventa_egresos')
          .select('id, egreso_reventa, fecha, concepto, monto, monto_entregado, egreso_realizado, observaciones, created_at')
          .eq('cadete_id', cadete.id)
          .order('fecha', { ascending: false })
          .order('created_at', { ascending: false });

        if (egresosResponse.error) {
          const message = (egresosResponse.error as any)?.message ?? '';
          if (message.toLowerCase().includes('egreso_realizado') || message.toLowerCase().includes('egreso_reventa')) {
            const fallback = await (supabase as any)
              .from('reventa_egresos')
              .select('id, fecha, concepto, monto, monto_entregado, observaciones, created_at')
              .eq('cadete_id', cadete.id)
              .order('fecha', { ascending: false })
              .order('created_at', { ascending: false });
            if (fallback.error) {
              console.error('Error cargando egresos del cadete:', fallback.error);
              setHistorialEgresos([]);
            } else {
              const normalizados = (fallback.data ?? []).map((row: any) => ({
                ...row,
                egreso_realizado: Number(row?.monto ?? 0) > 0,
              }));
              setHistorialEgresos(normalizados);
            }
          } else {
            console.error('Error cargando egresos del cadete:', egresosResponse.error);
            setHistorialEgresos([]);
          }
        } else {
          setHistorialEgresos(egresosResponse.data ?? []);
        }
      } catch (err) {
        console.error('Error cargando historial de cadetes:', err);
        showToast('No se pudo cargar el historial.', 'error');
        setHistorialPedidos([]);
        setHistorialEgresos([]);
      } finally {
        setHistorialLoading(false);
      }
    },
    [showToast]
  );

  const handleCrearCadete = async () => {
    if (!nuevoNombre.trim()) return;

    const result = await crearCadete(nuevoNombre);
    if (result.success) {
      showToast('Cadete creado exitosamente', 'success');
      setNuevoNombre('');
    } else {
      showToast(result.error ?? 'Error al crear cadete', 'error');
    }
  };

  const handleActualizarCadete = async () => {
    if (!editandoId || !editandoNombre.trim()) return;

    const result = await actualizarCadete(editandoId, editandoNombre);
    if (result.success) {
      showToast('Cadete actualizado', 'success');
      setEditandoId(null);
      setEditandoNombre('');
    } else {
      showToast(result.error ?? 'Error al actualizar cadete', 'error');
    }
  };

  const handleEliminarCadete = async (id: string, nombre: string) => {
    if (!confirm(`Eliminar al cadete "${nombre}"?`)) return;

    const result = await eliminarCadete(id);
    if (result.success) {
      showToast('Cadete eliminado', 'success');
    } else {
      showToast(result.error ?? 'Error al eliminar cadete', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Cadetes
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              {formatNumber(cadetes.length)} {cadetes.length === 1 ? 'cadete' : 'cadetes'}
            </h2>
          </div>
          <div className="flex-1" />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Nombre del nuevo cadete"
              className="input-field"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleCrearCadete()}
            />
            <button
              type="button"
              className="btn-primary flex items-center gap-2"
              onClick={() => void handleCrearCadete()}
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
            {cadetes.map((cadete) => {
              const esEdicion = editandoId === cadete.id;
              const tieneEnvioEnCurso = enviosEnCursoMap[cadete.id] ?? false;
              const tieneEgresoEnCurso = egresosEnCursoMap[cadete.id] ?? false;
              const tieneActividadEnCurso = tieneEnvioEnCurso || tieneEgresoEnCurso;

              return (
                <div
                  key={cadete.id}
                  className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                >
                  {esEdicion ? (
                    <>
                      <input
                        type="text"
                        className="input-field flex-1"
                        value={editandoNombre}
                        onChange={(e) => setEditandoNombre(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleActualizarCadete()}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => void handleActualizarCadete()}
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
                      <button
                        type="button"
                        onClick={() => {
                          setEditandoId(cadete.id);
                          setEditandoNombre(cadete.nombre);
                        }}
                        className="rounded p-1 hover:bg-primary/10"
                        title="Editar"
                      >
                        <Pencil size={16} className="text-primary" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEliminarCadete(cadete.id, cadete.nombre)}
                        className="rounded p-1 hover:bg-red-100"
                        title="Eliminar"
                      >
                        <Trash2 size={16} className="text-red-600" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void openHistorialCadete(cadete)}
                        className="rounded p-1 text-primary-dark hover:bg-primary/10"
                        title="Historial"
                        aria-label="Historial"
                      >
                        <History size={16} />
                      </button>
                      <span className="flex-1 font-medium text-primary-dark dark:text-white">
                        {cadete.nombre}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          enviosLoading
                            ? 'bg-primary/10 text-primary-dark dark:text-white'
                            : tieneActividadEnCurso
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                              : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                        }`}
                      >
                        {enviosLoading
                          ? 'Verificando envíos'
                          : tieneActividadEnCurso
                            ? 'Con envíos o egresos en curso'
                            : 'Sin envíos ni egresos en curso'}
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {historialCadete && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[100000] flex items-start justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="flex w-full max-w-5xl max-h-[90vh] flex-col rounded-2xl bg-white p-3 shadow-2xl dark:bg-dark-card">
            <div className="mb-2 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Historial de entregas
                </p>
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                  {historialCadete.nombre}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-primary-dark dark:text-white">Fecha</label>
                  <input
                    type="date"
                    className="input-field text-sm"
                    value={historialFechaFiltro}
                    onChange={(e) => setHistorialFechaFiltro(e.target.value)}
                  />
                  <button
                    type="button"
                    className="mt-1 text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                    onClick={() => setHistorialFechaFiltro('')}
                  >
                    Ver todas
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHistorialCadete(null);
                    setHistorialPedidos([]);
                  }}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  X
                </button>
              </div>
            </div>

            {historialLoading ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando historial...</p>
            ) : historialMovimientos.length === 0 ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                No hay movimientos registrados.
              </p>
            ) : (
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="space-y-2">
                  {historialMovimientos.map((movimiento) => {
                    if (movimiento.tipo === 'pedido' && movimiento.pedido) {
                      const pedido = movimiento.pedido;
                      const totalPedido = (pedido.items ?? []).reduce(
                        (acc, item) => acc + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
                        0
                      );
                      const saldoPrevio = Number(pedido.saldo_previo ?? 0);
                      const totalEsperado = totalPedido - saldoPrevio;
                      const montoPagado = pedido.monto_pagado;
                      const diferencia =
                        montoPagado !== null && montoPagado !== undefined ? montoPagado - totalEsperado : null;
                      const estadoPago =
                        diferencia === null
                          ? 'Sin pago'
                          : Math.abs(diferencia) < 0.01
                            ? 'Al dia'
                            : diferencia < 0
                              ? 'Con deuda'
                              : 'A favor';
                      const clienteNombre = pedido.cliente?.nombre ?? 'Cliente';

                      return (
                        <div key={`pedido-${pedido.id}`} className="rounded-xl border border-primary/15 bg-primary/5 p-2 dark:border-dark-border dark:bg-dark-bg">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <div className="space-y-1">
                              <div className="text-sm font-semibold text-primary-dark dark:text-white">
                                {pedido.pedido_reventa ? `R${pedido.pedido_reventa}` : 'Pedido'}
                              </div>
                              <div className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                                Fecha: {formatDateDisplay(pedido.fecha_entrega)}
                              </div>
                              <div className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                                Cliente: {clienteNombre}
                              </div>
                            </div>
                            <div className="text-right text-xs">
                              <div className="text-primary-dark/70 dark:text-dark-text-secondary">
                                Total pedido: {formatCurrency(totalPedido)}
                              </div>
                              <div className="text-primary-dark/70 dark:text-dark-text-secondary">
                                Saldo previo: {formatCurrency(saldoPrevio)}
                              </div>
                              <div className="font-semibold text-primary-dark dark:text-white">
                                Total esperado: {formatCurrency(totalEsperado)}
                              </div>
                            </div>
                            <div className="text-right text-xs">
                              <div className="text-primary-dark/70 dark:text-dark-text-secondary">
                                Pagado: {montoPagado !== null && montoPagado !== undefined ? formatCurrency(montoPagado) : '--'}
                              </div>
                              <div className="font-semibold text-primary-dark dark:text-white">
                                Estado: {estadoPago}
                              </div>
                            </div>
                          </div>

                          {pedido.items?.length ? (
                            <div className="mt-2 rounded-lg border border-primary/10 bg-white p-2 text-xs text-primary-dark dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
                              <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                                Detalle
                              </p>
                              <div className="space-y-1">
                                {pedido.items.map((item, index) => (
                                  <div key={`${pedido.id}-${index}`} className="flex items-center justify-between">
                                    <span>{item.reventa_productos?.nombre ?? 'Producto'}</span>
                                    <span className="font-semibold">
                                      {formatCurrency(item.reventa_productos?.precio ?? 0)} x{formatNumber(item.cantidad)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    }

                    if (movimiento.tipo === 'egreso' && movimiento.egreso) {
                      const egreso = movimiento.egreso;
                      const montoEntregado = Number(egreso.monto_entregado ?? 0);
                      const montoGastado = Number(egreso.monto ?? 0);
                      const diferencia = montoEntregado - montoGastado;

                      return (
                        <div
                          key={`egreso-${egreso.id}`}
                          className="rounded-xl border border-primary/15 bg-white p-2 text-xs text-primary-dark dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 font-semibold">
                                <span>{egreso.concepto}</span>
                                {egreso.egreso_reventa ? (
                                  <span className="text-[11px] font-semibold text-primary-dark/70 dark:text-dark-text-secondary">
                                    E{egreso.egreso_reventa}
                                  </span>
                                ) : null}
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    egreso.egreso_realizado
                                      ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                  }`}
                                >
                                  {egreso.egreso_realizado ? 'Realizado' : 'Pendiente'}
                                </span>
                              </div>
                              <div className="text-primary-dark/60 dark:text-dark-text-secondary">
                                Fecha: {formatDateDisplay(egreso.fecha)}
                              </div>
                              {egreso.observaciones ? (
                                <div className="text-primary-dark/60 dark:text-dark-text-secondary">
                                  {egreso.observaciones}
                                </div>
                              ) : null}
                            </div>
                            <div className="text-right">
                              <div className="text-primary-dark/70 dark:text-dark-text-secondary">
                                Entregado: {formatCurrency(montoEntregado)}
                              </div>
                              <div className="text-primary-dark/70 dark:text-dark-text-secondary">
                                Gastado: {formatCurrency(montoGastado)}
                              </div>
                              {egreso.egreso_realizado && Math.abs(diferencia) > 0.01 ? (
                                <div className="font-semibold text-primary-dark dark:text-white">
                                  {diferencia > 0 ? 'Devuelve' : 'Reintegro'}: {formatCurrency(Math.abs(diferencia))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return null;
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
