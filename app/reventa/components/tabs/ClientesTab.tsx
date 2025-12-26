'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { formatDate, formatDateDisplay, getNextMonthDates, getNextMonthLabel } from '../../lib/dates';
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
    reventa_productos: { nombre: string; precio: number };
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
  const [searchClientes, setSearchClientes] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');
  const [fechaEntregas, setFechaEntregas] = useState(() => formatDate(new Date()));
  const [pedidosDia, setPedidosDia] = useState<PedidoDia[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);
  const [prearmModalOpen, setPrearmModalOpen] = useState(false);
  const [prearmCliente, setPrearmCliente] = useState<ReventaCliente | null>(null);
  const [prearmItems, setPrearmItems] = useState<Array<{ producto_id: string; cantidad: number | '' }>>([]);
  const [prearmLoading, setPrearmLoading] = useState(false);
  const [prearmSaving, setPrearmSaving] = useState(false);
  const [prearmadoMap, setPrearmadoMap] = useState<Record<string, boolean>>({});
  const [prearmadoLoading, setPrearmadoLoading] = useState(false);

  // Modal de entrega rápida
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

  const prearmMesLabel = useMemo(() => getNextMonthLabel(), []);
  const productosOrdenados = useMemo(
    () => productosActivos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [productosActivos]
  );
  const clientesFiltrados = useMemo(() => {
    const term = searchClientes.trim().toLowerCase();
    if (!term) return clientes;
    return clientes.filter((cliente) => cliente.nombre.toLowerCase().includes(term));
  }, [clientes, searchClientes]);
  const prearmTotal = useMemo(
    () =>
      prearmItems.reduce((acc, item) => {
        const producto = productosOrdenados.find((p) => p.id === item.producto_id);
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + (producto ? Number(producto.precio ?? 0) : 0) * cantidad;
      }, 0),
    [prearmItems, productosOrdenados]
  );

  // Cargar pedidos del día
  const cargarPedidosDia = useCallback(async () => {
    setLoadingPedidos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id, cliente_id, fecha_entrega, entregado, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))')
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

  useEffect(() => {
    const fetchPrearmado = async () => {
      if (!clientes.length) {
        setPrearmadoMap({});
        return;
      }
      setPrearmadoLoading(true);
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_plantillas')
          .select('cliente_id');

        if (error) throw error;

        const nextMap: Record<string, boolean> = {};
        (data ?? []).forEach((row: any) => {
          if (row?.cliente_id) nextMap[row.cliente_id] = true;
        });
        setPrearmadoMap(nextMap);
      } catch (err) {
        console.error('Error cargando prearmados:', err);
        showToast('No se pudo cargar el estado de prearmados.', 'error');
      } finally {
        setPrearmadoLoading(false);
      }
    };

    void fetchPrearmado();
  }, [clientes, showToast]);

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
  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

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

  const openPrearmModal = useCallback(
    async (cliente: ReventaCliente) => {
      if (!productosOrdenados.length) {
        showToast('No hay productos activos para prearmar.', 'info');
        return;
      }

      setPrearmCliente(cliente);
      setPrearmItems([]);
      setPrearmModalOpen(true);
      setPrearmLoading(true);

      try {
        const { data, error } = await (supabase as any)
          .from('reventa_plantillas')
          .select('id, reventa_plantilla_items (producto_id, cantidad)')
          .eq('cliente_id', cliente.id)
          .maybeSingle();

        if (error) throw error;

        const items = (data?.reventa_plantilla_items ?? []).map((item: any) => ({
          producto_id: item.producto_id,
          cantidad: item.cantidad,
        }));

        setPrearmItems(items);
      } catch (err) {
        console.error('Error cargando prearmado:', err);
        showToast('No se pudo cargar el prearmado.', 'error');
      } finally {
        setPrearmLoading(false);
      }
    },
    [productosOrdenados, showToast]
  );

  const closePrearmModal = useCallback(() => {
    setPrearmModalOpen(false);
    setPrearmCliente(null);
    setPrearmItems([]);
  }, []);

  const addPrearmItem = useCallback(() => {
    setPrearmItems((prev) => [...prev, { producto_id: '', cantidad: '' }]);
  }, []);

  const removePrearmItem = useCallback((index: number) => {
    setPrearmItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updatePrearmItem = useCallback(
    (index: number, field: 'producto_id' | 'cantidad', value: string) => {
      setPrearmItems((prev) =>
        prev.map((item, i) =>
          i === index
            ? {
                ...item,
                [field]: field === 'cantidad' ? (value === '' ? '' : Number(value)) : value,
              }
            : item
        )
      );
    },
    []
  );

  const handleGuardarPrearmado = useCallback(async () => {
    if (!prearmCliente) return;

    const cleanItems = prearmItems
      .filter((item) => item.producto_id && Number(item.cantidad) > 0)
      .map((item) => ({
        producto_id: item.producto_id,
        cantidad: Number(item.cantidad),
      }));

    if (!cleanItems.length) {
      showToast('Agrega al menos un producto.', 'info');
      return;
    }

    setPrearmSaving(true);
    try {
      const { data: plantillaRow, error: plantillaError } = await (supabase as any)
        .from('reventa_plantillas')
        .upsert({ cliente_id: prearmCliente.id }, { onConflict: 'cliente_id' })
        .select('id')
        .single();

      if (plantillaError) throw plantillaError;

      const plantillaId = plantillaRow?.id;
      if (!plantillaId) throw new Error('No se pudo guardar la plantilla');

      const { error: deletePlantillaItemsError } = await (supabase as any)
        .from('reventa_plantilla_items')
        .delete()
        .eq('plantilla_id', plantillaId);

      if (deletePlantillaItemsError) throw deletePlantillaItemsError;

      const { error: insertPlantillaItemsError } = await (supabase as any)
        .from('reventa_plantilla_items')
        .insert(cleanItems.map((item) => ({ ...item, plantilla_id: plantillaId })));

      if (insertPlantillaItemsError) throw insertPlantillaItemsError;

      const fechas = getNextMonthDates();
      const pedidosPayload = fechas.map((fecha) => ({
        cliente_id: prearmCliente.id,
        fecha_entrega: fecha,
      }));

      const { data: pedidosRows, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .upsert(pedidosPayload, { onConflict: 'cliente_id,fecha_entrega' })
        .select('id, fecha_entrega');

      if (pedidosError) throw pedidosError;

      const pedidos = pedidosRows ?? [];
      const pedidoIds = pedidos.map((row: any) => row.id);

      if (pedidoIds.length) {
        const { error: deleteItemsError } = await (supabase as any)
          .from('reventa_pedido_items')
          .delete()
          .in('pedido_id', pedidoIds);

        if (deleteItemsError) throw deleteItemsError;

        const pedidosItemsPayload = pedidos.flatMap((pedido: any) =>
          cleanItems.map((item) => ({
            pedido_id: pedido.id,
            producto_id: item.producto_id,
            cantidad: item.cantidad,
          }))
        );

        const { error: insertItemsError } = await (supabase as any)
          .from('reventa_pedido_items')
          .insert(pedidosItemsPayload);

        if (insertItemsError) throw insertItemsError;
      }

      showToast(`Prearmado guardado para ${prearmMesLabel}.`, 'success');
      setPrearmadoMap((prev) => ({ ...prev, [prearmCliente.id]: true }));
      closePrearmModal();
    } catch (err) {
      console.error('Error guardando prearmado:', err);
      showToast('No se pudo guardar el prearmado.', 'error');
    } finally {
      setPrearmSaving(false);
    }
  }, [prearmCliente, prearmItems, prearmMesLabel, showToast, closePrearmModal]);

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
      clienteId,
      clienteNombre: cliente.nombre,
      saldoPrevio,
    });
    setEntregaFecha(pedido.fecha_entrega);
    setEntregaModalOpen(true);
  };

  const handleAbrirEntregaCliente = (clienteId: string) => {
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!cliente) return;
    const saldoPrevio = saldosMap[clienteId] ?? 0;
    setEntregaSeleccionada({
      clienteId,
      clienteNombre: cliente.nombre,
      saldoPrevio,
    });
    setEntregaFecha(formatDate(new Date()));
    setEntregaModalOpen(true);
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
      showToast('El pedido ya fue entregado. Revertí la entrega para cargarlo de nuevo.', 'info');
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

      // 1. Marcar pedido como entregado
      const { error: updateError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update({
          entregado: true,
          cadete_id: params.cadeteId || null,
        })
        .eq('id', entregaPedidoId);

      if (updateError) throw updateError;

      // 2. Registrar ajuste de saldo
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
              placeholder="Buscar cliente"
              className="input-field"
              value={searchClientes}
              onChange={(e) => setSearchClientes(e.target.value)}
            />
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
            {clientesFiltrados.map((cliente) => {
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
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditandoId(cliente.id);
                            setEditandoNombre(cliente.nombre);
                          }}
                          className="rounded p-1 hover:bg-primary/10"
                          title="Editar"
                        >
                          <Pencil size={16} className="text-primary" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleEliminarCliente(cliente.id, cliente.nombre)}
                          className="rounded p-1 hover:bg-red-100"
                          title="Eliminar"
                        >
                          <Trash2 size={16} className="text-red-600" />
                        </button>
                      </div>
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

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className={`group rounded-full px-3 py-1 text-xs font-semibold transition ${
                            prearmadoMap[cliente.id]
                              ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/40 dark:text-green-200'
                              : 'bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-100'
                          }`}
                          onClick={() => void openPrearmModal(cliente)}
                          disabled={prearmadoLoading}
                        >
                          {prearmadoMap[cliente.id] ? (
                            <>
                              <span className="group-hover:hidden">Mes de {prearmMesLabel} prearmado</span>
                              <span className="hidden group-hover:inline">Editar mes prearmado</span>
                            </>
                          ) : (
                            `Prearmar ${prearmMesLabel} siguiente`
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn-secondary text-xs"
                          onClick={() => handleAbrirEntregaCliente(cliente.id)}
                        >
                          Entregar pedido
                        </button>
                      </div>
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

      {prearmModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-start justify-center bg-black/70 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="space-y-1">
                <p className="text-sm uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Prearmar mes siguiente
                </p>
                <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                  {prearmCliente?.nombre ?? 'Cliente'} - {prearmMesLabel}
                </h3>
              </div>
              <div className="flex-1" />
              <button
                type="button"
                onClick={closePrearmModal}
                className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            {prearmLoading ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando...</p>
            ) : (
              <>
                <div className="mb-3 flex justify-end">
                  <button type="button" className="btn-primary" onClick={addPrearmItem}>
                    Agregar producto
                  </button>
                </div>
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-primary-dark dark:text-white">
                        <th className="px-4 py-2 font-semibold">Producto</th>
                        <th className="px-4 py-2 font-semibold">Cantidad</th>
                        <th className="px-4 py-2 font-semibold">Precio</th>
                        <th className="px-4 py-2 font-semibold">Subtotal</th>
                        <th className="px-4 py-2 font-semibold text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prearmItems.length === 0 ? (
                        <tr>
                          <td className="px-4 py-3 text-primary-dark/70 dark:text-dark-text-secondary" colSpan={5}>
                            Sin productos cargados.
                          </td>
                        </tr>
                      ) : (
                        prearmItems.map((item, index) => {
                          const producto = productosOrdenados.find((p) => p.id === item.producto_id);
                          const subtotal =
                            (producto ? Number(producto.precio ?? 0) : 0) *
                            (item.cantidad === '' ? 0 : Number(item.cantidad));
                          return (
                            <tr key={`${item.producto_id}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                              <td className="px-4 py-2">
                                <select
                                  className="input-field"
                                  value={item.producto_id}
                                  onChange={(e) => updatePrearmItem(index, 'producto_id', e.target.value)}
                                >
                                  <option value="">Selecciona producto</option>
                                  {productosOrdenados.map((prod) => (
                                    <option key={prod.id} value={prod.id}>
                                      {prod.nombre}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-4 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  step="1"
                                  className="input-field"
                                  value={item.cantidad}
                                  onChange={(e) => updatePrearmItem(index, 'cantidad', e.target.value)}
                                />
                              </td>
                              <td className="px-4 py-2 text-primary-dark dark:text-white">
                                {formatCurrency(producto?.precio ?? 0)}
                              </td>
                              <td className="px-4 py-2 text-primary-dark dark:text-white">
                                {formatCurrency(subtotal)}
                              </td>
                              <td className="px-4 py-2 text-right">
                                <button
                                  type="button"
                                  className="btn-secondary text-sm"
                                  onClick={() => removePrearmItem(index)}
                                >
                                  Quitar
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex justify-end gap-3">
                  <div className="mr-auto flex items-center gap-2 text-sm font-semibold text-primary-dark dark:text-white">
                    <span>Total:</span>
                    <span>{formatCurrency(prearmTotal)}</span>
                  </div>
                  <button type="button" className="btn-secondary" onClick={closePrearmModal} disabled={prearmSaving}>
                    Cancelar
                  </button>
                  <button type="button" className="btn-primary" onClick={() => void handleGuardarPrearmado()} disabled={prearmSaving}>
                    {prearmSaving ? 'Guardando...' : 'Guardar prearmado'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
