'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, ChevronDown, ChevronRight, History, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { ReventaCadete, ReventaCliente } from '@/types/database';
import { formatCurrency, formatNumber, formatNumberInput, parseNumberInput, stripNonDigits } from '@/lib/format';
import { calcularDiferenciaPago } from '../../lib/calculations';
import { formatDate, formatDateDisplay } from '../../lib/dates';

const KILO_PATTERN = /\b(kg|kilo|kilos)\b/i;
const formatCantidadReventa = (
  nombre: string,
  cantidad: number,
  unidad?: 'gr' | 'kg' | 'un' | 'paq' | null
) => {
  if (!Number.isFinite(cantidad)) return '0';
  if (unidad === 'kg' || KILO_PATTERN.test(nombre)) {
    return cantidad.toLocaleString('es-AR', {
      minimumFractionDigits: cantidad % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  return formatNumber(cantidad);
};

interface CadetesTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
    loading: boolean;
    crearCadete: (nombre: string) => Promise<{ success: boolean; error?: string }>;
    actualizarCadete: (id: string, nombre: string) => Promise<{ success: boolean; error?: string }>;
    eliminarCadete: (id: string) => Promise<{ success: boolean; error?: string }>;
  };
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
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

const SPECIAL_CLIENTE_NAMES = ['FANZOLATO', 'CANTINA'];
const normalizeClienteNombre = (value: string) => value.trim().toLowerCase();
const SPECIAL_CLIENTE_SET = new Set(SPECIAL_CLIENTE_NAMES.map(normalizeClienteNombre));
const isSpecialCliente = (nombre: string) => SPECIAL_CLIENTE_SET.has(normalizeClienteNombre(nombre));

interface PedidoCadete {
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
  promos?: Array<{
    cantidad: number;
    promocion?: {
      precio: number;
    } | null;
    promociones?: {
      precio: number;
    } | null;
  }>;
}

interface EgresoCadete {
  id: string;
  fecha: string;
  cadete_id: string | null;
  egreso_reventa?: number | null;
  egreso_realizado?: boolean | null;
  concepto: string;
  monto: number;
  monto_entregado?: number | null;
  observaciones?: string | null;
  created_at: string;
}

export function CadetesTab({ cadetesHook, clientesHook, saldosHook, showToast }: CadetesTabProps) {
  const { cadetes, loading, crearCadete, actualizarCadete, eliminarCadete } = cadetesHook;
  const { clientes } = clientesHook;
  const { saldosMap, registrarAjusteEntrega, refetch } = saldosHook;

  const [nuevoNombre, setNuevoNombre] = useState('');
  const [cadetesFechaFiltro, setCadetesFechaFiltro] = useState(() => formatDate(new Date()));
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
      items: Array<{
        cantidad: number;
        unidad?: 'gr' | 'kg' | 'un' | 'paq' | null;
        reventa_productos: { nombre: string; precio: number };
      }>;
      promos?: Array<{
        cantidad: number;
        promocion?: {
          precio: number;
        } | null;
        promociones?: {
          precio: number;
        } | null;
      }>;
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
  const [enviosCadetes, setEnviosCadetes] = useState<PedidoCadete[]>([]);
  const [enviosCadetesLoading, setEnviosCadetesLoading] = useState(false);
  const [egresosCadetes, setEgresosCadetes] = useState<EgresoCadete[]>([]);
  const [egresosCadetesLoading, setEgresosCadetesLoading] = useState(false);
  const [expandedCadetes, setExpandedCadetes] = useState<Record<string, boolean>>({});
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
  const [pagoNoPago, setPagoNoPago] = useState(false);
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
  const [gastoModalOpen, setGastoModalOpen] = useState(false);
  const [gastoTarget, setGastoTarget] = useState<EgresoCadete | null>(null);
  const [gastoMonto, setGastoMonto] = useState('');
  const [gastoSaving, setGastoSaving] = useState(false);

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const historialPedidosFiltrados = useMemo(() => {
    if (!historialFechaFiltro || !isValidDateString(historialFechaFiltro)) {
      return historialPedidos;
    }
    return historialPedidos.filter((pedido) => pedido.fecha_entrega === historialFechaFiltro);
  }, [historialFechaFiltro, historialPedidos, isValidDateString]);

  const calcularTotalPedido = useCallback((pedido: PedidoCadete) => {
    const totalItems = (pedido.items ?? []).reduce(
      (acc, item) => acc + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
      0
    );
    const totalPromos = (pedido.promos ?? []).reduce((acc, promo) => {
      const cantidad = Number(promo.cantidad ?? 0);
      const precioPromo = Number(promo.promocion?.precio ?? promo.promociones?.precio ?? 0);
      return acc + cantidad * precioPromo;
    }, 0);
    return totalItems + totalPromos;
  }, []);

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

  const enviosConTotal = useMemo(() => {
    return enviosCadetes.map((pedido) => ({
      ...pedido,
      totalPedido: calcularTotalPedido(pedido),
    }));
  }, [calcularTotalPedido, enviosCadetes]);

  const saldoPrevioPago = pagoTarget ? (saldosMap[pagoTarget.clienteId] ?? 0) : 0;
  const totalEsperadoPago = pagoTarget
    ? pagoTarget.totalPedido - saldoPrevioPago - pagoTarget.montoPagadoActual
    : 0;
  const pagoPreview = useMemo(() => {
    if (!pagoTarget) return null;
    if (pagoNoPago) {
      return calcularDiferenciaPago(0, totalEsperadoPago);
    }
    const monto = Number(pagoMonto);
    if (!Number.isFinite(monto) || monto <= 0) {
      return null;
    }

    return calcularDiferenciaPago(monto, totalEsperadoPago);
  }, [pagoMonto, pagoNoPago, pagoTarget, totalEsperadoPago]);

  const gastoPreview = useMemo(() => {
    if (!gastoTarget) return null;
    const monto = parseNumberInput(gastoMonto);
    if (!Number.isFinite(monto) || monto < 0) {
      return null;
    }
    const entregado = Number((gastoTarget as any).monto_entregado ?? 0);
    const diferencia = entregado - monto;
    return {
      diferencia,
      estado: Math.abs(diferencia) < 0.01 ? 'completo' : diferencia > 0 ? 'devuelve' : 'reintegro',
    };
  }, [gastoMonto, gastoTarget]);

  const cargarEnviosEnCurso = useCallback(async () => {
    setEnviosLoading(true);
    try {
      const enviosFilters = 'entregado.is.null,entregado.eq.false,monto_pagado.is.null';
      let enviosResponse = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('cadete_id')
        .not('cadete_id', 'is', null)
        .or(enviosFilters);

      if (enviosResponse.error) {
        const message = (enviosResponse.error as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado')) {
          enviosResponse = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select('cadete_id')
            .not('cadete_id', 'is', null)
            .or('entregado.is.null,entregado.eq.false');
        }
      }

      const egresosResponse = await (supabase as any)
        .from('reventa_egresos')
        .select('cadete_id')
        .not('cadete_id', 'is', null)
        .eq('egreso_realizado', false);

      if (enviosResponse.error) throw enviosResponse.error;
      const nextEnvios: Record<string, boolean> = {};
      (enviosResponse.data ?? []).forEach((row: any) => {
        if (row?.cadete_id) nextEnvios[row.cadete_id] = true;
      });
      setEnviosEnCursoMap(nextEnvios);

      if (egresosResponse.error) {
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

  const cargarEnviosCadetes = useCallback(async () => {
    setEnviosCadetesLoading(true);
    try {
      const baseSelect =
        'id, cliente_id, pedido_reventa, fecha_entrega, entregado, cadete_id, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';
      const withPagosSelect =
        'id, cliente_id, pedido_reventa, fecha_entrega, entregado, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(nombre, precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';

      let { data, error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect)
        .not('cadete_id', 'is', null)
        .order('fecha_entrega', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        const message = (error as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const fallback = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select(baseSelect)
            .not('cadete_id', 'is', null)
            .order('fecha_entrega', { ascending: false })
            .order('created_at', { ascending: false });
          error = fallback.error;
          data = fallback.data;
        }
      }

      if (error) throw error;
      setEnviosCadetes(data ?? []);
    } catch (err) {
      console.error('Error cargando envios por cadete:', err);
      showToast('No se pudieron cargar los envios.', 'error');
    } finally {
      setEnviosCadetesLoading(false);
    }
  }, [showToast]);

  const cargarEgresosCadetes = useCallback(async () => {
    setEgresosCadetesLoading(true);
    try {
      let { data, error } = await (supabase as any)
        .from('reventa_egresos')
        .select('id, fecha, cadete_id, egreso_reventa, egreso_realizado, concepto, monto, monto_entregado, observaciones, created_at')
        .not('cadete_id', 'is', null)
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        const message = (error as any)?.message ?? '';
        if (message.toLowerCase().includes('observaciones')) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, cadete_id, egreso_reventa, egreso_realizado, concepto, monto, monto_entregado, observacion, created_at')
            .not('cadete_id', 'is', null)
            .order('fecha', { ascending: false })
            .order('created_at', { ascending: false });
          error = fallback.error;
          data = fallback.data;
        } else if (
          message.toLowerCase().includes('egreso_realizado') ||
          message.toLowerCase().includes('monto_entregado') ||
          message.toLowerCase().includes('egreso_reventa')
        ) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, cadete_id, concepto, monto, observaciones, created_at')
            .not('cadete_id', 'is', null)
            .order('fecha', { ascending: false })
            .order('created_at', { ascending: false });
          error = fallback.error;
          data = fallback.data;
        }
      }

      if (error) {
        const fallbackAll = await (supabase as any)
          .from('reventa_egresos')
          .select('*')
          .not('cadete_id', 'is', null)
          .order('fecha', { ascending: false })
          .order('created_at', { ascending: false });
        error = fallbackAll.error;
        data = fallbackAll.data;
      }

      if (error) throw error;
      const normalizados = (data ?? []).map((row: any) => ({
        ...row,
        monto_entregado: row?.monto_entregado ?? row?.monto ?? 0,
        egreso_realizado: row?.egreso_realizado ?? Number(row?.monto ?? 0) > 0,
        observaciones: row?.observaciones ?? row?.observacion ?? null,
      }));
      setEgresosCadetes(normalizados);
    } catch (err) {
      console.error('Error cargando egresos por cadete:', err);
      showToast('No se pudieron cargar los egresos.', 'error');
    } finally {
      setEgresosCadetesLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void cargarEnviosEnCurso();
    void cargarEnviosCadetes();
    void cargarEgresosCadetes();
  }, [cargarEnviosEnCurso, cargarEnviosCadetes, cargarEgresosCadetes, cadetes.length]);

  const openHistorialCadete = useCallback(
    async (cadete: ReventaCadete) => {
      setHistorialCadete(cadete);
      setHistorialLoading(true);
      setHistorialFechaFiltro('');
      try {
        const pedidosResponse = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select(
            'id, pedido_reventa, fecha_entrega, cliente_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, unidad, reventa_productos(nombre, precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))'
          )
          .eq('cadete_id', cadete.id)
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

        let egresosResponse = await (supabase as any)
          .from('reventa_egresos')
          .select('id, egreso_reventa, fecha, concepto, monto, monto_entregado, egreso_realizado, observaciones, created_at')
          .eq('cadete_id', cadete.id)
          .order('fecha', { ascending: false })
          .order('created_at', { ascending: false });

        if (egresosResponse.error) {
          const message = (egresosResponse.error as any)?.message ?? '';
          if (message.toLowerCase().includes('observaciones')) {
            egresosResponse = await (supabase as any)
              .from('reventa_egresos')
              .select('id, egreso_reventa, fecha, concepto, monto, monto_entregado, egreso_realizado, observacion, created_at')
              .eq('cadete_id', cadete.id)
              .order('fecha', { ascending: false })
              .order('created_at', { ascending: false });
          }
        }

        if (egresosResponse.error) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, concepto, monto, observaciones, created_at')
            .eq('cadete_id', cadete.id)
            .order('fecha', { ascending: false })
            .order('created_at', { ascending: false });
          if (fallback.error) {
            console.error('Error cargando egresos del cadete:', fallback.error);
            setHistorialEgresos([]);
          } else {
            const normalizados = (fallback.data ?? []).map((row: any) => ({
              ...row,
              monto_entregado: row?.monto ?? 0,
              egreso_realizado: Number(row?.monto ?? 0) > 0,
              observaciones: row?.observaciones ?? row?.observacion ?? null,
            }));
            setHistorialEgresos(normalizados);
          }
        } else {
          const normalizados = (egresosResponse.data ?? []).map((row: any) => ({
            ...row,
            observaciones: row?.observaciones ?? row?.observacion ?? null,
          }));
          setHistorialEgresos(normalizados);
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

  const handleAbrirPago = async (pedido: PedidoCadete & { totalPedido: number }) => {
    if (!pedido.entregado) {
      try {
        const { error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .update({ entregado: true })
          .eq('id', pedido.id);
        if (error) throw error;
        await cargarEnviosCadetes();
        await cargarEnviosEnCurso();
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
    setPagoNoPago(false);
    setPagoModalOpen(true);
  };

  const handleConfirmarPago = async () => {
    if (!pagoTarget) return;
    const monto = pagoNoPago ? 0 : Number(pagoMonto);
    if (!pagoNoPago && (!Number.isFinite(monto) || monto <= 0)) {
      showToast('Ingresa un monto valido.', 'info');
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
      await cargarEnviosCadetes();
      await cargarEnviosEnCurso();
      showToast(pagoNoPago ? 'Registrado: no pagó.' : 'Pago registrado.', 'success');
      setPagoModalOpen(false);
      setPagoTarget(null);
      setPagoNoPago(false);
    } catch (err) {
      console.error('Error registrando pago:', err);
      showToast('No se pudo registrar el pago.', 'error');
    } finally {
      setPagoSaving(false);
    }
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
      await cargarEnviosCadetes();
      await cargarEnviosEnCurso();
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
      await cargarEnviosCadetes();
      await cargarEnviosEnCurso();
      showToast('Pedido eliminado.', 'success');
      setEliminarTarget(null);
    } catch (err) {
      console.error('Error eliminando pedido:', err);
      showToast('No se pudo eliminar el pedido.', 'error');
    } finally {
      setEliminarSaving(false);
    }
  };

  const handleAbrirGasto = (egreso: EgresoCadete) => {
    setGastoTarget(egreso);
    setGastoMonto('');
    setGastoModalOpen(true);
  };

  const handleConfirmarGasto = async () => {
    if (!gastoTarget) return;
    const monto = parseNumberInput(gastoMonto);
    if (!Number.isFinite(monto) || monto < 0) {
      showToast('Monto gastado invalido', 'error');
      return;
    }

    setGastoSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_egresos')
        .update({
          monto,
          egreso_realizado: true,
        })
        .eq('id', gastoTarget.id);

      if (error) throw error;
      showToast('Gasto registrado.', 'success');
      setGastoModalOpen(false);
      setGastoTarget(null);
      await cargarEgresosCadetes();
      await cargarEnviosEnCurso();
    } catch (err) {
      console.error('Error registrando gasto:', err);
      showToast('No se pudo registrar el gasto.', 'error');
    } finally {
      setGastoSaving(false);
    }
  };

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

  const cadetesConActividad = useMemo(() => {
    const ids = new Set<string>();
    Object.entries(enviosEnCursoMap).forEach(([id, active]) => {
      if (active) ids.add(id);
    });
    Object.entries(egresosEnCursoMap).forEach(([id, active]) => {
      if (active) ids.add(id);
    });
    return ids.size;
  }, [enviosEnCursoMap, egresosEnCursoMap]);
  const totalEnviosHoy = useMemo(() => {
    return enviosConTotal.reduce((acc, pedido) => acc + Number(pedido.monto_pagado ?? 0), 0);
  }, [enviosConTotal]);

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
      <div className="card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
              Logistica
            </p>
            <h2 className="text-2xl font-semibold text-zinc-900 dark:text-white">Cadetes</h2>
            <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
              Gestion de envios, egresos y rendiciones del dia.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-full space-y-1 sm:w-48">
              <label className="text-sm font-medium text-zinc-900 dark:text-white">Fecha</label>
              <input
                type="date"
                className="input-field w-full"
                value={cadetesFechaFiltro}
                onChange={(e) => setCadetesFechaFiltro(e.target.value)}
              />
            </div>
            <input
              type="text"
              placeholder="Nombre del nuevo cadete"
              className="input-field w-full sm:w-64"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleCrearCadete()}
            />
            <button
              type="button"
              className="btn-primary flex w-full items-center justify-center gap-2 sm:w-auto"
              onClick={() => void handleCrearCadete()}
            >
              <Plus size={16} />
              Agregar
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
            <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">Cadetes activos</p>
            <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">{formatNumber(cadetes.length)}</p>
            <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">Registrados en el sistema</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
            <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">Con actividad</p>
            <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">{formatNumber(cadetesConActividad)}</p>
            <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">Envios o egresos en curso</p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
            <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">Cobros del dia</p>
            <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">{formatCurrency(totalEnviosHoy)}</p>
            <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">Pedidos rendidos</p>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-zinc-600 dark:text-dark-text-secondary">Cargando...</p>
        ) : (
          <div className="space-y-2">
            {cadetes.map((cadete) => {
              const esEdicion = editandoId === cadete.id;
              const tieneEnvioEnCurso = enviosEnCursoMap[cadete.id] ?? false;
              const tieneEgresoEnCurso = egresosEnCursoMap[cadete.id] ?? false;
              const tieneActividadEnCurso = tieneEnvioEnCurso || tieneEgresoEnCurso;
              const enviosCadeteAll = enviosConTotal.filter((pedido) => pedido.cadete_id === cadete.id);
              const egresosCadeteAll = egresosCadetes.filter((egreso) => egreso.cadete_id === cadete.id);
              const filtroActivo = cadetesFechaFiltro && isValidDateString(cadetesFechaFiltro);
              const enviosCadete = filtroActivo
                ? enviosCadeteAll.filter((pedido) => pedido.fecha_entrega === cadetesFechaFiltro)
                : enviosCadeteAll;
              const egresosCadete = filtroActivo
                ? egresosCadeteAll.filter((egreso) => egreso.fecha === cadetesFechaFiltro)
                : egresosCadeteAll;
              const totalRecibido = enviosCadete.reduce(
                (acc, pedido) => acc + Number(pedido.monto_pagado ?? 0),
                0
              );
              const expanded = expandedCadetes[cadete.id] ?? false;

              return (
                <div key={cadete.id} className="space-y-2">
                  <div className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card">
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
                          onClick={() =>
                            setExpandedCadetes((prev) => ({
                              ...prev,
                              [cadete.id]: !expanded,
                            }))
                          }
                          className="rounded p-1 text-zinc-900 hover:bg-primary/10"
                          title={expanded ? 'Contraer' : 'Expandir'}
                          aria-label={expanded ? 'Contraer' : 'Expandir'}
                        >
                          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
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
                          className="rounded p-1 text-zinc-900 hover:bg-primary/10"
                          title="Historial"
                          aria-label="Historial"
                        >
                          <History size={16} />
                        </button>
                        <span className="flex-1 font-medium text-zinc-900 dark:text-white">
                          {cadete.nombre}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            enviosLoading
                              ? 'bg-primary/10 text-zinc-900 dark:text-white'
                              : tieneActividadEnCurso
                                ? 'bg-amber-100 text-zinc-900 dark:bg-amber-900/30 dark:text-white'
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

                  {!esEdicion && expanded && (
                    <div className="grid gap-3 lg:grid-cols-2">
                      <div className="rounded-lg border border-primary/15 bg-white p-3 dark:border-dark-border dark:bg-dark-card">
                        <div className="mb-2 md:hidden">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Envíos
                              </p>
                              <h4 className="text-lg font-semibold text-zinc-900 dark:text-white">
                                {enviosCadete.length} {enviosCadete.length === 1 ? 'envío' : 'envíos'}
                              </h4>
                            </div>
                            {enviosCadetesLoading && (
                              <span className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Cargando...
                              </span>
                            )}
                          </div>
                        </div>
                        {enviosCadete.length > 0 ? (
                          <div className="mb-2 hidden grid-cols-[auto_110px_110px_110px] items-center gap-2 text-[10px] font-semibold text-zinc-500 dark:text-dark-text-secondary md:grid">
                            <div className="flex items-center justify-between gap-3 text-left">
                              <div>
                                <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                  Envíos
                                </p>
                                <h4 className="text-lg font-semibold text-zinc-900 dark:text-white">
                                  {enviosCadete.length} {enviosCadete.length === 1 ? 'envío' : 'envíos'}
                                </h4>
                              </div>
                              {enviosCadetesLoading && (
                                <span className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                  Cargando...
                                </span>
                              )}
                            </div>
                            <span className="text-center">Total pedido</span>
                            <span className="text-center">Saldo anterior</span>
                            <span className="text-center">Total pagado</span>
                          </div>
                        ) : (
                          <div className="mb-2 hidden items-center justify-between md:flex">
                            <div>
                              <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Envíos
                              </p>
                              <h4 className="text-lg font-semibold text-zinc-900 dark:text-white">
                                {enviosCadete.length} {enviosCadete.length === 1 ? 'envío' : 'envíos'}
                              </h4>
                            </div>
                            {enviosCadetesLoading && (
                              <span className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Cargando...
                              </span>
                            )}
                          </div>
                        )}
                        {enviosCadete.length === 0 ? (
                          <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                            Sin envíos asignados.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            <div className="space-y-2">
                                {enviosCadete.map((pedido) => {
                                  const cliente = clientes.find((c) => c.id === pedido.cliente_id);
                                  if (!cliente) return null;
                                  const esEspecial = isSpecialCliente(cliente.nombre);
                                  const saldoPrevio = pedido.saldo_previo ?? (saldosMap[pedido.cliente_id] ?? 0);
                                  const montoPagado = Number(pedido.monto_pagado ?? 0);
                                  const pagoRegistrado = pedido.monto_pagado !== null && pedido.monto_pagado !== undefined;
                                  const noPago = !esEspecial && pagoRegistrado && montoPagado === 0;
                                  const totalEsperado = Number(pedido.totalPedido ?? 0) - Number(saldoPrevio ?? 0);
                                  const pagoCompleto = !esEspecial && montoPagado > 0 && Math.abs(montoPagado - totalEsperado) < 0.01;
                                  const pagoLabel = esEspecial ? '--' : formatCurrency(montoPagado);
                                  const saldoLabel = esEspecial ? '--' : formatCurrency(saldoPrevio);

                                return (
                                  <div
                                    key={pedido.id}
                                    className="rounded-lg border border-primary/15 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                                  >
                                    <div className="mb-2 flex items-start justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold text-zinc-900 dark:text-white">
                                          {cliente.nombre}
                                        </span>
                                        {pedido.pedido_reventa && (
                                          <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary dark:bg-primary/20 dark:text-primary-light">
                                            R{pedido.pedido_reventa}
                                          </span>
                                        )}
                                            <div className="flex flex-wrap items-center gap-2">
                                              {!esEspecial &&
                                              (montoPagado > 0 ? (
                                                <>
                                                  {pagoCompleto ? (
                                                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                                      Pagado
                                                    </span>
                                                  ) : (
                                                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                                                      Parcial
                                                    </span>
                                                  )}
                                                  {!pagoCompleto && (
                                                    <button
                                                      type="button"
                                                      onClick={() => void handleAbrirPago(pedido)}
                                                      className="whitespace-nowrap rounded-xl border border-primary/30 bg-white px-3.5 py-1.5 text-sm font-semibold text-zinc-900 transition hover:border-primary/60 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                                                    >
                                                      Completar pago
                                                    </button>
                                                  )}
                                                </>
                                              ) : noPago ? (
                                                <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-300">
                                                  No pagó
                                                </span>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => void handleAbrirPago(pedido)}
                                                  className="whitespace-nowrap rounded-xl border border-primary/30 bg-white px-3.5 py-1.5 text-sm font-semibold text-zinc-900 transition hover:border-primary/60 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                                                >
                                                  Registrar pago
                                                </button>
                                              ))}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setRevertirTarget({
                                                pedidoId: pedido.id,
                                                clienteId: pedido.cliente_id,
                                                clienteNombre: cliente.nombre,
                                                pedidoFecha: pedido.fecha_entrega,
                                              })
                                            }
                                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-amber-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-amber-700"
                                          >
                                            <ArrowUpDown className="h-4 w-4" />
                                            Revertir entrega
                                          </button>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEliminarTarget({
                                            pedidoId: pedido.id,
                                            clienteId: pedido.cliente_id,
                                            clienteNombre: cliente.nombre,
                                            pedidoFecha: pedido.fecha_entrega,
                                          })
                                        }
                                        className="btn-icon btn-icon-sm btn-icon-danger"
                                        title="Eliminar pedido"
                                        aria-label="Eliminar pedido"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                    <div className="grid grid-cols-[auto_110px_110px_110px] items-center gap-2 text-sm text-zinc-900 dark:text-dark-text">
                                      <div className="text-xs font-medium text-zinc-500 dark:text-dark-text-secondary"></div>
                                      <div className="rounded-md border border-primary/20 bg-primary/5 px-2 py-2 text-center text-xs font-semibold dark:border-dark-border dark:bg-dark-bg">
                                        {formatCurrency(pedido.totalPedido)}
                                      </div>
                                      <div className="rounded-md border border-primary/20 bg-primary/5 px-2 py-2 text-center text-xs font-semibold dark:border-dark-border dark:bg-dark-bg">
                                        {saldoLabel}
                                      </div>
                                      <div className="rounded-md border border-primary/20 bg-primary/5 px-2 py-2 text-center text-xs font-semibold dark:border-dark-border dark:bg-dark-bg">
                                        {pagoLabel}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-100">
                          <span className="text-xs font-semibold ">
                            Total recibido
                          </span>
                          <span className="text-xl font-extrabold tracking-wide">
                            {formatCurrency(totalRecibido)}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-lg border border-primary/15 bg-white p-3 dark:border-dark-border dark:bg-dark-card">
                        <div className="mb-2 flex items-center justify-between">
                          <div>
                            <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                              Egresos
                            </p>
                            <h4 className="text-lg font-semibold text-zinc-900 dark:text-white">
                              {egresosCadete.length} {egresosCadete.length === 1 ? 'egreso' : 'egresos'}
                            </h4>
                          </div>
                          {egresosCadetesLoading && (
                            <span className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                              Cargando...
                            </span>
                          )}
                        </div>
                        {egresosCadete.length === 0 ? (
                          <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                            Sin egresos registrados.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {egresosCadete.map((egreso) => {
                              const realizado = Boolean((egreso as any).egreso_realizado);
                              const montoGastado = Number(egreso.monto ?? 0);
                              const montoEntregado = Number((egreso as any).monto_entregado ?? egreso.monto ?? 0);
                              const diferencia = montoEntregado - montoGastado;
                              const observacion =
                                (egreso as any).observaciones ?? (egreso as any).observacion;

                              return (
                                <div
                                  key={egreso.id}
                                  className="rounded-xl border border-primary/10 bg-primary/5 p-2 text-xs text-zinc-900 dark:border-dark-border dark:bg-dark-bg dark:text-dark-text"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <div className="flex flex-wrap items-center gap-2 font-semibold">
                                        <span>{egreso.concepto}</span>
                                        {egreso.egreso_reventa ? (
                                          <span className="text-[11px] font-semibold text-zinc-600 dark:text-dark-text-secondary">
                                            E{egreso.egreso_reventa}
                                            {observacion ? ` - ${observacion}` : ''}
                                          </span>
                                        ) : null}
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                            realizado
                                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                              : 'bg-amber-100 text-zinc-900 dark:bg-amber-900/30 dark:text-white'
                                          }`}
                                        >
                                          {realizado ? 'Realizado' : 'Pendiente'}
                                        </span>
                                      </div>
                                      <div className="text-zinc-500 dark:text-dark-text-secondary">
                                        Fecha: {formatDateDisplay(egreso.fecha)}
                                      </div>
                                      {observacion ? (
                                        <div className="text-zinc-500 dark:text-dark-text-secondary">
                                          {observacion}
                                        </div>
                                      ) : null}
                                    </div>
                                    <div className="text-right">
                                      <div className="text-zinc-600 dark:text-dark-text-secondary">
                                        Entregado: {formatCurrency(montoEntregado)}
                                      </div>
                                      <div className="text-zinc-600 dark:text-dark-text-secondary">
                                        Gastado: {formatCurrency(montoGastado)}
                                      </div>
                                      {realizado && Math.abs(diferencia) > 0.01 ? (
                                        <div className="font-semibold text-zinc-900 dark:text-white">
                                          {diferencia > 0 ? 'Devuelve' : 'Reintegro'}:{' '}
                                          {formatCurrency(Math.abs(diferencia))}
                                        </div>
                                      ) : null}
                                      {!realizado && (
                                        <button
                                          type="button"
                                          onClick={() => handleAbrirGasto(egreso)}
                                          className="mt-2 whitespace-nowrap rounded-xl border border-primary/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-900 transition hover:border-primary/60 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                                        >
                                          Registrar gasto
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {historialCadete && (
        <div className="fixed inset-0 z-[100000] flex items-start justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="flex w-full max-w-4xl max-h-[90vh] flex-col rounded-lg bg-white p-3 shadow-xl dark:bg-dark-card">
            <div className="mb-2 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                  Historial - {historialCadete.nombre}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex flex-col">
                  <input
                    type="date"
                    className="input-field text-xs py-1 px-2"
                    value={historialFechaFiltro}
                    onChange={(e) => setHistorialFechaFiltro(e.target.value)}
                  />
                  <button
                    type="button"
                    className="text-[10px] font-semibold text-primary hover:underline dark:text-primary-light"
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
                  className="rounded p-1 text-zinc-900 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  X
                </button>
              </div>
            </div>

            {historialLoading ? (
              <p className="text-xs text-zinc-600 dark:text-dark-text-secondary">Cargando historial...</p>
            ) : historialMovimientos.length === 0 ? (
              <p className="text-xs text-zinc-600 dark:text-dark-text-secondary">
                No hay movimientos registrados.
              </p>
            ) : (
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="space-y-1.5">
                  {historialMovimientos.map((movimiento) => {
                    if (movimiento.tipo === 'pedido' && movimiento.pedido) {
                      const pedido = movimiento.pedido;
      const totalPedido = calcularTotalPedido(pedido as PedidoCadete);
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
                        <div key={`pedido-${pedido.id}`} className="rounded-md border border-primary/15 bg-primary/5 p-2 dark:border-dark-border dark:bg-dark-bg">
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div className="space-y-0.5">
                              <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                                {pedido.pedido_reventa ? `R${pedido.pedido_reventa}` : 'Pedido'} - {clienteNombre}
                              </div>
                              <div className="text-[10px] text-zinc-500 dark:text-dark-text-secondary">
                                {formatDateDisplay(pedido.fecha_entrega)}
                              </div>
                            </div>
                            <div className="space-y-0.5">
                              <div className="text-[10px] text-zinc-600 dark:text-dark-text-secondary">
                                Total: {formatCurrency(totalPedido)}
                              </div>
                              <div className="text-[10px] text-zinc-600 dark:text-dark-text-secondary">
                                Saldo: {formatCurrency(saldoPrevio)}
                              </div>
                              <div className="text-[10px] font-semibold text-zinc-900 dark:text-white">
                                Esperado: {formatCurrency(totalEsperado)}
                              </div>
                            </div>
                            <div className="text-right space-y-0.5">
                              <div className="text-[10px] text-zinc-600 dark:text-dark-text-secondary">
                                Pagado: {montoPagado !== null && montoPagado !== undefined ? formatCurrency(montoPagado) : '--'}
                              </div>
                              <div className="text-[10px] font-semibold text-zinc-900 dark:text-white">
                                {estadoPago}
                              </div>
                            </div>
                          </div>

                          {pedido.items?.length ? (
                            <div className="mt-1.5 rounded border border-primary/10 bg-white p-1.5 text-[10px] text-zinc-900 dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
                              <div className="space-y-0.5">
                                {pedido.items.map((item, index) => (
                                  <div key={`${pedido.id}-${index}`} className="flex items-center justify-between">
                                    <span>{item.reventa_productos?.nombre ?? 'Producto'}</span>
                                    <span className="font-semibold">
                                      {formatCurrency(item.reventa_productos?.precio ?? 0)} x
                                      {formatCantidadReventa(
                                        item.reventa_productos?.nombre ?? '',
                                        Number(item.cantidad),
                                        item.unidad
                                      )}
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
                      const observacion =
                        (egreso as any).observaciones ?? (egreso as any).observacion;

                      return (
                        <div
                          key={`egreso-${egreso.id}`}
                          className="rounded-md border border-primary/15 bg-white p-2 text-xs text-zinc-900 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 font-semibold">
                                <span className="text-xs">{egreso.concepto}</span>
                                {egreso.egreso_reventa ? (
                                  <span className="text-[10px] font-semibold text-zinc-600 dark:text-dark-text-secondary">
                                    E{egreso.egreso_reventa}
                                  </span>
                                ) : null}
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                                    egreso.egreso_realizado
                                      ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                      : 'bg-amber-100 text-zinc-900 dark:bg-amber-900/30 dark:text-white'
                                  }`}
                                >
                                  {egreso.egreso_realizado ? 'Realizado' : 'Pendiente'}
                                </span>
                              </div>
                              <div className="text-[10px] text-zinc-500 dark:text-dark-text-secondary">
                                {formatDateDisplay(egreso.fecha)}
                                {observacion ? ` - ${observacion}` : ''}
                              </div>
                            </div>
                            <div className="text-right space-y-0.5">
                              <div className="text-[10px] text-zinc-600 dark:text-dark-text-secondary">
                                Entregado: {formatCurrency(montoEntregado)}
                              </div>
                              <div className="text-[10px] text-zinc-600 dark:text-dark-text-secondary">
                                Gastado: {formatCurrency(montoGastado)}
                              </div>
                              {egreso.egreso_realizado && Math.abs(diferencia) > 0.01 ? (
                                <div className="text-[10px] font-semibold text-zinc-900 dark:text-white">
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

      {revertirTarget && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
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
            <p className="text-xs text-zinc-600 dark:text-dark-text-secondary">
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

      {eliminarTarget && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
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
            <p className="text-xs text-zinc-600 dark:text-dark-text-secondary">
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
                className="btn-danger btn-sm"
                onClick={() => void handleEliminarPedido()}
                disabled={eliminarSaving}
              >
                {eliminarSaving ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pagoModalOpen && pagoTarget && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                Registrar pago
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPagoModalOpen(false);
                  setPagoTarget(null);
                  setPagoNoPago(false);
                }}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-2 text-xs text-zinc-600 dark:text-dark-text-secondary">
              <div className="flex justify-between">
                <span className="font-semibold text-zinc-900 dark:text-white">Cliente:</span>
                <span>{pagoTarget.clienteNombre}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-zinc-900 dark:text-white">Total pedido:</span>
                <span>{formatCurrency(pagoTarget.totalPedido)}</span>
              </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-zinc-900 dark:text-white">Saldo previo:</span>
                  <span>{formatCurrency(saldoPrevioPago)}</span>
                </div>
                {pagoTarget.montoPagadoActual > 0 ? (
                  <div className="flex justify-between">
                    <span className="font-semibold text-zinc-900 dark:text-white">Pagado previamente:</span>
                    <span>{formatCurrency(pagoTarget.montoPagadoActual)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-primary/20 pt-2 dark:border-dark-border">
                  <span className="font-semibold text-zinc-900 dark:text-white">Saldo pendiente:</span>
                  <span className="font-bold text-primary dark:text-primary-light">{formatCurrency(totalEsperadoPago)}</span>
                </div>
              </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-zinc-900 dark:text-white">
                Monto recibido
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field w-full"
                value={formatNumberInput(pagoMonto)}
                onChange={(e) => {
                  setPagoMonto(stripNonDigits(e.target.value));
                  setPagoNoPago(false);
                }}
                placeholder="0"
                autoFocus
                disabled={pagoNoPago}
              />
              <label className="mt-1.5 flex items-center gap-2 text-xs text-zinc-700 dark:text-dark-text/80">
                <input
                  type="checkbox"
                  checked={pagoNoPago}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPagoNoPago(checked);
                    setPagoMonto(checked ? '0' : '');
                  }}
                />
                No pagó
              </label>
            </div>

            {pagoPreview && (
              <div
                className={`mt-2.5 rounded-md border p-2.5 text-xs ${
                  pagoPreview.estado === 'completo'
                    ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300'
                    : pagoPreview.estado === 'a_favor'
                      ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300'
                      : 'border-amber-300 bg-amber-50 text-zinc-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-white'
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
                  setPagoNoPago(false);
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

      {gastoModalOpen && gastoTarget && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                Registrar gasto
              </h3>
              <button
                type="button"
                onClick={() => {
                  setGastoModalOpen(false);
                  setGastoTarget(null);
                }}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-2 text-xs text-zinc-600 dark:text-dark-text-secondary">
              <div className="flex justify-between">
                <span className="font-semibold text-zinc-900 dark:text-white">Concepto:</span>
                <span>{gastoTarget.concepto}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-zinc-900 dark:text-white">Fecha:</span>
                <span>{formatDateDisplay(gastoTarget.fecha)}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-zinc-900 dark:text-white">Entregado:</span>
                <span>{formatCurrency((gastoTarget as any).monto_entregado ?? 0)}</span>
              </div>
              {gastoTarget.egreso_reventa ? (
                <div className="flex justify-between">
                  <span className="font-semibold text-zinc-900 dark:text-white">Egreso:</span>
                  <span>E{gastoTarget.egreso_reventa}</span>
                </div>
              ) : null}
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-zinc-900 dark:text-white">
                Monto gastado
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field w-full"
                value={formatNumberInput(gastoMonto)}
                onChange={(e) => setGastoMonto(stripNonDigits(e.target.value))}
                placeholder="0"
                autoFocus
              />
            </div>

            {gastoPreview && (
              <div
                className={`mt-2.5 rounded-md border p-2.5 text-xs ${
                  gastoPreview.estado === 'completo'
                    ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300'
                    : gastoPreview.estado === 'devuelve'
                      ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300'
                      : 'border-amber-300 bg-amber-50 text-zinc-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-white'
                }`}
              >
                {gastoPreview.estado === 'completo' && <div className="font-semibold">Sin devolucion</div>}
                {gastoPreview.estado === 'devuelve' && (
                  <div className="font-semibold">Devuelve: {formatCurrency(gastoPreview.diferencia)}</div>
                )}
                {gastoPreview.estado === 'reintegro' && (
                  <div className="font-semibold">Reintegro: {formatCurrency(Math.abs(gastoPreview.diferencia))}</div>
                )}
              </div>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => {
                  setGastoModalOpen(false);
                  setGastoTarget(null);
                }}
                disabled={gastoSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm"
                onClick={() => void handleConfirmarGasto()}
                disabled={gastoSaving || !gastoPreview}
              >
                {gastoSaving ? 'Registrando...' : 'Registrar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



