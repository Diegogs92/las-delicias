'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { Pencil, Trash2, Plus, ChevronRight, ChevronDown, History } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber, formatNumberInput, stripNonDigits } from '@/lib/format';
import {
  formatDate,
  formatDateDisplay,
  getCurrentMonthDates,
  getCurrentMonthLabel,
  getCurrentMonthRange,
  getNextMonthDates,
  getNextMonthLabel,
} from '../../lib/dates';
import { EntregaQuickModal } from '../entregas/EntregaQuickModal';
import type { ReventaCliente, ReventaCadete } from '@/types/database';

const SPECIAL_CLIENTE_NAMES = ['FANZOLATO', 'CANTINA'];
const normalizeClienteNombre = (value: string) => value.trim().toLowerCase();
const SPECIAL_CLIENTE_SET = new Set(SPECIAL_CLIENTE_NAMES.map(normalizeClienteNombre));
const isSpecialCliente = (nombre: string) => SPECIAL_CLIENTE_SET.has(normalizeClienteNombre(nombre));
const isFanzolato = (nombre: string) => normalizeClienteNombre(nombre) === 'fanzolato';

interface DevolucionItem {
  itemId: string;
  productoId: string;
  nombre: string;
  precio: number;
  cantidadOriginal: number;
  cantidadDevolver: number | '';
}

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

export function ClientesTab({
  clientesHook,
  saldosHook,
  productosHook,
  cadetesHook,
  showToast,
}: ClientesTabProps) {
  const { clientes, loading, crearCliente, actualizarCliente, eliminarCliente, desbloquearCliente } = clientesHook;
  const { saldosMap, registrarAjusteEntrega, refetch: refetchSaldos } = saldosHook;
  const { productosActivos } = productosHook;
  const { cadetes } = cadetesHook;

  // Estado
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [searchClientes, setSearchClientes] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');
  const [expandedLetters, setExpandedLetters] = useState<Record<string, boolean>>({});
  const [prearmModalOpen, setPrearmModalOpen] = useState(false);
  const [prearmCliente, setPrearmCliente] = useState<ReventaCliente | null>(null);
  const [prearmItems, setPrearmItems] = useState<Array<{ producto_id: string; cantidad: number | '' }>>([]);
  const [prearmLoading, setPrearmLoading] = useState(false);
  const [prearmSaving, setPrearmSaving] = useState(false);
  const [prearmadoMap, setPrearmadoMap] = useState<Record<string, boolean>>({});
  const [prearmadoLoading, setPrearmadoLoading] = useState(false);
  const [confirmEliminarPrearmadoOpen, setConfirmEliminarPrearmadoOpen] = useState(false);
  const [prearmadoMesActualMap, setPrearmadoMesActualMap] = useState<Record<string, boolean>>({});
  const [prearmadoMesActualLoading, setPrearmadoMesActualLoading] = useState(false);
  const [prearmTarget, setPrearmTarget] = useState<'current' | 'next'>('next');

  // Modal de entrega rápida
  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [entregaTipoModalOpen, setEntregaTipoModalOpen] = useState(false);
  const [entregaPaso, setEntregaPaso] = useState<'inicio' | 'cadete'>('inicio');
  const [entregaModo, setEntregaModo] = useState<'local' | 'cadete' | null>(null);
  const [entregaCadeteId, setEntregaCadeteId] = useState('');
  const [entregaSeleccionada, setEntregaSeleccionada] = useState<{
    clienteId: string;
    clienteNombre: string;
    saldoPrevio: number;
    esEspecial: boolean;
  } | null>(null);
  const [entregaFecha, setEntregaFecha] = useState(() => formatDate(new Date()));
  const [entregaPedidoId, setEntregaPedidoId] = useState<string | null>(null);
  const [entregaPedidoEntregado, setEntregaPedidoEntregado] = useState(false);
  const [entregaPedidoReventa, setEntregaPedidoReventa] = useState<number | null>(null);
  const [entregaItems, setEntregaItems] = useState<Array<{ producto_id: string; cantidad: number | ''; precio: number }>>([]);
  const [entregaLoadingPedido, setEntregaLoadingPedido] = useState(false);
  const [entregaPedidoEncontrado, setEntregaPedidoEncontrado] = useState(false);
  const [devolucionModalOpen, setDevolucionModalOpen] = useState(false);
  const [devolucionCliente, setDevolucionCliente] = useState<ReventaCliente | null>(null);
  const [devolucionFecha, setDevolucionFecha] = useState(() => formatDate(new Date()));
  const [devolucionPedidoId, setDevolucionPedidoId] = useState<string | null>(null);
  const [devolucionPedidoEntregado, setDevolucionPedidoEntregado] = useState(false);
  const [devolucionPedidoEncontrado, setDevolucionPedidoEncontrado] = useState(false);
  const [devolucionItems, setDevolucionItems] = useState<DevolucionItem[]>([]);
  const [devolucionLoading, setDevolucionLoading] = useState(false);
  const [devolucionSaving, setDevolucionSaving] = useState(false);
  const [deleteClienteTarget, setDeleteClienteTarget] = useState<{
    id: string;
    nombre: string;
  } | null>(null);
  const [historialCliente, setHistorialCliente] = useState<ReventaCliente | null>(null);
  const [historialLoading, setHistorialLoading] = useState(false);
  const [historialPedidos, setHistorialPedidos] = useState<
    Array<{
      id: string;
      pedido_reventa?: number | null;
      fecha_entrega: string;
      cadete_id?: string | null;
      monto_pagado?: number | null;
      saldo_previo?: number | null;
      items: Array<{ cantidad: number; reventa_productos: { nombre: string; precio: number } }>;
    }>
  >([]);
  const [historialFechaFiltro, setHistorialFechaFiltro] = useState('');
  const mostrarPreciosDevolucion = devolucionCliente
    ? !isSpecialCliente(devolucionCliente.nombre)
    : true;

  const prearmMesLabel = useMemo(() => getNextMonthLabel(), []);
  const prearmMesActualLabel = useMemo(() => getCurrentMonthLabel(), []);
  const prearmTargetLabel = prearmTarget === 'current' ? prearmMesActualLabel : prearmMesLabel;
  const productosOrdenados = useMemo(
    () => productosActivos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [productosActivos]
  );
  const searchTerm = useMemo(() => searchClientes.trim().toLowerCase(), [searchClientes]);
  const clientesEspeciales = useMemo(() => {
    return clientes
      .filter((cliente) => isSpecialCliente(cliente.nombre))
      .filter((cliente) => !searchTerm || cliente.nombre.toLowerCase().includes(searchTerm))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [clientes, searchTerm]);
  const clientesRegulares = useMemo(() => {
    return clientes
      .filter((cliente) => !isSpecialCliente(cliente.nombre))
      .filter((cliente) => !searchTerm || cliente.nombre.toLowerCase().includes(searchTerm))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [clientes, searchTerm]);
  const clientesAgrupados = useMemo(() => {
    const grupos = new Map<string, ReventaCliente[]>();
    clientesRegulares.forEach((cliente) => {
      const inicialRaw = cliente.nombre.trim().charAt(0).toLocaleUpperCase('es');
      const inicial = inicialRaw ? inicialRaw : '#';
      const letra = /[A-ZÑ]/i.test(inicial) ? inicial : '#';
      if (!grupos.has(letra)) {
        grupos.set(letra, []);
      }
      grupos.get(letra)?.push(cliente);
    });
    return Array.from(grupos.entries());
  }, [clientesRegulares]);
  const handleToggleGrupo = useCallback((letra: string) => {
    setExpandedLetters((prev) => ({ ...prev, [letra]: !prev[letra] }));
  }, []);
  const prearmTotal = useMemo(
    () =>
      prearmItems.reduce((acc, item) => {
        const producto = productosOrdenados.find((p) => p.id === item.producto_id);
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + (producto ? Number(producto.precio ?? 0) : 0) * cantidad;
      }, 0),
    [prearmItems, productosOrdenados]
  );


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

  useEffect(() => {
    const fetchPrearmadoMesActual = async () => {
      if (!clientes.length) {
        setPrearmadoMesActualMap({});
        return;
      }
      const range = getCurrentMonthRange();
      if (!range) {
        setPrearmadoMesActualMap({});
        return;
      }
      setPrearmadoMesActualLoading(true);
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('cliente_id, fecha_entrega, items:reventa_pedido_items(id)')
          .gte('fecha_entrega', range.desde)
          .lte('fecha_entrega', range.hasta);

        if (error) throw error;

        const daysInMonth = getCurrentMonthDates().length;
        const clientesConDias: Record<string, Set<string>> = {};
        (data ?? []).forEach((row: any) => {
          const clienteId = row?.cliente_id;
          if (!clienteId) return;
          const hasItems = Array.isArray(row?.items) && row.items.length > 0;
          if (!hasItems) return;
          const fechaEntrega = row?.fecha_entrega;
          if (!fechaEntrega) return;
          if (!clientesConDias[clienteId]) {
            clientesConDias[clienteId] = new Set<string>();
          }
          clientesConDias[clienteId]!.add(fechaEntrega);
        });
        const nextMap: Record<string, boolean> = {};
        Object.keys(clientesConDias).forEach((clienteId) => {
          if (clientesConDias[clienteId]!.size >= daysInMonth) {
            nextMap[clienteId] = true;
          }
        });
        setPrearmadoMesActualMap(nextMap);
      } catch (err) {
        console.error('Error cargando prearmado mes actual:', err);
        showToast('No se pudo cargar el estado del mes actual.', 'error');
      } finally {
        setPrearmadoMesActualLoading(false);
      }
    };

    void fetchPrearmadoMesActual();
  }, [clientes, showToast]);

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const historialPedidosFiltrados = useMemo(() => {
    if (!historialFechaFiltro || !isValidDateString(historialFechaFiltro)) {
      return historialPedidos;
    }
    return historialPedidos.filter((pedido) => pedido.fecha_entrega === historialFechaFiltro);
  }, [historialFechaFiltro, historialPedidos, isValidDateString]);

  const entregaTotalPedido = useMemo(
    () =>
      entregaItems.reduce((acc, item) => {
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + Number(item.precio ?? 0) * cantidad;
      }, 0),
    [entregaItems]
  );

  const devolucionTotal = useMemo(
    () =>
      devolucionItems.reduce((acc, item) => {
        const cantidad = item.cantidadDevolver === '' ? 0 : Number(item.cantidadDevolver);
        return acc + Number(item.precio ?? 0) * cantidad;
      }, 0),
    [devolucionItems]
  );
  const devolucionTieneItems = useMemo(
    () => devolucionItems.some((item) => Number(item.cantidadDevolver || 0) > 0),
    [devolucionItems]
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
          .select('id, entregado, pedido_reventa, items:reventa_pedido_items(producto_id, cantidad, reventa_productos(precio))')
          .eq('cliente_id', clienteId)
          .eq('fecha_entrega', fecha)
          .eq('entregado', false)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) throw error;

        if (data?.id) {
          const items = (data.items ?? []).map((item: any) => ({
            producto_id: item.producto_id,
            cantidad: item.cantidad,
            precio: Number(item.reventa_productos?.precio ?? 0),
          }));

          setEntregaPedidoId(data.id);
          setEntregaPedidoEncontrado(true);
          setEntregaPedidoEntregado(Boolean(data.entregado));
          setEntregaPedidoReventa(data.pedido_reventa ?? null);
          setEntregaItems(items);
          return;
        }

        const { data: plantillaData, error: plantillaError } = await (supabase as any)
          .from('reventa_plantillas')
          .select('id, reventa_plantilla_items(producto_id, cantidad)')
          .eq('cliente_id', clienteId)
          .maybeSingle();

        if (plantillaError) throw plantillaError;

        const plantillaItems = (plantillaData?.reventa_plantilla_items ?? [])
          .map((item: any) => ({
            producto_id: item.producto_id,
            cantidad: Number(item.cantidad ?? 0),
          }))
          .filter((item: any) => item.producto_id && item.cantidad > 0);

        const { data: pedidoRow, error: pedidoError } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .insert({ cliente_id: clienteId, fecha_entrega: fecha })
          .select('id, entregado, pedido_reventa')
          .single();

        if (pedidoError) {
          const errorMessage = (pedidoError as any)?.message ?? '';
          const errorCode = (pedidoError as any)?.code ?? '';
          const isDuplicate =
            errorCode === '23505' || errorMessage.toLowerCase().includes('duplicate');
          if (isDuplicate) {
            const { data: existingRow, error: existingError } = await (supabase as any)
              .from('reventa_pedidos_dia')
              .select('id, entregado, pedido_reventa, items:reventa_pedido_items(producto_id, cantidad, reventa_productos(precio))')
              .eq('cliente_id', clienteId)
              .eq('fecha_entrega', fecha)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (existingError) throw existingError;

            if (existingRow?.id) {
              const items = (existingRow.items ?? []).map((item: any) => ({
                producto_id: item.producto_id,
                cantidad: item.cantidad,
                precio: Number(item.reventa_productos?.precio ?? 0),
              }));
              setEntregaPedidoId(existingRow.id);
              setEntregaPedidoEncontrado(true);
              setEntregaPedidoEntregado(Boolean(existingRow.entregado));
              setEntregaPedidoReventa(existingRow.pedido_reventa ?? null);
              setEntregaItems(items);
              showToast('Ya existe un pedido para esa fecha.', 'info');
              return;
            }
          }
          throw pedidoError;
        }

        const pedidoId = pedidoRow?.id;
        if (!pedidoId) throw new Error('No se pudo crear el pedido');

        if (plantillaItems.length) {
          const { error: insertItemsError } = await (supabase as any)
            .from('reventa_pedido_items')
            .insert(
              plantillaItems.map((item: any) => ({
                pedido_id: pedidoId,
                producto_id: item.producto_id,
                cantidad: item.cantidad,
              }))
            );

          if (insertItemsError) throw insertItemsError;
        }

        const items = plantillaItems.map((item: any) => ({
          producto_id: item.producto_id,
          cantidad: item.cantidad,
          precio: Number(productosActivos.find((p) => p.id === item.producto_id)?.precio ?? 0),
        }));

        setEntregaPedidoId(pedidoId);
        setEntregaPedidoEncontrado(true);
        setEntregaPedidoEntregado(Boolean(pedidoRow?.entregado));
        setEntregaPedidoReventa(pedidoRow?.pedido_reventa ?? null);
        setEntregaItems(items);
      } catch (err) {
        console.error('Error cargando pedido para entrega:', err);
        showToast('No se pudo cargar el pedido.', 'error');
        setEntregaPedidoId(null);
        setEntregaPedidoEncontrado(false);
        setEntregaPedidoEntregado(false);
        setEntregaPedidoReventa(null);
        setEntregaItems([]);
      } finally {
        setEntregaLoadingPedido(false);
      }
    },
    [isValidDateString, productosActivos, showToast]
  );

  useEffect(() => {
    if (!entregaModalOpen || !entregaSeleccionada) return;
    void cargarPedidoEntrega(entregaSeleccionada.clienteId, entregaFecha);
  }, [entregaModalOpen, entregaSeleccionada, entregaFecha, cargarPedidoEntrega]);

  const cargarPedidoDevolucion = useCallback(
    async (clienteId: string, fecha: string) => {
      if (!isValidDateString(fecha)) {
        setDevolucionPedidoId(null);
        setDevolucionPedidoEncontrado(false);
        setDevolucionPedidoEntregado(false);
        setDevolucionItems([]);
        setDevolucionLoading(false);
        return;
      }

      setDevolucionLoading(true);
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, entregado, items:reventa_pedido_items(id, producto_id, cantidad, reventa_productos(nombre, precio))')
          .eq('cliente_id', clienteId)
          .eq('fecha_entrega', fecha)
          .eq('entregado', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) throw error;

        if (!data?.id) {
          setDevolucionPedidoId(null);
          setDevolucionPedidoEncontrado(false);
          setDevolucionPedidoEntregado(false);
          setDevolucionItems([]);
          return;
        }

        const items = (data.items ?? []).map((item: any) => ({
          itemId: item.id,
          productoId: item.producto_id,
          nombre: item.reventa_productos?.nombre ?? 'Producto',
          precio: Number(item.reventa_productos?.precio ?? 0),
          cantidadOriginal: Number(item.cantidad ?? 0),
          cantidadDevolver: '',
        }));

        setDevolucionPedidoId(data.id);
        setDevolucionPedidoEncontrado(true);
        setDevolucionPedidoEntregado(Boolean(data.entregado));
        setDevolucionItems(items);
      } catch (err) {
        console.error('Error cargando pedido para devolucion:', err);
        showToast('No se pudo cargar el pedido.', 'error');
        setDevolucionPedidoId(null);
        setDevolucionPedidoEncontrado(false);
        setDevolucionPedidoEntregado(false);
        setDevolucionItems([]);
      } finally {
        setDevolucionLoading(false);
      }
    },
    [isValidDateString, showToast]
  );

  useEffect(() => {
    if (!devolucionModalOpen || !devolucionCliente) return;
    void cargarPedidoDevolucion(devolucionCliente.id, devolucionFecha);
  }, [devolucionModalOpen, devolucionCliente, devolucionFecha, cargarPedidoDevolucion]);

  const openDevolucionModal = useCallback((cliente: ReventaCliente) => {
    setDevolucionCliente(cliente);
    setDevolucionFecha(formatDate(new Date()));
    setDevolucionPedidoId(null);
    setDevolucionPedidoEncontrado(false);
    setDevolucionPedidoEntregado(false);
    setDevolucionItems([]);
    setDevolucionModalOpen(true);
  }, []);

  const closeDevolucionModal = useCallback(() => {
    setDevolucionModalOpen(false);
    setDevolucionCliente(null);
    setDevolucionPedidoId(null);
    setDevolucionPedidoEncontrado(false);
    setDevolucionPedidoEntregado(false);
    setDevolucionItems([]);
    setDevolucionLoading(false);
    setDevolucionSaving(false);
  }, []);

  const updateDevolucionItem = useCallback((index: number, value: string) => {
    setDevolucionItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        if (value === '') return { ...item, cantidadDevolver: '' };
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) return { ...item, cantidadDevolver: '' };
        const clamped = Math.max(0, Math.min(parsed, item.cantidadOriginal));
        return { ...item, cantidadDevolver: clamped };
      })
    );
  }, []);

  const handleConfirmarDevolucion = useCallback(async () => {
    if (!devolucionCliente || !devolucionPedidoId || !devolucionPedidoEncontrado) return;
    if (!devolucionPedidoEntregado) {
      showToast('El pedido no esta entregado.', 'info');
      return;
    }

    const itemsADevolver = devolucionItems
      .map((item) => ({
        ...item,
        cantidadDevolver: item.cantidadDevolver === '' ? 0 : Number(item.cantidadDevolver),
      }))
      .filter((item) => item.cantidadDevolver > 0);

    if (!itemsADevolver.length) {
      showToast('Selecciona productos para devolver.', 'info');
      return;
    }

    const totalDevolucion = itemsADevolver.reduce(
      (acc, item) => acc + Number(item.precio ?? 0) * Number(item.cantidadDevolver),
      0
    );

    const fechaAlerta = (() => {
      const date = new Date(`${devolucionFecha}T00:00:00`);
      date.setDate(date.getDate() + 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    })();

    setDevolucionSaving(true);
    try {
      const updates = itemsADevolver.map((item) => ({
        itemId: item.itemId,
        nuevaCantidad: item.cantidadOriginal - item.cantidadDevolver,
      }));

      const updatePromises = updates
        .filter((item) => item.nuevaCantidad > 0)
        .map((item) =>
          (supabase as any)
            .from('reventa_pedido_items')
            .update({ cantidad: item.nuevaCantidad })
            .eq('id', item.itemId)
        );

      const deletePromises = updates
        .filter((item) => item.nuevaCantidad <= 0)
        .map((item) =>
          (supabase as any)
            .from('reventa_pedido_items')
            .delete()
            .eq('id', item.itemId)
        );

      const results = await Promise.all([...updatePromises, ...deletePromises]);
      const updateError = results.find((result) => result.error)?.error;
      if (updateError) throw updateError;

      if (totalDevolucion > 0.01) {
        if (!isSpecialCliente(devolucionCliente.nombre)) {
          const { error: ajusteError } = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .insert({
              cliente_id: devolucionCliente.id,
              monto: totalDevolucion,
              nota: `Devolucion de productos (${devolucionFecha})`,
              alertar_en_fecha: fechaAlerta,
              pedido_fecha: devolucionFecha,
            });

          if (ajusteError) throw ajusteError;
        } else {
          const movimientosPayload = itemsADevolver.map((item) => ({
            pedido_id: devolucionPedidoId,
            cliente_id: devolucionCliente.id,
            fecha_entrega: devolucionFecha,
            tipo: 'devolucion',
            producto_id: item.productoId,
            cantidad: item.cantidadDevolver,
            precio_unitario: item.precio,
            subtotal: Number(item.precio ?? 0) * Number(item.cantidadDevolver ?? 0),
          }));

          if (movimientosPayload.length) {
            const { error: movimientosError } = await (supabase as any)
              .from('reventa_pedido_movimientos')
              .insert(movimientosPayload);

            if (movimientosError) throw movimientosError;
          }
        }
      }

      await refetchSaldos();
      showToast('Devolucion registrada.', 'success');
      closeDevolucionModal();
    } catch (err) {
      console.error('Error registrando devolucion:', err);
      showToast('No se pudo registrar la devolucion.', 'error');
    } finally {
      setDevolucionSaving(false);
    }
  }, [
    closeDevolucionModal,
    devolucionCliente,
    devolucionFecha,
    devolucionItems,
    devolucionPedidoEntregado,
    devolucionPedidoEncontrado,
    devolucionPedidoId,
    refetchSaldos,
    showToast,
  ]);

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
    async (cliente: ReventaCliente, target: 'current' | 'next' = 'next') => {
      if (!productosOrdenados.length) {
        showToast('No hay productos activos para prearmar.', 'info');
        return;
      }

      setPrearmTarget(target);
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

      const fechas = prearmTarget === 'current' ? getCurrentMonthDates() : getNextMonthDates();
      const { data: existentesData, error: existentesError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id, fecha_entrega')
        .eq('cliente_id', prearmCliente.id)
        .eq('entregado', false)
        .in('fecha_entrega', fechas);

      if (existentesError) throw existentesError;

      const existentes = existentesData ?? [];
      const existentesMap = new Map(existentes.map((row: any) => [row.fecha_entrega, row]));
      const fechasFaltantes = fechas.filter((fecha) => !existentesMap.has(fecha));
      let nuevos: any[] = [];

      if (fechasFaltantes.length) {
        const pedidosPayload = fechasFaltantes.map((fecha) => ({
          cliente_id: prearmCliente.id,
          fecha_entrega: fecha,
        }));

        const { data: pedidosRows, error: pedidosError } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .insert(pedidosPayload)
          .select('id, fecha_entrega');

        if (pedidosError) throw pedidosError;
        nuevos = pedidosRows ?? [];
      }

      const pedidos = [...existentes, ...nuevos];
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

      showToast(`Prearmado guardado para ${prearmTargetLabel}.`, 'success');
      setPrearmadoMap((prev) => ({ ...prev, [prearmCliente.id]: true }));
      if (prearmTarget === 'current') {
        setPrearmadoMesActualMap((prev) => ({ ...prev, [prearmCliente.id]: true }));
      }
      closePrearmModal();
    } catch (err) {
      console.error('Error guardando prearmado:', err);
      showToast('No se pudo guardar el prearmado.', 'error');
    } finally {
      setPrearmSaving(false);
    }
  }, [
    prearmCliente,
    prearmItems,
    prearmTarget,
    prearmTargetLabel,
    showToast,
    closePrearmModal,
  ]);

  const handleEliminarPrearmado = useCallback(() => {
    if (!prearmCliente) return;
    if (!prearmadoMap[prearmCliente.id]) return;
    setConfirmEliminarPrearmadoOpen(true);
  }, [prearmCliente, prearmadoMap]);

  const confirmEliminarPrearmado = useCallback(async () => {
    if (!prearmCliente) return;
    if (!prearmadoMap[prearmCliente.id]) return;

    setPrearmSaving(true);
    try {
    const fechas = prearmTarget === 'current' ? getCurrentMonthDates() : getNextMonthDates();
      const { data: pedidosRows, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id')
        .eq('cliente_id', prearmCliente.id)
        .in('fecha_entrega', fechas);

      if (pedidosError) throw pedidosError;

      const pedidoIds = (pedidosRows ?? []).map((row: any) => row.id);
      if (pedidoIds.length) {
        const { error: deleteItemsError } = await (supabase as any)
          .from('reventa_pedido_items')
          .delete()
          .in('pedido_id', pedidoIds);

        if (deleteItemsError) throw deleteItemsError;
      }

      const { error: deletePedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .delete()
        .eq('cliente_id', prearmCliente.id)
        .in('fecha_entrega', fechas);

      if (deletePedidosError) throw deletePedidosError;

      if (prearmTarget === 'next') {
        const { data: plantillaRow, error: plantillaError } = await (supabase as any)
          .from('reventa_plantillas')
          .select('id')
          .eq('cliente_id', prearmCliente.id)
          .maybeSingle();

        if (plantillaError) throw plantillaError;

        if (plantillaRow?.id) {
          const { error: deletePlantillaItemsError } = await (supabase as any)
            .from('reventa_plantilla_items')
            .delete()
            .eq('plantilla_id', plantillaRow.id);

          if (deletePlantillaItemsError) throw deletePlantillaItemsError;

          const { error: deletePlantillaError } = await (supabase as any)
            .from('reventa_plantillas')
            .delete()
            .eq('id', plantillaRow.id);

          if (deletePlantillaError) throw deletePlantillaError;
        }
      }

      showToast(`Prearmado de ${prearmTargetLabel} eliminado.`, 'success');
      if (prearmTarget === 'next') {
        setPrearmadoMap((prev) => ({ ...prev, [prearmCliente.id]: false }));
      }
      if (prearmTarget === 'current') {
        setPrearmadoMesActualMap((prev) => ({ ...prev, [prearmCliente.id]: false }));
      }
      closePrearmModal();
    } catch (err) {
      console.error('Error eliminando prearmado:', err);
      showToast('No se pudo eliminar el prearmado.', 'error');
    } finally {
      setPrearmSaving(false);
    }
  }, [
    prearmCliente,
    prearmadoMap,
    prearmTarget,
    prearmTargetLabel,
    showToast,
    closePrearmModal,
  ]);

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

  const handleEliminarCliente = async () => {
    if (!deleteClienteTarget) return;

    const result = await eliminarCliente(deleteClienteTarget.id);
    if (result.success) {
      showToast('Cliente eliminado', 'success');
    } else {
      showToast(result.error ?? 'Error al eliminar cliente', 'error');
    }
    setDeleteClienteTarget(null);
  };

  const handleDesbloquearCliente = async (id: string) => {
    const result = await desbloquearCliente(id);
    if (result.success) {
      showToast('Cliente desbloqueado', 'success');
    } else {
      showToast(result.error ?? 'Error al desbloquear cliente', 'error');
    }
  };

  const openHistorialCliente = useCallback(
    async (cliente: ReventaCliente) => {
      setHistorialCliente(cliente);
      setHistorialLoading(true);
      setHistorialFechaFiltro('');
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, pedido_reventa, fecha_entrega, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio))')
          .eq('cliente_id', cliente.id)
          .eq('entregado', true)
          .order('fecha_entrega', { ascending: false });

        if (error) throw error;
        setHistorialPedidos(data ?? []);
      } catch (err) {
        console.error('Error cargando historial de pedidos:', err);
        showToast('No se pudo cargar el historial.', 'error');
        setHistorialPedidos([]);
      } finally {
        setHistorialLoading(false);
      }
    },
    [showToast]
  );

  const resetEntregaData = useCallback(() => {
    setEntregaPedidoId(null);
    setEntregaPedidoEncontrado(false);
    setEntregaPedidoEntregado(false);
    setEntregaItems([]);
    setEntregaLoadingPedido(false);
  }, []);

  const closeEntregaTipoModal = useCallback(() => {
    setEntregaTipoModalOpen(false);
    setEntregaModalOpen(false);
    setEntregaPaso('inicio');
    setEntregaModo(null);
    setEntregaCadeteId('');
    setEntregaSeleccionada(null);
    resetEntregaData();
  }, [resetEntregaData]);

  const closeEntregaModal = useCallback(() => {
    setEntregaModalOpen(false);
    setEntregaModo(null);
    setEntregaCadeteId('');
    setEntregaSeleccionada(null);
    resetEntregaData();
  }, [resetEntregaData]);

  const handleAbrirEntregaCliente = (clienteId: string) => {
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!cliente) return;
    const esEspecial = isSpecialCliente(cliente.nombre);
    const saldoPrevio = esEspecial ? 0 : (saldosMap[clienteId] ?? 0);
    setEntregaSeleccionada({
      clienteId,
      clienteNombre: cliente.nombre,
      saldoPrevio,
      esEspecial,
    });
    setEntregaFecha(formatDate(new Date()));
    resetEntregaData();
    setEntregaModo(null);
    setEntregaCadeteId('');
    setEntregaPaso('inicio');
    setEntregaTipoModalOpen(true);
  };

  const abrirEntregaLocal = () => {
    setEntregaModo('local');
    setEntregaCadeteId('');
    setEntregaTipoModalOpen(false);
    setEntregaModalOpen(true);
  };

  const abrirEntregaCadete = () => {
    if (!entregaCadeteId) return;
    setEntregaModo('cadete');
    setEntregaTipoModalOpen(false);
    setEntregaModalOpen(true);
  };



  const handleConfirmarEntrega = async (params: {
    montoPagado: number;
    cadeteId: string;
    nota: string;
    entregaModo: 'local' | 'cadete';
    fecha: string;
    items: Array<{ producto_id: string; cantidad: number; precioUnitario: number }>;
  }) => {
    if (!entregaSeleccionada || !entregaPedidoId || !entregaModo) return;
    if (entregaPedidoEntregado) {
      showToast('El pedido ya fue entregado. Reverti la entrega para cargarlo de nuevo.', 'info');
      return;
    }

    const registrarPago = !entregaSeleccionada.esEspecial && entregaModo !== 'cadete';
    const marcarEntregado = entregaModo !== 'cadete';
    const montoPagado = registrarPago ? params.montoPagado : 0;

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
      const updatePayload: Record<string, any> = {
        entregado: marcarEntregado,
        cadete_id: params.cadeteId || null,
        monto_pagado: registrarPago ? montoPagado : null,
        saldo_previo: registrarPago ? entregaSeleccionada.saldoPrevio : null,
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
              entregado: marcarEntregado,
              cadete_id: params.cadeteId || null,
            })
            .eq('id', entregaPedidoId);
          updateError = retry.error;
        }
      }

      if (updateError) throw updateError;

      // 2. Registrar ajuste de saldo
      if (entregaSeleccionada.esEspecial) {
        const movimientosPayload = params.items.map((item) => ({
          pedido_id: entregaPedidoId,
          cliente_id: entregaSeleccionada.clienteId,
          fecha_entrega: params.fecha,
          tipo: 'entrega',
          producto_id: item.producto_id,
          cantidad: item.cantidad,
          precio_unitario: item.precioUnitario,
          subtotal: Number(item.precioUnitario ?? 0) * Number(item.cantidad ?? 0),
        }));

        if (movimientosPayload.length) {
          const { error: movimientosError } = await (supabase as any)
            .from('reventa_pedido_movimientos')
            .insert(movimientosPayload);

          if (movimientosError) throw movimientosError;
        }
      } else if (registrarPago) {
        await registrarAjusteEntrega({
          pedidoId: entregaPedidoId,
          clienteId: entregaSeleccionada.clienteId,
          fechaPedido: params.fecha,
          montoPagado,
          totalPedido: entregaTotalPedido,
          saldoPrevio: entregaSeleccionada.saldoPrevio,
        });
      }

      showToast('Entrega registrada exitosamente', 'success');
      closeEntregaModal();
    } catch (err) {
      console.error('Error confirmando entrega:', err);
      showToast('Error al confirmar entrega', 'error');
    }
  };

  const handleRevertirEntrega = async () => {
    if (!entregaSeleccionada || !entregaPedidoId) return;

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
        .eq('id', entregaPedidoId);

      if (updateError) {
        const message = (updateError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const retry = await (supabase as any)
            .from('reventa_pedidos_dia')
            .update({ entregado: false, cadete_id: null })
            .eq('id', entregaPedidoId);
          updateError = retry.error;
        }
      }

      if (updateError) throw updateError;

      let deleteError = null;
      if (entregaPedidoId) {
        const deleteResponse = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('pedido_id', entregaPedidoId);
        deleteError = deleteResponse.error;
      }

      if (deleteError) {
        const message = (deleteError as any)?.message ?? '';
        if (message.toLowerCase().includes('pedido_id')) {
          const fallback = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .delete()
            .eq('cliente_id', entregaSeleccionada.clienteId)
            .eq('pedido_fecha', entregaFecha);
          deleteError = fallback.error;
        }
      } else {
        const legacyDelete = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('cliente_id', entregaSeleccionada.clienteId)
          .eq('pedido_fecha', entregaFecha)
          .is('pedido_id', null);
        if (legacyDelete.error) {
          const message = (legacyDelete.error as any)?.message ?? '';
          if (message.toLowerCase().includes('pedido_id')) {
            const fallback = await (supabase as any)
              .from('reventa_pagos_ajustes')
              .delete()
              .eq('cliente_id', entregaSeleccionada.clienteId)
              .eq('pedido_fecha', entregaFecha);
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
        .eq('pedido_id', entregaPedidoId);

      if (deleteMovimientosError) throw deleteMovimientosError;

      await refetchSaldos();
      showToast('Entrega revertida.', 'success');
      setEntregaPedidoEntregado(false);
      setEntregaPedidoId(null);
      setEntregaPedidoEncontrado(false);
      setEntregaItems([]);
      await cargarPedidoEntrega(entregaSeleccionada.clienteId, entregaFecha);
    } catch (err) {
      console.error('Error revirtiendo entrega:', err);
      showToast('No se pudo revertir la entrega', 'error');
    }
  };

  const renderClienteRow = (cliente: ReventaCliente) => {
    const saldo = saldosMap[cliente.id] ?? 0;
    const esEdicion = editandoId === cliente.id;
    const mostrarDevolucion = isFanzolato(cliente.nombre);
    const esEspecial = isSpecialCliente(cliente.nombre);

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
                onClick={() => setDeleteClienteTarget({ id: cliente.id, nombre: cliente.nombre })}
                className="rounded p-1 hover:bg-red-100"
                title="Eliminar"
              >
                <Trash2 size={16} className="text-red-600" />
              </button>
              <button
                type="button"
                onClick={() => void openHistorialCliente(cliente)}
                className="rounded p-1 text-primary-dark hover:bg-primary/10"
                title="Historial"
                aria-label="Historial"
              >
                <History size={16} />
              </button>
            </div>
            <span className="flex-1 font-medium text-primary-dark dark:text-white">
              {cliente.nombre}
            </span>

            {!esEspecial && Math.abs(saldo) > 0.01 && (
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

            {cliente.bloqueado && (
              <button
                type="button"
                onClick={() => void handleDesbloquearCliente(cliente.id)}
                className="rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                title={cliente.bloqueado_razon ?? 'Cliente bloqueado'}
              >
                Bloqueado
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {mostrarDevolucion && (
                <button
                  type="button"
                  className="btn-secondary text-xs border-purple-200 text-purple-700 hover:-translate-y-0.5 hover:border-purple-600 hover:bg-purple-600 hover:text-white hover:shadow-md hover:shadow-purple-300/40 focus-visible:ring-2 focus-visible:ring-purple-400 dark:border-purple-900/40 dark:text-purple-200 dark:hover:bg-purple-700 dark:hover:text-white dark:hover:shadow-purple-700/40"
                  onClick={() => openDevolucionModal(cliente)}
                >
                  Devolver productos
                </button>
              )}
              {!prearmadoMesActualLoading && (
                <button
                  type="button"
                  className="btn-secondary text-xs border-sky-200 text-sky-700 hover:-translate-y-0.5 hover:border-sky-600 hover:bg-sky-600 hover:text-white hover:shadow-md hover:shadow-sky-300/40 focus-visible:ring-2 focus-visible:ring-sky-400 dark:border-sky-900/40 dark:text-sky-200 dark:hover:bg-sky-700 dark:hover:text-white dark:hover:shadow-sky-700/40"
                  onClick={() => void openPrearmModal(cliente, 'current')}
                  disabled={prearmadoMesActualLoading}
                >
                  {prearmadoMesActualMap[cliente.id] ? 'Editar' : 'Prearmar'} {prearmMesActualLabel}
                </button>
              )}
              <button
                type="button"
                className="btn-secondary text-xs border-sky-200 text-sky-700 hover:-translate-y-0.5 hover:border-sky-600 hover:bg-sky-600 hover:text-white hover:shadow-md hover:shadow-sky-300/40 focus-visible:ring-2 focus-visible:ring-sky-400 dark:border-sky-900/40 dark:text-sky-200 dark:hover:bg-sky-700 dark:hover:text-white dark:hover:shadow-sky-700/40"
                onClick={() => void openPrearmModal(cliente)}
                disabled={prearmadoLoading}
              >
                {prearmadoMap[cliente.id] ? 'Editar' : 'Prearmar'} {prearmMesLabel}
              </button>
              <button
                type="button"
                className="btn-secondary text-xs border-emerald-200 text-emerald-700 hover:-translate-y-0.5 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white hover:shadow-md hover:shadow-emerald-300/40 focus-visible:ring-2 focus-visible:ring-emerald-400 dark:border-emerald-900/40 dark:text-emerald-200 dark:hover:bg-emerald-700 dark:hover:text-white dark:hover:shadow-emerald-700/40"
                onClick={() => handleAbrirEntregaCliente(cliente.id)}
              >
                Entregar pedido
              </button>
            </div>
          </>
        )}
      </div>
    );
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
              {formatNumber(clientes.length)} {clientes.length === 1 ? 'cliente' : 'clientes'}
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
          <div className="space-y-4">
            {clientesEspeciales.length > 0 && (
              <div className="space-y-2">
                <div className="flex w-full items-center justify-between rounded-md bg-primary/5 px-3 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/70 dark:bg-dark-hover dark:text-dark-text-secondary">
                  <span>Especiales</span>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-dark/50 dark:text-dark-text-secondary">
                    {formatNumber(clientesEspeciales.length)}
                  </span>
                </div>
                <div className="space-y-2">
                  {clientesEspeciales.map((cliente) => renderClienteRow(cliente))}
                </div>
              </div>
            )}

            {clientesAgrupados.map(([letra, grupo]) => {
              const isSearchActive = Boolean(searchClientes.trim());
              const isExpanded = isSearchActive ? true : Boolean(expandedLetters[letra]);
              return (
                <div key={letra} className="space-y-2">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between rounded-md bg-primary/5 px-3 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/70 dark:bg-dark-hover dark:text-dark-text-secondary"
                    onClick={() => handleToggleGrupo(letra)}
                    aria-expanded={isExpanded}
                  >
                    <span>{letra}</span>
                    <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-dark/50 dark:text-dark-text-secondary">
                      {formatNumber(grupo.length)}
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </span>
                  </button>
                  {isExpanded && grupo.map((cliente) => renderClienteRow(cliente))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de entrega rapida */}
      {entregaTipoModalOpen && entregaSeleccionada && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                Entrega - {entregaSeleccionada.clienteNombre}
              </h3>
              <button
                type="button"
                onClick={closeEntregaTipoModal}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            {entregaPaso === 'inicio' ? (
              <div className="space-y-4">
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                  Como se entregara el pedido?
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button type="button" className="btn-primary" onClick={abrirEntregaLocal}>
                    En local
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setEntregaPaso('cadete')}>
                    Con cadete
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-dark-text">
                    Cadete
                  </label>
                  <select
                    className="input-field w-full"
                    value={entregaCadeteId}
                    onChange={(e) => setEntregaCadeteId(e.target.value)}
                    disabled={cadetes.length === 0}
                  >
                    <option value="">Selecciona un cadete</option>
                    {cadetes.map((cadete) => (
                      <option key={cadete.id} value={cadete.id}>
                        {cadete.nombre}
                      </option>
                    ))}
                  </select>
                  {cadetes.length === 0 && (
                    <p className="mt-2 text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                      No hay cadetes cargados.
                    </p>
                  )}
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setEntregaPaso('inicio')}>
                    Volver
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={abrirEntregaCadete}
                    disabled={!entregaCadeteId}
                  >
                    Continuar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {entregaSeleccionada && entregaModo && (
        <EntregaQuickModal
          isOpen={entregaModalOpen}
          onClose={closeEntregaModal}
          clienteNombre={entregaSeleccionada.clienteNombre}
          esClienteEspecial={entregaSeleccionada.esEspecial}
          totalPedido={entregaTotalPedido}
          saldoPrevio={entregaSeleccionada.saldoPrevio}
          entregaModo={entregaModo}
          cadeteId={entregaCadeteId}
          pedidoId={entregaPedidoId}
          pedidoReventa={entregaPedidoReventa}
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
          onRevertirEntrega={handleRevertirEntrega}
          onConfirmar={handleConfirmarEntrega}
        />
      )}

{devolucionModalOpen && devolucionCliente && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-start justify-center bg-black/70 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="space-y-1">
                <p className="text-sm uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Devolucion de productos
                </p>
                <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                  {devolucionCliente.nombre}
                </h3>
              </div>
              <div className="flex-1" />
              <button
                type="button"
                onClick={closeDevolucionModal}
                className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-dark-text">
                Fecha del pedido
              </label>
              <input
                type="date"
                className="input-field"
                value={devolucionFecha}
                onChange={(e) => setDevolucionFecha(e.target.value)}
              />
            </div>

            {devolucionLoading ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando pedido...</p>
            ) : !devolucionPedidoEncontrado ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay pedido para esa fecha.</p>
            ) : !devolucionPedidoEntregado ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">
                El pedido no esta entregado. Solo se permiten devoluciones en pedidos entregados.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-primary-dark dark:text-white">
                        <th className="px-4 py-2 font-semibold">Producto</th>
                        <th className="px-4 py-2 font-semibold">Cantidad</th>
                        <th className="px-4 py-2 font-semibold">Devolver</th>
                        {mostrarPreciosDevolucion && (
                          <>
                            <th className="px-4 py-2 font-semibold">Precio</th>
                            <th className="px-4 py-2 font-semibold">Subtotal</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {devolucionItems.length === 0 ? (
                        <tr>
                          <td className="px-4 py-3 text-primary-dark/70 dark:text-dark-text-secondary" colSpan={mostrarPreciosDevolucion ? 5 : 3}>
                            Sin productos.
                          </td>
                        </tr>
                      ) : (
                        devolucionItems.map((item, index) => {
                          const cantidadDevolver = item.cantidadDevolver === '' ? 0 : Number(item.cantidadDevolver);
                          const subtotal = Number(item.precio ?? 0) * cantidadDevolver;
                          return (
                            <tr key={item.itemId} className="border-t border-primary/10 dark:border-dark-border">
                              <td className="px-4 py-2">{item.nombre}</td>
                              <td className="px-4 py-2">{formatNumber(item.cantidadOriginal)}</td>
                              <td className="px-4 py-2">
                                <input
                                  type="text"
                                  min={0}
                                  max={item.cantidadOriginal}
                                  step="1"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  className="input-field"
                                  value={
                                    item.cantidadDevolver === ''
                                      ? ''
                                      : formatNumberInput(item.cantidadDevolver)
                                  }
                                  onChange={(e) =>
                                    updateDevolucionItem(index, stripNonDigits(e.target.value))
                                  }
                                />
                              </td>
                              {mostrarPreciosDevolucion && (
                                <>
                                  <td className="px-4 py-2 text-primary-dark dark:text-white">
                                    {formatCurrency(item.precio ?? 0)}
                                  </td>
                                  <td className="px-4 py-2 text-primary-dark dark:text-white">
                                    {formatCurrency(subtotal)}
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {mostrarPreciosDevolucion && (
                  <div className="mt-4 flex items-center justify-between text-sm font-semibold text-primary-dark dark:text-white">
                    <span>Total a devolver:</span>
                    <span>{formatCurrency(devolucionTotal)}</span>
                  </div>
                )}

                <div className="mt-4 flex justify-end gap-3">
                  <button type="button" className="btn-secondary" onClick={closeDevolucionModal} disabled={devolucionSaving}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void handleConfirmarDevolucion()}
                    disabled={devolucionSaving || (mostrarPreciosDevolucion ? devolucionTotal <= 0 : !devolucionTieneItems)}
                  >
                    {devolucionSaving ? 'Guardando...' : 'Confirmar devolucion'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {confirmEliminarPrearmadoOpen && prearmCliente && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[100000] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-dark-card">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Prearmado
                </p>
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                  Confirmar eliminacion
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmEliminarPrearmadoOpen(false)}
                className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>
            <p className="mt-3 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              Se eliminara el prearmado de {prearmCliente.nombre} para {prearmTargetLabel}.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setConfirmEliminarPrearmadoOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm bg-red-600 hover:bg-red-700"
                onClick={async () => {
                  setConfirmEliminarPrearmadoOpen(false);
                  await confirmEliminarPrearmado();
                }}
                disabled={prearmSaving}
              >
                Eliminar prearmado
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteClienteTarget && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[100000] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-dark-card">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Clientes
                </p>
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                  Confirmar eliminación
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteClienteTarget(null)}
                className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>
            <p className="mt-3 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              Eliminar al cliente &quot;{deleteClienteTarget.nombre}&quot;?
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setDeleteClienteTarget(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm bg-red-600 hover:bg-red-700"
                onClick={() => void handleEliminarCliente()}
              >
                Eliminar cliente
              </button>
            </div>
          </div>
        </div>
      )}

      {historialCliente && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[100000] flex items-start justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="flex w-full max-w-5xl max-h-[90vh] flex-col rounded-2xl bg-white p-3 shadow-2xl dark:bg-dark-card">
            <div className="mb-2 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Historial de entregas
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                    {historialCliente.nombre}
                  </h3>
                  {(() => {
                    const saldoActual = saldosMap[historialCliente.id] ?? 0;
                    if (Math.abs(saldoActual) < 0.01) {
                      return (
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700 dark:bg-green-900/30 dark:text-green-400">
                          Al dia
                        </span>
                      );
                    }
                    if (saldoActual > 0) {
                      return (
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700 dark:bg-green-900/30 dark:text-green-400">
                          A favor: {formatCurrency(saldoActual)}
                        </span>
                      );
                    }
                    return (
                      <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-400">
                        Deuda: {formatCurrency(Math.abs(saldoActual))}
                      </span>
                    );
                  })()}
                </div>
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
                    setHistorialCliente(null);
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
            ) : historialPedidosFiltrados.length === 0 ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                No hay entregas registradas.
              </p>
            ) : (
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="space-y-2">
                {historialPedidosFiltrados.map((pedido) => {
                  const totalPedido = (pedido.items ?? []).reduce(
                    (acc, item) => acc + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
                    0
                  );
                  const saldoPrevio = Number(pedido.saldo_previo ?? 0);
                  const totalEsperado = totalPedido - saldoPrevio;
                  const montoPagado = pedido.monto_pagado;
                  const diferencia = montoPagado !== null && montoPagado !== undefined ? montoPagado - totalEsperado : null;
                  const estadoPago =
                    diferencia === null
                      ? 'Sin pago'
                      : Math.abs(diferencia) < 0.01
                        ? 'Al dia'
                        : diferencia < 0
                          ? 'Con deuda'
                          : 'A favor';
                  const cadeteNombre = pedido.cadete_id
                    ? cadetes.find((cadete) => cadete.id === pedido.cadete_id)?.nombre ?? 'Cadete'
                    : 'En local';

                  return (
                    <div key={pedido.id} className="rounded-xl border border-primary/15 bg-primary/5 p-2 dark:border-dark-border dark:bg-dark-bg">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-primary-dark dark:text-white">
                            {pedido.pedido_reventa ? `R${pedido.pedido_reventa}` : 'Pedido'}
                          </div>
                          <div className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                            Fecha: {formatDateDisplay(pedido.fecha_entrega)}
                          </div>
                          <div className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                            Entrega: {cadeteNombre}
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
                })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {prearmModalOpen && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-start justify-center bg-black/70 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="space-y-1">
                <p className="text-sm uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Prearmar {prearmTargetLabel}
                </p>
                <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                  {prearmCliente?.nombre ?? 'Cliente'} - {prearmTargetLabel}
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
                                  type="text"
                                  min={0}
                                  step="1"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  className="input-field"
                                  value={item.cantidad === '' ? '' : formatNumberInput(item.cantidad)}
                                  onChange={(e) =>
                                    updatePrearmItem(index, 'cantidad', stripNonDigits(e.target.value))
                                  }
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
                  <div className="mr-auto flex flex-wrap items-center gap-2 text-sm font-semibold text-primary-dark dark:text-white">
                    <span>Total:</span>
                    <span>{formatCurrency(prearmTotal)}</span>
                    {prearmCliente && prearmadoMap[prearmCliente.id] && (
                      <button
                        type="button"
                        className="btn-secondary border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:text-red-200 dark:hover:bg-red-900/30"
                        onClick={() => void handleEliminarPrearmado()}
                        disabled={prearmSaving}
                      >
                        Eliminar prearmado
                      </button>
                    )}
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
