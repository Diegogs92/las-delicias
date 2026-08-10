'use client';

import { useState, useCallback, useEffect, useMemo, useRef, forwardRef, useImperativeHandle, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Pencil, Trash2, Plus, Star, ChevronRight, ChevronDown, History } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumber, formatNumberInput, parseNumberInput, stripNonDigits, stripNonDigitsAllowDecimal } from '@/lib/format';
import {
  formatDate,
  formatDateDisplay,
} from '../../lib/dates';
import { EntregaQuickModal } from '../entregas/EntregaQuickModal';
import { buildReventaEntregaPdfHtml } from '@/lib/reventa/entregaPdf';
import { ProductCombobox } from '@/components/inputs/ProductCombobox';
import type { ReventaCliente, ReventaCadete, ReventaProducto } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { createPortal } from 'react-dom';
import { formatearInstanteAR } from '@/lib/fechas';

const SPECIAL_CLIENTE_NAMES = ['FANZOLATO', 'CANTINA'];
const normalizeClienteNombre = (value: string) => value.trim().toLowerCase();
const SPECIAL_CLIENTE_SET = new Set(SPECIAL_CLIENTE_NAMES.map(normalizeClienteNombre));
const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isSpecialCliente = (nombre: string) => SPECIAL_CLIENTE_SET.has(normalizeClienteNombre(nombre));
const isLegacySalonSchemaError = (error: any) => {
  const message = typeof error?.message === 'string' ? error.message : '';
  const details = typeof error?.details === 'string' ? error.details : '';
  const combined = `${message} ${details}`.toLowerCase();
  return (
    error?.code === '42703' ||
    error?.code === '23502' ||
    combined.includes('cliente_id') ||
    (combined.includes('nombre') && combined.includes('column'))
  );
};
const WEEK_DAYS = [
  { value: 1, label: 'LUN' },
  { value: 2, label: 'MAR' },
  { value: 3, label: 'MIE' },
  { value: 4, label: 'JUE' },
  { value: 5, label: 'VIE' },
  { value: 6, label: 'SAB' },
  { value: 7, label: 'DOM' },
];
const DAY_LABELS: Record<number, string> = WEEK_DAYS.reduce(
  (acc, day) => {
    acc[day.value] = day.label;
    return acc;
  },
  {} as Record<number, string>
);
const formatDayRanges = (days: number[]) => {
  const unique = Array.from(new Set(days)).sort((a, b) => a - b);
  if (!unique.length) return '';
  if (unique.includes(0)) return 'TODOS';
  const ranges: Array<[number, number]> = [];
  let start = unique[0];
  let prev = unique[0];
  for (let i = 1; i < unique.length; i += 1) {
    const current = unique[i];
    if (current === prev + 1) {
      prev = current;
      continue;
    }
    ranges.push([start, prev]);
    start = current;
    prev = current;
  }
  ranges.push([start, prev]);
  const formatRange = (range: [number, number]) => {
    const [from, to] = range;
    if (from === to) return DAY_LABELS[from] ?? String(from);
    if (to === from + 1) {
      return `${DAY_LABELS[from] ?? from} Y ${DAY_LABELS[to] ?? to}`;
    }
    return `${DAY_LABELS[from] ?? from} A ${DAY_LABELS[to] ?? to}`;
  };
  return ranges.map((range) => formatRange(range)).join(' / ');
};
const buildPlantillaSignature = (items: any[]) =>
  JSON.stringify(
    (items ?? [])
      .map((item: any) => ({
        producto_id: item.producto_id ?? '',
        cantidad: Number(item.cantidad ?? 0),
        unidad: item.unidad ?? 'un',
        observaciones: item.observaciones ?? '',
      }))
      .sort((a, b) => {
        const producto = a.producto_id.localeCompare(b.producto_id);
        if (producto) return producto;
        const cantidad = a.cantidad - b.cantidad;
        if (cantidad) return cantidad;
        const unidad = a.unidad.localeCompare(b.unidad);
        if (unidad) return unidad;
        return a.observaciones.localeCompare(b.observaciones);
      })
  );

const getUnidadesPermitidas = (producto?: ReventaProducto) => {
  const permiteUn = producto?.permite_un ?? true;
  const permitePaq = producto?.permite_paq ?? true;
  const permiteGr = producto?.permite_gr ?? false;
  const permiteKg = producto?.permite_kg ?? false;
  const unidades: Array<'un' | 'paq' | 'gr' | 'kg'> = [];
  if (permiteUn) unidades.push('un');
  if (permitePaq) unidades.push('paq');
  if (permiteGr) unidades.push('gr');
  if (permiteKg) unidades.push('kg');
  return unidades.length ? unidades : ['un'];
};
const getUnidadesPermitidasSalon = (producto?: SalonProducto) => {
  const permiteUn = producto?.permite_un ?? true;
  const permitePaq = producto?.permite_paq ?? true;
  const permiteGr = producto?.permite_gr ?? false;
  const permiteKg = producto?.permite_kg ?? false;
  const unidades: Array<'un' | 'paq' | 'gr' | 'kg'> = [];
  if (permiteUn) unidades.push('un');
  if (permitePaq) unidades.push('paq');
  if (permiteGr) unidades.push('gr');
  if (permiteKg) unidades.push('kg');
  return unidades.length ? unidades : ['un'];
};

const getDayOfWeekFromDate = (dateValue: string) => {
  if (!dateValue) return 1;
  const date = new Date(`${dateValue}T00:00:00`);
  const jsDay = date.getDay(); // 0=Sun ... 6=Sat
  return jsDay === 0 ? 7 : jsDay;
};

const getWeekDayLabel = (dayValue: number) =>
  WEEK_DAYS.find((day) => day.value === dayValue)?.label ?? '';
const isFanzolato = (nombre: string) => normalizeClienteNombre(nombre) === 'fanzolato';
const formatMonthInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};
const formatMonthLabel = (monthValue: string) => {
  if (!monthValue) return '';
  const date = new Date(`${monthValue}-01T00:00:00`);
  if (Number.isNaN(date.getTime())) return monthValue;
  const label = date.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
};
const normalizeSignedNumberInput = (value: string) => {
  const trimmed = value.trim();
  const isNegative = trimmed.startsWith('-');
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return isNegative ? '-' : '';
  return `${isNegative ? '-' : ''}${digits}`;
};
const parseSignedNumberInput = (value: string) => {
  const normalized = normalizeSignedNumberInput(value);
  const isNegative = normalized.startsWith('-');
  const digits = normalized.replace(/[^\d]/g, '');
  const amount = digits ? Number(digits) : 0;
  return isNegative ? -amount : amount;
};
const isManualSaldoAjuste = (nota?: string | null) =>
  (nota ?? '').trim().toLowerCase().includes('ajuste manual de saldo');
const isSaldoEditFromButton = (ajuste: HistorialAjusteManual) =>
  isManualSaldoAjuste(ajuste.nota) || !ajuste.pedido_id;
const computeManualSaldoObjetivoMap = (ajustes: HistorialAjusteManual[]) => {
  const sorted = [...ajustes].sort((a, b) => {
    const aTime = new Date(a.created_at ?? `${a.pedido_fecha}T00:00:00`).getTime();
    const bTime = new Date(b.created_at ?? `${b.pedido_fecha}T00:00:00`).getTime();
    if (aTime !== bTime) return aTime - bTime;
    return (a.id ?? '').localeCompare(b.id ?? '', 'es');
  });

  let saldoAcumulado = 0;
  const result: Record<string, number> = {};
  sorted.forEach((ajuste) => {
    saldoAcumulado += Number(ajuste.monto ?? 0);
    if (isSaldoEditFromButton(ajuste)) {
      result[ajuste.id] = saldoAcumulado;
    }
  });
  return result;
};
type SaldoBadgeEstado = 'al_dia' | 'a_favor' | 'deuda';
type SaldoBadgeInfo = { estado: SaldoBadgeEstado; monto: number };
const computeSaldoBadgeFromSaldo = (saldo: number): SaldoBadgeInfo => {
  if (Math.abs(saldo) < 0.01) return { estado: 'al_dia', monto: 0 };
  if (saldo > 0) return { estado: 'a_favor', monto: saldo };
  return { estado: 'deuda', monto: Math.abs(saldo) };
};
const getAjusteAutorLabel = (ajuste: HistorialAjusteManual) => {
  const nombre = (ajuste.created_by_nombre ?? '').trim();
  if (nombre) return nombre;
  const usuario = (ajuste.created_by_username ?? '').trim();
  if (usuario) return usuario;
  return 'Sin dato';
};
const isMissingAjusteAuthorColumnError = (error: any) => {
  const message = `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase();
  return (
    error?.code === '42703' &&
    (message.includes('created_by_username') || message.includes('created_by_nombre'))
  );
};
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

const formatPromocionDetalle = (detalle?: ReventaPromocion['detalle']) => {
  if (!detalle) return '';
  if (detalle.tipo === 'surtidas') return 'Surtidas';
  const items = detalle.items ?? [];
  if (!items.length) return '';
  return items.map((item) => `${item.nombre}: ${item.cantidad}`).join(', ');
};

const formatPromoTotalLabel = (total: number, unidad?: ReventaPromocion['unidad']) => {
  if (!Number.isFinite(total)) return '0';
  if (unidad === 'kg' || unidad === 'gr') {
    return total.toLocaleString('es-AR', {
      minimumFractionDigits: total % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  return formatNumberInput(String(total));
};

interface DevolucionItem {
  itemId: string;
  pedidoId: string;
  productoId: string;
  nombre: string;
  precio: number;
  cantidadOriginal: number;
  cantidadDevolver: number | string | '';
  unidad: 'gr' | 'kg' | 'un' | 'paq' | null;
  fuentes?: Array<{
    itemId: string;
    pedidoId: string;
    cantidadOriginal: number;
    precio: number;
  }>;
}

interface SalonCliente {
  id: string;
  nombre: string;
}

interface SalonProducto {
  id: string;
  nombre: string;
  precio: number;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
}

interface HistorialDevolucion {
  id: string;
  fecha_entrega: string;
  cantidad: number;
  precio_unitario?: number | null;
  subtotal?: number | null;
  producto?: { nombre?: string | null } | null;
}

interface HistorialAjusteManual {
  id: string;
  pedido_fecha: string;
  monto: number;
  nota: string | null;
  pedido_id?: string | null;
  created_at?: string | null;
  created_by_username?: string | null;
  created_by_nombre?: string | null;
}

interface ReventaPromocion {
  id: string;
  producto: string;
  precio: number;
  cantidad: number;
  unidad?: 'un' | 'kg' | 'paq' | 'gr' | null;
  detalle?: {
    tipo: 'surtidas' | 'detalle';
    items?: Array<{ nombre: string; cantidad: number }>;
  } | null;
}

interface EntregaPromocionItem {
  promocion_id: string;
  cantidad: number | '';
}

interface SalonPedidoItem {
  variedad: string;
  cantidad: number | string | '';
  unidad: 'un' | 'paq' | 'gr' | 'kg';
  precio: number;
}

interface SalonPedido {
  id: string;
  salonClienteId: string;
  fecha: string;
  items: SalonPedidoItem[];
  observaciones?: string | null;
}
interface SalonPagoHistorial {
  id: string;
  salonClienteId: string;
  mes: string;
  monto: number;
  createdAt: string;
}

type ClientesTabMode = 'clientes' | 'cantina' | 'fanzolato' | 'mensuales';

export interface ClientesTabHandle {
  openPrearmado: (clienteId: string) => void;
  openEntrega: (clienteId: string, vista: 'pedido' | 'entrega') => void;
  openEliminarPrearmado: (clienteId: string) => void;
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
  mode?: ClientesTabMode;
  onResumenRefresh?: () => void;
}

export const ClientesTab = forwardRef<ClientesTabHandle, ClientesTabProps>(function ClientesTab({
  clientesHook,
  saldosHook,
  productosHook,
  cadetesHook,
  showToast,
  onResumenRefresh,
  mode = 'clientes',
}: ClientesTabProps, ref) {
  const { clientes, loading, crearCliente, actualizarCliente, eliminarCliente, desbloquearCliente } = clientesHook;
  const { saldosMap, registrarAjusteEntrega, refetch: refetchSaldos } = saldosHook;
  const { productosActivos } = productosHook;
  const { cadetes } = cadetesHook;
  const { isAdmin, isDeveloper, username, userName } = useAuth();
  const triggerResumenRefresh = useCallback(() => {
    onResumenRefresh?.();
  }, [onResumenRefresh]);

  // Estado
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [searchClientes, setSearchClientes] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');
  const [expandedLetters, setExpandedLetters] = useState<Record<string, boolean>>({});
  const [prearmModalOpen, setPrearmModalOpen] = useState(false);
  const [prearmDiasModalOpen, setPrearmDiasModalOpen] = useState(false);
  const [prearmCliente, setPrearmCliente] = useState<ReventaCliente | null>(null);
  const [prearmItems, setPrearmItems] = useState<
    Array<{ producto_id: string; cantidad: number | string | ''; observaciones: string; unidad: 'gr' | 'kg' | 'un' | 'paq' }>
  >([]);
  const [prearmPromos, setPrearmPromos] = useState<EntregaPromocionItem[]>([]);
  const [prearmObservaciones, setPrearmObservaciones] = useState('');
  const [prearmLoading, setPrearmLoading] = useState(false);
  const [prearmSaving, setPrearmSaving] = useState(false);
  const [prearmDiasSeleccionados, setPrearmDiasSeleccionados] = useState<number[]>([
    getDayOfWeekFromDate(formatDate(new Date())),
  ]);
  const [prearmDiaActivo, setPrearmDiaActivo] = useState<number>(
    getDayOfWeekFromDate(formatDate(new Date()))
  );
  const [prearmPlantillasMap, setPrearmPlantillasMap] = useState<
    Record<
      number,
      {
        id: string;
        items: Array<{ producto_id: string; cantidad: number; observaciones: string; unidad: 'gr' | 'kg' | 'un' | 'paq' }>;
        promos: Array<{ promocion_id: string; cantidad: number }>;
      }
    >
  >({});
  const [prearmadoMap, setPrearmadoMap] = useState<Record<string, boolean>>({});
  const [prearmadoDiasMap, setPrearmadoDiasMap] = useState<Record<string, string[]>>({});
  const [prearmadoDiasPermitidosMap, setPrearmadoDiasPermitidosMap] = useState<Record<string, number[]>>({});
  const [prearmadoLoading, setPrearmadoLoading] = useState(false);
  const [confirmEliminarPrearmadoOpen, setConfirmEliminarPrearmadoOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const prearmModalRef = useRef<HTMLDivElement | null>(null);
  const salonModalRef = useRef<HTMLDivElement | null>(null);

  // Modal de entrega rápida
  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [entregaTipoModalOpen, setEntregaTipoModalOpen] = useState(false);
  const [entregaPaso, setEntregaPaso] = useState<'inicio' | 'cadete'>('inicio');
  const [entregaModo, setEntregaModo] = useState<'local' | 'cadete' | null>(null);
  const [entregaVista, setEntregaVista] = useState<'pedido' | 'entrega'>('pedido');
  const [entregaCadeteId, setEntregaCadeteId] = useState('');
  const [pedidosDiaMap, setPedidosDiaMap] = useState<Record<string, boolean>>({});
  const [pedidosDiaEntregadoMap, setPedidosDiaEntregadoMap] = useState<Record<string, boolean>>({});
  const [saldoBadgeMap, setSaldoBadgeMap] = useState<Record<string, SaldoBadgeInfo>>({});
  const [entregaCrearNuevo, setEntregaCrearNuevo] = useState(false);
  const [pedidosDiaFecha] = useState(() => formatDate(new Date()));
  const diaSemanaHoy = useMemo(() => getDayOfWeekFromDate(pedidosDiaFecha), [pedidosDiaFecha]);
  const etiquetaDiaHoy = useMemo(() => DAY_LABELS[diaSemanaHoy] ?? '', [diaSemanaHoy]);
  const [entregaSeleccionada, setEntregaSeleccionada] = useState<{
    clienteId: string;
    clienteNombre: string;
    saldoPrevio: number;
    esEspecial: boolean;
  } | null>(null);
  const [entregaFecha, setEntregaFecha] = useState(() => formatDate(new Date()));
  const [entregaDiaPlantilla, setEntregaDiaPlantilla] = useState(() =>
    getDayOfWeekFromDate(formatDate(new Date()))
  );

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditing =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        (target && target.getAttribute('contenteditable') === 'true');
      if (!isEditing && event.key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (event.key === 'Escape' && searchClientes) {
        setSearchClientes('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchClientes]);
  const [entregaPedidoId, setEntregaPedidoId] = useState<string | null>(null);
  const [entregaPedidoEntregado, setEntregaPedidoEntregado] = useState(false);
  const [entregaPedidoReventa, setEntregaPedidoReventa] = useState<number | null>(null);
  const [entregaItems, setEntregaItems] = useState<
    Array<{ producto_id: string; cantidad: number | string | ''; observaciones: string; unidad: 'gr' | 'kg' | 'un' | 'paq'; precio: number }>
  >([]);
  const [entregaObservaciones, setEntregaObservaciones] = useState('');
  const [entregaPromos, setEntregaPromos] = useState<EntregaPromocionItem[]>([]);
  const [entregaLoadingPedido, setEntregaLoadingPedido] = useState(false);
  const [entregaPedidoEncontrado, setEntregaPedidoEncontrado] = useState(false);
  const entregaItemsDirtyRef = useRef(false);
  const entregaObservacionesDirtyRef = useRef(false);
  const [devolucionModalOpen, setDevolucionModalOpen] = useState(false);
  const [devolucionCliente, setDevolucionCliente] = useState<ReventaCliente | null>(null);
  const [devolucionFecha, setDevolucionFecha] = useState(() => formatDate(new Date()));
  const [devolucionPedidoId, setDevolucionPedidoId] = useState<string | null>(null);
  const [devolucionPedidoEntregado, setDevolucionPedidoEntregado] = useState(false);
  const [devolucionPedidoEncontrado, setDevolucionPedidoEncontrado] = useState(false);
  const [devolucionItems, setDevolucionItems] = useState<DevolucionItem[]>([]);
  const [devolucionSeleccionItems, setDevolucionSeleccionItems] = useState<DevolucionItem[]>([]);
  const [devolucionLoading, setDevolucionLoading] = useState(false);
  const [devolucionSaving, setDevolucionSaving] = useState(false);
  const [devolucionObservaciones, setDevolucionObservaciones] = useState('');
  const [deleteClienteTarget, setDeleteClienteTarget] = useState<{
    id: string;
    nombre: string;
  } | null>(null);
  const [cobroSinMercaderiaTarget, setCobroSinMercaderiaTarget] = useState<ReventaCliente | null>(null);
  const [cobroSinMercaderiaMonto, setCobroSinMercaderiaMonto] = useState('');
  const [cobroSinMercaderiaNota, setCobroSinMercaderiaNota] = useState('');
  const [cobroSinMercaderiaSaving, setCobroSinMercaderiaSaving] = useState(false);
  const [historialCliente, setHistorialCliente] = useState<ReventaCliente | null>(null);
  const [historialLoading, setHistorialLoading] = useState(false);
  const [historialDeleting, setHistorialDeleting] = useState(false);
  const [historialDeleteTarget, setHistorialDeleteTarget] = useState<{
    id: string;
    fecha_entrega: string;
    pedido_reventa?: number | null;
  } | null>(null);
  const [historialDevolucionDeleteTarget, setHistorialDevolucionDeleteTarget] = useState<HistorialDevolucion | null>(null);
  const [historialDevolucionDeleting, setHistorialDevolucionDeleting] = useState(false);
  const [historialPedidos, setHistorialPedidos] = useState<
    Array<{
      id: string;
      pedido_reventa?: number | null;
      fecha_entrega: string;
      created_at?: string | null;
      cadete_id?: string | null;
      monto_pagado?: number | null;
      saldo_previo?: number | null;
      entregado?: boolean | null;
      items: Array<{ cantidad: number; unidad?: 'gr' | 'kg' | 'un' | 'paq' | null; reventa_productos: { nombre: string; precio: number } }>;
      promos?: Array<{
        cantidad: number;
        promocion?: {
          producto: string;
          precio: number;
          unidad?: 'un' | 'kg' | 'paq' | 'gr' | null;
          cantidad?: number;
          detalle?: {
            tipo: 'surtidas' | 'detalle';
            items?: Array<{ nombre: string; cantidad: number }>;
          } | null;
        } | null;
      }>;
    }>
  >([]);
  const [historialDevoluciones, setHistorialDevoluciones] = useState<HistorialDevolucion[]>([]);
  const [historialAjustesManuales, setHistorialAjustesManuales] = useState<HistorialAjusteManual[]>([]);
  const [historialAjustesSaldoObjetivoMap, setHistorialAjustesSaldoObjetivoMap] = useState<Record<string, number>>({});
  const [historialFechaDesdeFiltro, setHistorialFechaDesdeFiltro] = useState('');
  const [historialFechaHastaFiltro, setHistorialFechaHastaFiltro] = useState('');
  const [saldoEditTarget, setSaldoEditTarget] = useState<ReventaCliente | null>(null);
  const [saldoEditValue, setSaldoEditValue] = useState('');
  const [saldoEditSaving, setSaldoEditSaving] = useState(false);
  const [salonClientes, setSalonClientes] = useState<SalonCliente[]>([]);
  const [salonProductos, setSalonProductos] = useState<SalonProducto[]>([]);
  const [promocionesReventa, setPromocionesReventa] = useState<ReventaPromocion[]>([]);
  const [promocionesLoading, setPromocionesLoading] = useState(false);
  const [salonPedidosMap, setSalonPedidosMap] = useState<Record<string, SalonPedido>>({});
  const [salonPedidosTotales, setSalonPedidosTotales] = useState<Record<string, number>>({});
  const [salonPagosMap, setSalonPagosMap] = useState<Record<string, number>>({});
  const [salonPagosHistorialMap, setSalonPagosHistorialMap] = useState<Record<string, SalonPagoHistorial[]>>({});
  const [salonLoading, setSalonLoading] = useState(false);
  const [salonMonth, setSalonMonth] = useState(() => formatMonthInput(new Date()));
  const [salonWeek, setSalonWeek] = useState(0);
  const [salonAgregarOpen, setSalonAgregarOpen] = useState(false);
  const [salonClienteNombre, setSalonClienteNombre] = useState('');
  const [salonPedidoOpen, setSalonPedidoOpen] = useState(false);
  const [salonPedidoCliente, setSalonPedidoCliente] = useState<SalonCliente | null>(null);
  const [salonPedidoItems, setSalonPedidoItems] = useState<SalonPedidoItem[]>([]);
  const [salonPedidoFecha, setSalonPedidoFecha] = useState(() => formatDate(new Date()));
  const [salonPedidoSaving, setSalonPedidoSaving] = useState(false);
  const [salonPedidoObservaciones, setSalonPedidoObservaciones] = useState('');
  const [salonPagoOpen, setSalonPagoOpen] = useState(false);
  const [salonPagoCliente, setSalonPagoCliente] = useState<SalonCliente | null>(null);
  const [salonPagoMonto, setSalonPagoMonto] = useState('');
  const [salonPagoSaving, setSalonPagoSaving] = useState(false);
  const [salonHistorialCliente, setSalonHistorialCliente] = useState<SalonCliente | null>(null);
  const [salonHistorialFechaDesdeFiltro, setSalonHistorialFechaDesdeFiltro] = useState('');
  const [salonHistorialFechaHastaFiltro, setSalonHistorialFechaHastaFiltro] = useState('');
  const [salonPagoEditTarget, setSalonPagoEditTarget] = useState<SalonPagoHistorial | null>(null);
  const [salonPagoDeleteTarget, setSalonPagoDeleteTarget] = useState<SalonPagoHistorial | null>(null);
  const [salonPagoEditMonto, setSalonPagoEditMonto] = useState('');
  const [salonPagoEditSaving, setSalonPagoEditSaving] = useState(false);
  const mostrarPreciosDevolucion = devolucionCliente
    ? !isSpecialCliente(devolucionCliente.nombre)
    : true;

  const productosOrdenados = useMemo(
    () => productosActivos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [productosActivos]
  );
  const searchTerm = useMemo(() => searchClientes.trim().toLowerCase(), [searchClientes]);
  const clientesVisibles = useMemo(() => {
    if (mode === 'cantina') {
      return clientes.filter((cliente) => normalizeClienteNombre(cliente.nombre) === 'cantina');
    }
    if (mode === 'fanzolato') {
      return clientes.filter((cliente) => normalizeClienteNombre(cliente.nombre) === 'fanzolato');
    }
    if (mode === 'mensuales') {
      return [];
    }
    return clientes.filter((cliente) => !isSpecialCliente(cliente.nombre));
  }, [clientes, mode]);
  const allowCrearCliente = mode === 'clientes';
  const allowBuscarCliente = mode === 'clientes';
  const isSpecialTab = mode === 'cantina' || mode === 'fanzolato';
  const clientesEspeciales = useMemo(() => {
    return clientesVisibles
      .filter((cliente) => isSpecialCliente(cliente.nombre))
      .filter((cliente) => !searchTerm || normalizeStr(cliente.nombre).includes(normalizeStr(searchTerm)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [clientesVisibles, searchTerm]);
  const clientesRegulares = useMemo(() => {
    return clientesVisibles
      .filter((cliente) => !isSpecialCliente(cliente.nombre))
      .filter((cliente) => !searchTerm || normalizeStr(cliente.nombre).includes(normalizeStr(searchTerm)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [clientesVisibles, searchTerm]);
  const saldoPendienteTotal = useMemo(() => {
    return clientesVisibles.reduce((acc, cliente) => {
      const saldo = Number(saldosMap[cliente.id] ?? 0);
      return saldo < 0 ? acc + Math.abs(saldo) : acc;
    }, 0);
  }, [clientesVisibles, saldosMap]);
  const clientesConSaldo = useMemo(() => {
    return clientesVisibles.filter((cliente) => Number(saldosMap[cliente.id] ?? 0) < 0).length;
  }, [clientesVisibles, saldosMap]);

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
  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  useEffect(() => {
    if (!allowBuscarCliente) return undefined;

    const handleSearchShortcut = (event: KeyboardEvent) => {
      if (
        prearmModalOpen ||
        prearmDiasModalOpen ||
        entregaModalOpen ||
        devolucionModalOpen ||
        salonPedidoOpen ||
        salonPagoOpen ||
        salonAgregarOpen ||
        cobroSinMercaderiaTarget
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditableTarget =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditableTarget) return;

      const isSearchKey =
        (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) ||
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k');
      if (!isSearchKey) return;

      event.preventDefault();
      searchInputRef.current?.focus();
    };

    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, [
    allowBuscarCliente,
    prearmModalOpen,
    prearmDiasModalOpen,
    entregaModalOpen,
    devolucionModalOpen,
    salonPedidoOpen,
    salonPagoOpen,
    salonAgregarOpen,
    cobroSinMercaderiaTarget,
  ]);

  const prearmTotalPromos = useMemo(
    () =>
      prearmPromos.reduce((acc, item) => {
        const promo = promocionesReventa.find((p) => p.id === item.promocion_id);
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + Number(promo?.precio ?? 0) * cantidad;
      }, 0),
    [prearmPromos, promocionesReventa]
  );

  const prearmTotal = useMemo(
    () =>
      prearmItems.reduce((acc, item) => {
        const producto = productosOrdenados.find((p) => p.id === item.producto_id);
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + (producto ? Number(producto.precio ?? 0) : 0) * cantidad;
      }, 0) + prearmTotalPromos,
    [prearmItems, productosOrdenados, prearmTotalPromos]
  );

  const cargarSaldoBadges = useCallback(async () => {
    if (!clientes.length) {
      setSaldoBadgeMap({});
      return;
    }
    const nextMap: Record<string, SaldoBadgeInfo> = {};
    clientes.forEach((cliente) => {
      nextMap[cliente.id] = computeSaldoBadgeFromSaldo(Number(saldosMap[cliente.id] ?? 0));
    });
    setSaldoBadgeMap(nextMap);
  }, [clientes, saldosMap]);

  const cargarPedidosDia = useCallback(
    async (fechaTarget?: string) => {
      const fechaConsulta = fechaTarget ?? pedidosDiaFecha;
      if (!isValidDateString(fechaConsulta)) {
        setPedidosDiaMap({});
        setPedidosDiaEntregadoMap({});
        return;
      }
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('cliente_id, entregado, items:reventa_pedido_items(id), promos:reventa_pedido_promociones(id)')
          .eq('fecha_entrega', fechaConsulta);

        if (error) throw error;

        const nextMap: Record<string, boolean> = {};
        const nextEntregadoMap: Record<string, boolean> = {};
        const pendingMap: Record<string, boolean> = {};
        (data ?? []).forEach((row: any) => {
          const hasItems = Array.isArray(row?.items) && row.items.length > 0;
          const hasPromos = Array.isArray(row?.promos) && row.promos.length > 0;
          const hasPedido = hasItems || hasPromos;
          if (!row?.cliente_id || !hasPedido) return;
          nextMap[row.cliente_id] = true;
          if (!row.entregado) {
            pendingMap[row.cliente_id] = true;
          }
        });
        Object.keys(nextMap).forEach((clienteId) => {
          if (!pendingMap[clienteId]) nextEntregadoMap[clienteId] = true;
        });
        setPedidosDiaMap(nextMap);
        setPedidosDiaEntregadoMap(nextEntregadoMap);
      } catch (err) {
        console.error('Error cargando pedidos del dia:', err);
        showToast('No se pudieron cargar los pedidos del dia.', 'error');
      }
    },
    [isValidDateString, pedidosDiaFecha, showToast]
  );

  useEffect(() => {
    void cargarPedidosDia();
  }, [cargarPedidosDia]);

  useEffect(() => {
    void cargarSaldoBadges();
  }, [cargarSaldoBadges]);

  const cargarPrearmados = useCallback(async () => {
    if (!clientes.length) {
      setPrearmadoMap({});
      setPrearmadoDiasMap({});
      setPrearmadoDiasPermitidosMap({});
      return;
    }
    setPrearmadoLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_plantillas')
        .select('cliente_id, day_of_week, reventa_plantilla_items(producto_id, cantidad, observaciones, unidad)');

      if (error) throw error;

      const nextMap: Record<string, boolean> = {};
      const groupMap: Record<string, Map<string, number[]>> = {};
      (data ?? []).forEach((row: any) => {
        if (!row?.cliente_id) return;
        nextMap[row.cliente_id] = true;
        const signature = buildPlantillaSignature(row.reventa_plantilla_items ?? []);
        if (!groupMap[row.cliente_id]) {
          groupMap[row.cliente_id] = new Map();
        }
        const current = groupMap[row.cliente_id].get(signature) ?? [];
        const dayValue = Number(row.day_of_week ?? 0);
        if (!current.includes(dayValue)) {
          current.push(dayValue);
        }
        groupMap[row.cliente_id].set(signature, current);
      });
      setPrearmadoMap(nextMap);

      const nextDiasMap: Record<string, string[]> = {};
      const nextPermitidosMap: Record<string, number[]> = {};
      Object.entries(groupMap).forEach(([clienteId, groups]) => {
        const permitidos = new Set<number>();
        groups.forEach((days) => {
          days.forEach((day) => permitidos.add(day));
        });
        nextPermitidosMap[clienteId] = Array.from(permitidos.values());
        const labels = Array.from(groups.values())
          .map((days) => ({
            label: formatDayRanges(days),
            minDay: Math.min(...days.filter((day) => day !== 0)),
          }))
          .filter((entry) => entry.label);
        labels.sort((a, b) => a.minDay - b.minDay);
        nextDiasMap[clienteId] = labels.map((entry) => entry.label);
      });
      setPrearmadoDiasMap(nextDiasMap);
      setPrearmadoDiasPermitidosMap(nextPermitidosMap);
    } catch (err) {
      console.error('Error cargando prearmados:', err);
      showToast('No se pudo cargar el estado de prearmados.', 'error');
      setPrearmadoDiasMap({});
      setPrearmadoDiasPermitidosMap({});
    } finally {
      setPrearmadoLoading(false);
    }
  }, [clientes.length, showToast]);

  useEffect(() => {
    void cargarPrearmados();
  }, [cargarPrearmados]);

  const salonMonthDate = useMemo(() => {
    if (!salonMonth) return '';
    return `${salonMonth}-01`;
  }, [salonMonth]);

  const salonMonthRange = useMemo(() => {
    if (!salonMonth) return null;
    const [year, month] = salonMonth.split('-').map((value) => Number(value));
    if (!year || !month) return null;
    const start = formatDate(new Date(year, month - 1, 1));
    const end = formatDate(new Date(year, month, 0));
    return { start, end };
  }, [salonMonth]);

  const salonWeeks = useMemo(() => {
    if (!salonMonthRange) return [];
    const weeks: Array<{ label: string; start: string; end: string }> = [];
    const [year, month] = salonMonth.split('-').map((v) => Number(v));
    if (!year || !month) return [];
    const lastDay = new Date(year, month, 0).getDate();
    let weekNum = 1;
    let dayStart = 1;
    while (dayStart <= lastDay) {
      const dayEnd = Math.min(dayStart + 6, lastDay);
      weeks.push({
        label: `Sem ${weekNum}`,
        start: formatDate(new Date(year, month - 1, dayStart)),
        end: formatDate(new Date(year, month - 1, dayEnd)),
      });
      weekNum++;
      dayStart = dayEnd + 1;
    }
    return weeks;
  }, [salonMonth, salonMonthRange]);

  const salonFilteredPedidosMap = useMemo(() => {
    if (salonWeek === 0) return salonPedidosMap;
    const week = salonWeeks[salonWeek - 1];
    if (!week) return salonPedidosMap;
    const filtered: Record<string, SalonPedido> = {};
    for (const [key, pedido] of Object.entries(salonPedidosMap)) {
      if (pedido.fecha >= week.start && pedido.fecha <= week.end) {
        filtered[key] = pedido;
      }
    }
    return filtered;
  }, [salonPedidosMap, salonWeek, salonWeeks]);

  const salonFilteredTotales = useMemo(() => {
    const totales: Record<string, number> = {};
    for (const pedido of Object.values(salonFilteredPedidosMap)) {
      const total = pedido.items.reduce(
        (acc, item) => acc + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
        0
      );
      totales[pedido.salonClienteId] = Math.round(((totales[pedido.salonClienteId] ?? 0) + total) * 100) / 100;
    }
    return totales;
  }, [salonFilteredPedidosMap]);

  const salonClienteProductosSummary = useMemo(() => {
    const result: Record<string, Array<{ variedad: string; cantidadTotal: number; montoTotal: number }>> = {};
    for (const pedido of Object.values(salonPedidosMap)) {
      const clienteId = pedido.salonClienteId;
      for (const item of pedido.items) {
        if (!result[clienteId]) result[clienteId] = [];
        const existing = result[clienteId].find((r) => r.variedad === item.variedad);
        const cant = Number(item.cantidad ?? 0);
        const subtotal = cant * Number(item.precio ?? 0);
        if (existing) {
          existing.cantidadTotal += cant;
          existing.montoTotal += subtotal;
        } else {
          result[clienteId].push({ variedad: item.variedad, cantidadTotal: cant, montoTotal: subtotal });
        }
      }
    }
    for (const items of Object.values(result)) {
      items.sort((a, b) => a.variedad.localeCompare(b.variedad, 'es'));
      for (const item of items) {
        item.cantidadTotal = Math.round(item.cantidadTotal * 100) / 100;
        item.montoTotal = Math.round(item.montoTotal * 100) / 100;
      }
    }
    return result;
  }, [salonPedidosMap]);

  const cargarSalonProductos = useCallback(async () => {
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_productos_salon')
        .select('id, nombre, precio, activo, permite_un, permite_paq, permite_gr, permite_kg')
        .eq('activo', true)
        .order('nombre', { ascending: true });

      if (error) throw error;

      setSalonProductos((data ?? []) as SalonProducto[]);
    } catch (err) {
      console.error('Error cargando productos de salon:', err);
      showToast('No se pudieron cargar los productos de salon.', 'error');
    }
  }, [showToast]);

  const cargarSalonClientes = useCallback(async () => {
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_clientes_salon')
        .select('id, nombre')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const normalizados = (data ?? [])
        .map((row: any) => ({
          id: row.id,
          nombre: row?.nombre ?? 'Cliente',
        }))
        .filter((row: SalonCliente) => row.id);
      setSalonClientes(normalizados);
    } catch (err) {
      if (isLegacySalonSchemaError(err)) {
        try {
          const { data, error } = await (supabase as any)
            .from('reventa_clientes_salon')
            .select('id, cliente:reventa_clientes(nombre)')
            .order('created_at', { ascending: false });
          if (error) throw error;
          const normalizados = (data ?? [])
            .map((row: any) => ({
              id: row.id,
              nombre: row?.cliente?.nombre ?? 'Cliente',
            }))
            .filter((row: SalonCliente) => row.id);
          setSalonClientes(normalizados);
          return;
        } catch (fallbackErr) {
          console.error('Error cargando clientes salon (legacy):', fallbackErr);
        }
      }
      console.error('Error cargando clientes salon:', err);
      showToast('No se pudieron cargar los clientes de salon.', 'error');
    }
  }, [showToast]);

  const cargarPromocionesReventa = useCallback(async () => {
    setPromocionesLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('promociones')
        .select('id, producto, precio, cantidad, unidad, destino, activo, detalle')
        .eq('activo', true)
        .eq('destino', 'reventa')
        .order('producto', { ascending: true });

      if (error) throw error;

      setPromocionesReventa((data ?? []) as ReventaPromocion[]);
    } catch (err) {
      console.error('Error cargando promociones de reventa:', err);
      showToast('No se pudieron cargar las promociones.', 'error');
    } finally {
      setPromocionesLoading(false);
    }
  }, [showToast]);

  const cargarSalonResumen = useCallback(async () => {
    if (!salonMonthRange) return;
    setSalonLoading(true);
    try {
      const [pedidosRes, pagosRes, pagosHistorialRes] = await Promise.all([
        (supabase as any)
          .from('reventa_pedidos_salon')
          .select('id, salon_cliente_id, fecha, observaciones, items:reventa_pedido_salon_items(variedad, cantidad, unidad, precio)')
          .gte('fecha', salonMonthRange.start)
          .lte('fecha', salonMonthRange.end),
        (supabase as any)
          .from('reventa_pagos_salon')
          .select('salon_cliente_id, mes, monto_pagado')
          .eq('mes', salonMonthDate),
        (supabase as any)
          .from('reventa_pagos_salon_historial')
          .select('id, salon_cliente_id, mes, monto_pagado, created_at')
          .eq('mes', salonMonthDate)
          .order('created_at', { ascending: false }),
      ]);

      if (pedidosRes.error) throw pedidosRes.error;
      if (pagosRes.error) throw pagosRes.error;
      if (pagosHistorialRes.error) throw pagosHistorialRes.error;

      const pedidosMap: Record<string, SalonPedido> = {};
      const pedidosTotales: Record<string, number> = {};
      (pedidosRes.data ?? []).forEach((pedido: any) => {
        if (!pedido?.salon_cliente_id) return;
        const fecha = pedido.fecha ?? salonMonthDate;
        const key = `${pedido.salon_cliente_id}-${fecha}`;
        const items = (pedido.items ?? []).map((item: any) => ({
          variedad: item.variedad,
          cantidad: Number(item.cantidad ?? 0),
          unidad: (item.unidad ?? 'un') as SalonPedidoItem['unidad'],
          precio: Number(item.precio ?? 0),
        }));
        if (pedidosMap[key]) {
          pedidosMap[key].items.push(...items);
          if (pedido.observaciones) pedidosMap[key].observaciones = pedido.observaciones;
        } else {
          pedidosMap[key] = {
            id: pedido.id,
            salonClienteId: pedido.salon_cliente_id,
            fecha,
            items,
            observaciones: pedido.observaciones ?? null,
          };
        }
        const totalPedido = items.reduce(
          (acc: number, item: SalonPedidoItem) =>
            acc + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
          0
        );
        pedidosTotales[pedido.salon_cliente_id] =
          (pedidosTotales[pedido.salon_cliente_id] ?? 0) + totalPedido;
      });

      const pagosMap: Record<string, number> = {};
      (pagosRes.data ?? []).forEach((pago: any) => {
        if (!pago?.salon_cliente_id) return;
        pagosMap[pago.salon_cliente_id] = Number(pago.monto_pagado ?? 0);
      });

      const pagosHistorialMap: Record<string, SalonPagoHistorial[]> = {};
      (pagosHistorialRes.data ?? []).forEach((pago: any) => {
        if (!pago?.salon_cliente_id) return;
        const entry: SalonPagoHistorial = {
          id: pago.id,
          salonClienteId: pago.salon_cliente_id,
          mes: pago.mes,
          monto: Number(pago.monto_pagado ?? 0),
          createdAt: pago.created_at ?? '',
        };
        if (!pagosHistorialMap[entry.salonClienteId]) {
          pagosHistorialMap[entry.salonClienteId] = [];
        }
        pagosHistorialMap[entry.salonClienteId].push(entry);
      });

      setSalonPedidosMap(pedidosMap);
      setSalonPedidosTotales(pedidosTotales);
      setSalonPagosMap(pagosMap);
      setSalonPagosHistorialMap(pagosHistorialMap);
    } catch (err) {
      console.error('Error cargando resumen salon:', err);
      showToast('No se pudo cargar el resumen de salon.', 'error');
    } finally {
      setSalonLoading(false);
    }
  }, [salonMonthDate, salonMonthRange, showToast]);

  useEffect(() => {
    void cargarSalonProductos();
    void cargarSalonClientes();
    void cargarPromocionesReventa();
  }, [cargarSalonProductos, cargarSalonClientes, cargarPromocionesReventa]);

  useEffect(() => {
    void cargarSalonResumen();
  }, [cargarSalonResumen, salonMonth]);

  useEffect(() => {
    if (!salonMonthDate) return;
    if (!salonPedidoFecha.startsWith(salonMonth)) {
      setSalonPedidoFecha(salonMonthDate);
    }
  }, [salonMonthDate, salonMonth, salonPedidoFecha]);

  const historialPedidosFiltrados = useMemo(() => {
    const desde = isValidDateString(historialFechaDesdeFiltro) ? historialFechaDesdeFiltro : '';
    const hasta = isValidDateString(historialFechaHastaFiltro) ? historialFechaHastaFiltro : '';
    if (!desde && !hasta) return historialPedidos;
    return historialPedidos.filter((pedido) => {
      const fecha = pedido.fecha_entrega;
      return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
    });
  }, [historialFechaDesdeFiltro, historialFechaHastaFiltro, historialPedidos, isValidDateString]);
  const historialDevolucionesFiltradas = useMemo(() => {
    const desde = isValidDateString(historialFechaDesdeFiltro) ? historialFechaDesdeFiltro : '';
    const hasta = isValidDateString(historialFechaHastaFiltro) ? historialFechaHastaFiltro : '';
    if (!desde && !hasta) return historialDevoluciones;
    return historialDevoluciones.filter((devolucion) => {
      const fecha = devolucion.fecha_entrega;
      return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
    });
  }, [historialDevoluciones, historialFechaDesdeFiltro, historialFechaHastaFiltro, isValidDateString]);
  const historialTimeline = useMemo(() => {
    const pedidosTimeline = historialPedidosFiltrados.map((pedido) => {
      const timestamp = pedido.created_at
        ? new Date(pedido.created_at).getTime()
        : new Date(`${pedido.fecha_entrega}T00:00:00`).getTime();
      return {
        key: `pedido-${pedido.id}`,
        type: 'pedido' as const,
        timestamp,
        pedido,
      };
    });

    return pedidosTimeline.sort((a, b) => b.timestamp - a.timestamp);
  }, [historialPedidosFiltrados]);
  const getHistorialPedidoTotal = useCallback((pedido: any) => {
    const totalItems = (pedido.items ?? []).reduce(
      (itemAcc: number, item: any) => itemAcc + Number(item.cantidad ?? 0) * Number(item.reventa_productos?.precio ?? 0),
      0
    );
    const totalPromos = (pedido.promos ?? []).reduce((promoAcc: number, promo: any) => {
      const cantidad = Number(promo.cantidad ?? 0);
      const precioPromo = Number(promo.promocion?.precio ?? 0);
      return promoAcc + cantidad * precioPromo;
    }, 0);
    return totalItems + totalPromos;
  }, []);

  const historialTotalFiltrado = useMemo(
    () => historialPedidosFiltrados.reduce((acc: number, pedido: any) => acc + getHistorialPedidoTotal(pedido), 0),
    [getHistorialPedidoTotal, historialPedidosFiltrados]
  );
  const historialTotalEntregadoFiltrado = useMemo(
    () =>
      historialPedidosFiltrados.reduce(
        (acc: number, pedido: any) => acc + (pedido.entregado ? getHistorialPedidoTotal(pedido) : 0),
        0
      ),
    [getHistorialPedidoTotal, historialPedidosFiltrados]
  );
  const entregaTotalPromos = useMemo(
    () =>
      entregaPromos.reduce((acc, item) => {
        const promo = promocionesReventa.find((p) => p.id === item.promocion_id);
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + Number(promo?.precio ?? 0) * cantidad;
      }, 0),
    [entregaPromos, promocionesReventa]
  );

  const entregaTotalPedido = useMemo(
    () =>
      entregaItems.reduce((acc, item) => {
        const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
        return acc + Number(item.precio ?? 0) * cantidad;
      }, 0) + entregaTotalPromos,
    [entregaItems, entregaTotalPromos]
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
  const devolucionTieneItemsSeleccion = useMemo(
    () => devolucionSeleccionItems.some((item) => Number(item.cantidadDevolver || 0) > 0),
    [devolucionSeleccionItems]
  );


  const cargarPedidoEntrega = useCallback(
    async (
      clienteId: string,
      fecha: string,
      diaPlantilla: number,
      vista: 'pedido' | 'entrega',
      forzarNuevo: boolean
    ) => {
      if (!isValidDateString(fecha)) {
        setEntregaPedidoId(null);
        setEntregaPedidoEncontrado(false);
        setEntregaPedidoEntregado(false);
        setEntregaItems([]);
        setEntregaObservaciones('');
        setEntregaPromos([]);
        setEntregaLoadingPedido(false);
        return;
      }

      setEntregaLoadingPedido(true);
      if (forzarNuevo && vista === 'pedido') {
        setEntregaPedidoId(null);
        setEntregaPedidoEncontrado(true);
        setEntregaPedidoEntregado(false);
        setEntregaPedidoReventa(null);
        if (!entregaItemsDirtyRef.current) {
          setEntregaItems([]);
          setEntregaObservaciones('');
          setEntregaPromos([]);
        }
        setEntregaLoadingPedido(false);
        return;
      }
      const cargarItemsPlantilla = async () => {
        let plantillaData: any = null;
        let plantillaError: any = null;

        const plantillaResponse = await (supabase as any)
          .from('reventa_plantillas')
          .select('id, day_of_week, reventa_plantilla_items(producto_id, cantidad, observaciones, unidad), reventa_plantilla_promociones(promocion_id, cantidad)')
          .eq('cliente_id', clienteId)
          .eq('day_of_week', diaPlantilla)
          .maybeSingle();

        plantillaError = plantillaResponse.error;
        plantillaData = plantillaResponse.data;

        if (!plantillaError && !plantillaData) {
          const fallbackResponse = await (supabase as any)
            .from('reventa_plantillas')
            .select('id, day_of_week, reventa_plantilla_items(producto_id, cantidad, observaciones, unidad), reventa_plantilla_promociones(promocion_id, cantidad)')
            .eq('cliente_id', clienteId)
            .eq('day_of_week', 0)
            .maybeSingle();
          plantillaError = fallbackResponse.error;
          plantillaData = fallbackResponse.data;
        }

        if (plantillaError) throw plantillaError;

        const items = (plantillaData?.reventa_plantilla_items ?? [])
          .map((item: any) => ({
            producto_id: item.producto_id,
            cantidad: Number(item.cantidad ?? 0),
            observaciones: item.observaciones ?? '',
            unidad: item.unidad ?? 'un',
          }))
          .filter((item: any) => item.producto_id && item.cantidad > 0);
        const promos = (plantillaData?.reventa_plantilla_promociones ?? [])
          .map((promo: any) => ({
            promocion_id: promo.promocion_id,
            cantidad: Number(promo.cantidad ?? 0),
          }))
          .filter((promo: any) => promo.promocion_id && promo.cantidad > 0);
        return { items, promos };
      };

      try {
        let pedidoQuery = (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, entregado, pedido_reventa, items:reventa_pedido_items(producto_id, cantidad, reventa_productos(precio))')
          .eq('cliente_id', clienteId)
          .eq('fecha_entrega', fecha)
          .order('updated_at', { ascending: false })
          .limit(1);

        if (vista === 'entrega') {
          pedidoQuery = pedidoQuery.or('entregado.is.null,entregado.eq.false');
        }

        const { data, error } = await pedidoQuery.maybeSingle();

        if (error) throw error;

        const pedidoData = data?.id && data.entregado && vista === 'pedido' ? null : data;

        if (!pedidoData?.id && vista === 'entrega') {
          setEntregaPedidoId(null);
          setEntregaPedidoEncontrado(false);
          setEntregaPedidoEntregado(false);
          setEntregaPedidoReventa(null);
          setEntregaItems([]);
          return;
        }

        if (pedidoData?.id) {
          const { data: itemsData, error: itemsError } = await (supabase as any)
            .from('reventa_pedido_items')
            .select('producto_id, cantidad, observaciones, unidad, reventa_productos(precio)')
            .eq('pedido_id', pedidoData.id);

          if (itemsError) throw itemsError;

          const items = (itemsData ?? []).map((item: any) => ({
            producto_id: item.producto_id,
            cantidad: item.cantidad,
            observaciones: item.observaciones ?? '',
            unidad: item.unidad ?? 'un',
            precio: Number(item.reventa_productos?.precio ?? 0),
          }));

          const { data: promosData, error: promosError } = await (supabase as any)
            .from('reventa_pedido_promociones')
            .select('promocion_id, cantidad')
            .eq('pedido_id', pedidoData.id);

          if (promosError) throw promosError;

          setEntregaPedidoId(pedidoData.id);
          setEntregaPedidoEncontrado(true);
          setEntregaPedidoEntregado(Boolean(pedidoData.entregado));
          setEntregaPedidoReventa(pedidoData.pedido_reventa ?? null);
          if (!entregaItemsDirtyRef.current) {
            if (items.length === 0 && vista === 'pedido' && !pedidoData.entregado) {
              const plantillaData = await cargarItemsPlantilla();
              if (plantillaData.items.length) {
                const hydratedItems = plantillaData.items.map((item: any) => ({
                  producto_id: item.producto_id,
                  cantidad: item.cantidad,
                  observaciones: item.observaciones ?? '',
                  unidad: item.unidad ?? 'un',
                  precio: Number(productosActivos.find((p) => p.id === item.producto_id)?.precio ?? 0),
                }));
                setEntregaItems(hydratedItems);
              } else {
                setEntregaItems(items);
              }
              setEntregaPromos(
                plantillaData.promos.map((promo: any) => ({
                  promocion_id: promo.promocion_id ?? '',
                  cantidad: promo.cantidad ?? '',
                }))
              );
            } else {
              setEntregaItems(items);
              setEntregaPromos(
                (promosData ?? []).map((promo: any) => ({
                  promocion_id: promo.promocion_id ?? '',
                  cantidad: promo.cantidad ?? '',
                }))
              );
            }
          }
          if (!entregaObservacionesDirtyRef.current) {
            const obs =
              items.find((item: any) => item.observaciones && item.observaciones.trim())?.observaciones ??
              '';
            setEntregaObservaciones(obs);
          }
          if (fecha === pedidosDiaFecha) {
            setPedidosDiaMap((prev) => ({ ...prev, [clienteId]: true }));
          }
          return;
        }
        const plantillaData = await cargarItemsPlantilla();
        const hydratedItems = plantillaData.items.map((item: any) => ({
          producto_id: item.producto_id,
          cantidad: item.cantidad,
          observaciones: item.observaciones ?? '',
          unidad: item.unidad ?? 'un',
          precio: Number(productosActivos.find((p) => p.id === item.producto_id)?.precio ?? 0),
        }));
        setEntregaPedidoId(null);
        setEntregaPedidoEncontrado(true);
        setEntregaPedidoEntregado(false);
        setEntregaPedidoReventa(null);
        if (!entregaItemsDirtyRef.current) {
          setEntregaItems(hydratedItems);
          setEntregaPromos(
            plantillaData.promos.map((promo: any) => ({
              promocion_id: promo.promocion_id ?? '',
              cantidad: promo.cantidad ?? '',
            }))
          );
        }
        if (!entregaObservacionesDirtyRef.current) {
          const obs =
            plantillaData.items.find((item: any) => item.observaciones && item.observaciones.trim())
              ?.observaciones ?? '';
          setEntregaObservaciones(obs);
        }
      } catch (err) {
        console.error('Error cargando pedido para entrega:', err);
        showToast('No se pudo cargar el pedido.', 'error');
        setEntregaPedidoId(null);
        setEntregaPedidoEncontrado(false);
        setEntregaPedidoEntregado(false);
        setEntregaPedidoReventa(null);
        setEntregaItems([]);
        setEntregaObservaciones('');
        setEntregaPromos([]);
      } finally {
        setEntregaLoadingPedido(false);
      }
    },
    [isValidDateString, productosActivos, showToast]
  );

  useEffect(() => {
    if (!entregaModalOpen || !entregaSeleccionada) return;
    void cargarPedidoEntrega(
      entregaSeleccionada.clienteId,
      entregaFecha,
      entregaDiaPlantilla,
      entregaVista,
      entregaCrearNuevo
    );
  }, [
    entregaModalOpen,
    entregaSeleccionada,
    entregaFecha,
    entregaDiaPlantilla,
    entregaVista,
    entregaCrearNuevo,
    cargarPedidoEntrega,
  ]);

  useEffect(() => {
    if (!isValidDateString(entregaFecha)) return;
    setEntregaDiaPlantilla(getDayOfWeekFromDate(entregaFecha));
  }, [entregaFecha, isValidDateString]);

  const cargarPedidoDevolucion = useCallback(
    async (clienteId: string, fecha: string, usarProductosActivos: boolean) => {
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
        if (usarProductosActivos) {
          const items = (productosActivos ?? []).map((producto) => {
            const unidades = getUnidadesPermitidas(producto);
            const unidadBase = (unidades[0] ?? 'un') as 'un' | 'paq' | 'gr' | 'kg';
            return {
              itemId: `producto-${producto.id}-${unidadBase}`,
              pedidoId: '',
              productoId: producto.id,
              nombre: producto.nombre ?? 'Producto',
              precio: Number(producto.precio ?? 0),
              cantidadOriginal: 0,
              cantidadDevolver: '' as '',
              unidad: unidadBase,
            };
          });

          setDevolucionPedidoId(null);
          setDevolucionPedidoEncontrado(items.length > 0);
          setDevolucionPedidoEntregado(true);
          setDevolucionItems(items);
          return;
        }

        let query = (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, entregado, fecha_entrega, items:reventa_pedido_items(id, producto_id, cantidad, unidad, reventa_productos(nombre, precio))')
          .eq('cliente_id', clienteId)
          .eq('entregado', true);

        if (!usarProductosActivos) {
          query = query.eq('fecha_entrega', fecha);
        }

        const { data, error } = await query
          .order('fecha_entrega', { ascending: false })
          .order('created_at', { ascending: false });

        if (error) throw error;

        const pedidos = (data ?? []) as Array<{
          id: string;
          entregado?: boolean | null;
          fecha_entrega?: string | null;
          items?: any[];
        }>;

        const rawItems = pedidos.flatMap((pedido) =>
          (pedido.items ?? []).map((item: any) => ({
            itemId: item.id,
            pedidoId: pedido.id,
            productoId: item.producto_id,
            nombre: item.reventa_productos?.nombre ?? 'Producto',
            precio: Number(item.reventa_productos?.precio ?? 0),
            cantidadOriginal: Number(item.cantidad ?? 0),
            cantidadDevolver: '' as '',
            unidad: item.unidad ?? null,
          }))
        );

        const items = rawItems;

        if (!items.length) {
          setDevolucionPedidoId(null);
          setDevolucionPedidoEncontrado(false);
          setDevolucionPedidoEntregado(false);
          setDevolucionItems([]);
          return;
        }

        setDevolucionPedidoId(null);
        setDevolucionPedidoEncontrado(true);
        setDevolucionPedidoEntregado(true);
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
    [isValidDateString, productosActivos, showToast]
  );

  const openDevolucionModal = useCallback((cliente: ReventaCliente) => {
    setDevolucionCliente(cliente);
    setDevolucionFecha(formatDate(new Date()));
    setDevolucionPedidoId(null);
    setDevolucionPedidoEncontrado(false);
    setDevolucionPedidoEntregado(false);
    setDevolucionItems([]);
    setDevolucionSeleccionItems([]);
    setDevolucionObservaciones('');
    setDevolucionModalOpen(true);
  }, []);

  const closeDevolucionModal = useCallback(() => {
    setDevolucionModalOpen(false);
    setDevolucionCliente(null);
    setDevolucionPedidoId(null);
    setDevolucionPedidoEncontrado(false);
    setDevolucionPedidoEntregado(false);
    setDevolucionItems([]);
    setDevolucionSeleccionItems([]);
    setDevolucionObservaciones('');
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
        return { ...item, cantidadDevolver: String(clamped) };
      })
    );
  }, []);

  const addDevolucionSeleccionItem = useCallback(() => {
    setDevolucionSeleccionItems((prev) => [
      ...prev,
      {
        itemId: `manual-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        pedidoId: '',
        productoId: '',
        nombre: '',
        precio: 0,
        cantidadOriginal: 0,
        cantidadDevolver: '',
        unidad: 'un',
      },
    ]);
  }, []);

  const removeDevolucionSeleccionItem = useCallback((index: number) => {
    setDevolucionSeleccionItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateDevolucionSeleccionItem = useCallback(
    (index: number, field: 'productoId' | 'cantidad', value: string) => {
      setDevolucionSeleccionItems((prev) =>
        prev.map((item, i) => {
          if (i !== index) return item;
          if (field === 'productoId') {
            if (!value) {
              return {
                ...item,
                productoId: '',
                nombre: '',
                precio: 0,
                cantidadOriginal: 0,
                cantidadDevolver: '',
                unidad: 'un',
                fuentes: [],
              };
            }
            const [productoId, unidadKey] = value.split('::');
            const disponible = devolucionItems.find(
              (cand) => cand.productoId === productoId && (cand.unidad ?? '') === (unidadKey ?? '')
            );
            if (!disponible) return item;
            return {
              ...item,
              productoId: disponible.productoId,
              pedidoId: disponible.pedidoId,
              nombre: disponible.nombre,
              precio: disponible.precio,
              cantidadOriginal: disponible.cantidadOriginal,
              cantidadDevolver: '',
              unidad: disponible.unidad ?? 'un',
              fuentes: disponible.fuentes ?? [],
            };
          }

          if (value === '') return { ...item, cantidadDevolver: '' };
          return { ...item, cantidadDevolver: value };
        })
      );
    },
    [devolucionItems]
  );

  useEffect(() => {
    if (!devolucionModalOpen || !devolucionCliente) return;
    const esFanzolatoCliente = isFanzolato(devolucionCliente.nombre);
    void cargarPedidoDevolucion(
      devolucionCliente.id,
      devolucionFecha,
      esFanzolatoCliente
    );
    if (esFanzolatoCliente && devolucionSeleccionItems.length === 0) {
      addDevolucionSeleccionItem();
    }
  }, [
    devolucionModalOpen,
    devolucionCliente,
    devolucionFecha,
    cargarPedidoDevolucion,
    addDevolucionSeleccionItem,
    devolucionSeleccionItems.length,
  ]);

  const handleConfirmarDevolucion = useCallback(async () => {
    if (!devolucionCliente) return;
    const usarSeleccionFanzolato = isFanzolato(devolucionCliente.nombre);
    if (!usarSeleccionFanzolato && !devolucionPedidoEncontrado) return;
    if (!usarSeleccionFanzolato && !devolucionPedidoEntregado) {
      showToast('El pedido no esta entregado.', 'info');
      return;
    }
    const observacionesTexto = devolucionObservaciones.trim();
    const baseItems = usarSeleccionFanzolato ? devolucionSeleccionItems : devolucionItems;
    const itemsADevolver = baseItems
      .map((item) => {
        const raw = item.cantidadDevolver === '' ? 0 : Number(item.cantidadDevolver);
        const parsed = Number.isFinite(raw) ? raw : 0;
        const limite = usarSeleccionFanzolato ? Number.POSITIVE_INFINITY : item.cantidadOriginal || 0;
        const clamped = Math.max(0, Math.min(parsed, limite));
        return {
          ...item,
          cantidadDevolver: clamped,
        };
      })
      .filter((item) => Number(item.cantidadDevolver) > 0);

    if (!itemsADevolver.length) {
      showToast('Selecciona productos para devolver.', 'info');
      return;
    }

    if (usarSeleccionFanzolato) {
      const invalido = itemsADevolver.some((item) => !item.productoId);
      if (invalido) {
        showToast('Selecciona productos válidos para devolver.', 'info');
        return;
      }
    }

    const itemsExpandidos = usarSeleccionFanzolato
      ? itemsADevolver
      : itemsADevolver.flatMap((item) => {
        if (!item.fuentes?.length) return [item];
        let restante = Number(item.cantidadDevolver ?? 0);
        const expandidos: DevolucionItem[] = [];
        for (const fuente of item.fuentes) {
          if (restante <= 0) break;
          const maxDisponible = Number(fuente.cantidadOriginal ?? 0);
          if (maxDisponible <= 0) continue;
          const cantidadAsignada = Math.min(restante, maxDisponible);
          if (cantidadAsignada <= 0) continue;
          expandidos.push({
            ...item,
            itemId: fuente.itemId,
            pedidoId: fuente.pedidoId,
            cantidadOriginal: maxDisponible,
            cantidadDevolver: cantidadAsignada,
            precio: fuente.precio,
            fuentes: undefined,
          });
          restante -= cantidadAsignada;
        }
        return expandidos;
      });

    const totalDevolucion = itemsExpandidos.reduce(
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
      if (!isFanzolato(devolucionCliente.nombre)) {
        const updates = itemsExpandidos.map((item) => ({
          itemId: item.itemId,
          nuevaCantidad: item.cantidadOriginal - Number(item.cantidadDevolver),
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
      }

      if (totalDevolucion > 0.01) {
        if (!isSpecialCliente(devolucionCliente.nombre)) {
          const notaBase = `Devolución de productos (${devolucionFecha})`;
          const nota = observacionesTexto ? `${notaBase} - ${observacionesTexto}` : notaBase;
          const { error: ajusteError } = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .insert({
              cliente_id: devolucionCliente.id,
              monto: totalDevolucion,
              nota,
              alertar_en_fecha: fechaAlerta,
              pedido_fecha: devolucionFecha,
            });

          if (ajusteError) throw ajusteError;
        } else {
          const movimientosPayload = itemsExpandidos.map((item) => ({
            pedido_id: item.pedidoId || null,
            cliente_id: devolucionCliente.id,
            fecha_entrega: devolucionFecha,
            tipo: 'devolucion',
            producto_id: item.productoId,
            cantidad: Number(item.cantidadDevolver ?? 0),
            precio_unitario: item.precio,
            subtotal: Number(item.precio ?? 0) * Number(item.cantidadDevolver ?? 0),
            observaciones: observacionesTexto || null,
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
      showToast('Devolución registrada.', 'success');
      closeDevolucionModal();
    } catch (err) {
      console.error('Error registrando devolucion:', err);
      showToast('No se pudo registrar la devolución.', 'error');
    } finally {
      setDevolucionSaving(false);
    }
  }, [
    closeDevolucionModal,
    devolucionCliente,
    devolucionFecha,
    devolucionItems,
    devolucionSeleccionItems,
    devolucionPedidoEntregado,
    devolucionPedidoEncontrado,
    refetchSaldos,
    showToast,
  ]);

  const addEntregaItem = useCallback(() => {
    entregaItemsDirtyRef.current = true;
    setEntregaItems((prev) => [...prev, { producto_id: '', cantidad: '', observaciones: '', unidad: 'un', precio: 0 }]);
  }, []);

  const removeEntregaItem = useCallback((index: number) => {
    entregaItemsDirtyRef.current = true;
    setEntregaItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateEntregaItem = useCallback(
    (index: number, field: 'producto_id' | 'cantidad' | 'observaciones' | 'unidad', value: string) => {
      entregaItemsDirtyRef.current = true;
      setEntregaItems((prev) =>
        prev.map((item, i) => {
          if (i !== index) return item;
          if (field === 'producto_id') {
            const producto = productosActivos.find((p) => p.id === value);
            const unidades = getUnidadesPermitidas(producto);
            const unidadValida = unidades.includes(item.unidad);
            return {
              ...item,
              producto_id: value,
              precio: Number(producto?.precio ?? 0),
              unidad: (unidadValida ? item.unidad : unidades[0]) as 'un' | 'paq' | 'gr' | 'kg',
            };
          }
          if (field === 'unidad') {
            return { ...item, unidad: value as 'un' | 'paq' | 'gr' | 'kg' };
          }
          if (field === 'observaciones') {
            return { ...item, observaciones: value };
          }
          return {
            ...item,
            cantidad: value === '' ? '' : value,
          };
        })
      );
    },
    [productosActivos]
  );

  const addEntregaPromo = useCallback(() => {
    entregaItemsDirtyRef.current = true;
    setEntregaPromos((prev) => [...prev, { promocion_id: '', cantidad: '' }]);
  }, []);

  const removeEntregaPromo = useCallback((index: number) => {
    entregaItemsDirtyRef.current = true;
    setEntregaPromos((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateEntregaPromo = useCallback(
    (index: number, field: 'promocion_id' | 'cantidad', value: string) => {
      entregaItemsDirtyRef.current = true;
      setEntregaPromos((prev) =>
        prev.map((item, i) => {
          if (i !== index) return item;
          if (field === 'promocion_id') {
            return { ...item, promocion_id: value };
          }
          return { ...item, cantidad: value === '' ? '' : Number(value) };
        })
      );
    },
    []
  );

  const handleEntregaObservacionesChange = useCallback((value: string) => {
    entregaObservacionesDirtyRef.current = true;
    setEntregaObservaciones(value);
  }, []);

  const cargarPrearmadoCliente = useCallback(
    async (cliente: ReventaCliente) => {
      const todayDay = getDayOfWeekFromDate(formatDate(new Date()));
      setPrearmCliente(cliente);
      setPrearmItems([]);
      setPrearmPlantillasMap({});
      setPrearmDiasSeleccionados([todayDay]);
      setPrearmDiaActivo(todayDay);
      setPrearmLoading(true);

      try {
        const { data, error } = await (supabase as any)
          .from('reventa_plantillas')
          .select(
            'id, day_of_week, reventa_plantilla_items (producto_id, cantidad, observaciones, unidad), reventa_plantilla_promociones (promocion_id, cantidad)'
          )
          .eq('cliente_id', cliente.id);

        if (error) throw error;

        const nextMap: Record<
          number,
          {
            id: string;
            items: Array<{ producto_id: string; cantidad: number; observaciones: string; unidad: 'gr' | 'kg' | 'un' | 'paq' }>;
            promos: Array<{ promocion_id: string; cantidad: number }>;
          }
        > = {};
        (data ?? []).forEach((row: any) => {
          if (!row?.id) return;
          const day = Number(row.day_of_week ?? 0);
          nextMap[day] = {
            id: row.id,
            items: (row.reventa_plantilla_items ?? []).map((item: any) => ({
              producto_id: item.producto_id,
              cantidad: Number(item.cantidad ?? 0),
              observaciones: item.observaciones ?? '',
              unidad: item.unidad ?? 'un',
            })),
            promos: (row.reventa_plantilla_promociones ?? []).map((promo: any) => ({
              promocion_id: promo.promocion_id,
              cantidad: Number(promo.cantidad ?? 0),
            })),
          };
        });
        setPrearmPlantillasMap(nextMap);
        const diasDisponibles = Object.keys(nextMap)
          .map((value) => Number(value))
          .filter((day) => day > 0);
        if (diasDisponibles.length > 0) {
          setPrearmDiasSeleccionados(diasDisponibles);
          setPrearmDiaActivo(diasDisponibles[0]);
          setPrearmItems(nextMap[diasDisponibles[0]]?.items ?? []);
        } else {
          const plantilla = nextMap[todayDay] ?? nextMap[0];
          setPrearmItems(plantilla?.items ?? []);
        }
      } catch (err) {
        console.error('Error cargando prearmado:', err);
        showToast('No se pudo cargar el pedido.', 'error');
      } finally {
        setPrearmLoading(false);
      }
    },
    [showToast]
  );

  const openPrearmDiasModal = useCallback(
    async (cliente: ReventaCliente) => {
      if (!productosOrdenados.length) {
        showToast('No hay productos activos para prearmar.', 'info');
        return;
      }
      setPrearmDiasModalOpen(true);
      await cargarPrearmadoCliente(cliente);
    },
    [cargarPrearmadoCliente, productosOrdenados, showToast]
  );

  const closePrearmModal = useCallback(() => {
    setPrearmModalOpen(false);
    setPrearmCliente(null);
    setPrearmItems([]);
    setPrearmPromos([]);
    setPrearmObservaciones('');
    setPrearmDiasSeleccionados([]);
    setPrearmDiaActivo(getDayOfWeekFromDate(formatDate(new Date())));
    setPrearmPlantillasMap({});
  }, []);

  const closePrearmDiasModal = useCallback(() => {
    setPrearmDiasModalOpen(false);
  }, []);

  const addPrearmItem = useCallback(() => {
    setPrearmItems((prev) => [...prev, { producto_id: '', cantidad: '', observaciones: '', unidad: 'un' }]);
  }, []);

  const removePrearmItem = useCallback((index: number) => {
    setPrearmItems((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const addPrearmPromo = useCallback(() => {
    setPrearmPromos((prev) => [...prev, { promocion_id: '', cantidad: '' }]);
  }, []);

  const removePrearmPromo = useCallback((index: number) => {
    setPrearmPromos((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updatePrearmPromo = useCallback((index: number, field: 'promocion_id' | 'cantidad', value: string) => {
    setPrearmPromos((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        if (field === 'promocion_id') {
          return { ...item, promocion_id: value };
        }
        return { ...item, cantidad: value === '' ? '' : Number(value) };
      })
    );
  }, []);

  const focusPrearmField = useCallback((rowIndex: number, field: 'producto' | 'cantidad' | 'unidad') => {
    const selector = `[data-prearm-row="${rowIndex}"][data-prearm-field="${field}"]`;
    const element = prearmModalRef.current?.querySelector<HTMLElement>(selector);
    if (element) {
      element.focus();
    }
  }, []);

  const scheduleFocusPrearmField = useCallback(
    (rowIndex: number, field: 'producto' | 'cantidad' | 'unidad') => {
      window.requestAnimationFrame(() => focusPrearmField(rowIndex, field));
    },
    [focusPrearmField]
  );

  const handlePrearmItemKeyDown = useCallback(
    (
      event: ReactKeyboardEvent<HTMLElement>,
      index: number,
      field: 'producto' | 'cantidad' | 'unidad'
    ) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey) {
          addPrearmItem();
          scheduleFocusPrearmField(index + 1, 'producto');
          return;
        }
        if (field === 'producto') {
          scheduleFocusPrearmField(index, 'cantidad');
          return;
        }
        if (field === 'cantidad') {
          scheduleFocusPrearmField(index, 'unidad');
          return;
        }
        if (field === 'unidad') {
          const isLastRow = index === prearmItems.length - 1;
          if (isLastRow) {
            addPrearmItem();
            scheduleFocusPrearmField(index + 1, 'producto');
          } else {
            scheduleFocusPrearmField(index + 1, 'producto');
          }
        }
        return;
      }

      if (field === 'cantidad' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const nextIndex = event.key === 'ArrowDown' ? index + 1 : index - 1;
        if (nextIndex >= 0 && nextIndex < prearmItems.length) {
          scheduleFocusPrearmField(nextIndex, 'cantidad');
        }
      }
    },
    [addPrearmItem, prearmItems.length, scheduleFocusPrearmField]
  );

  const togglePrearmDia = useCallback((dia: number) => {
    setPrearmDiasSeleccionados((prev) =>
      prev.includes(dia) ? prev.filter((item) => item !== dia) : [...prev, dia]
    );
  }, []);

  const updatePrearmItem = useCallback(
    (index: number, field: 'producto_id' | 'cantidad' | 'observaciones' | 'unidad', value: string) => {
      setPrearmItems((prev) =>
        prev.map((item, i) => {
          if (i !== index) return item;
          const nextItem = {
            ...item,
            [field]: field === 'cantidad' ? (value === '' ? '' : value) : value,
          };
          if (field === 'producto_id') {
            const producto = productosOrdenados.find((prod) => prod.id === value);
            const unidades = getUnidadesPermitidas(producto);
            const unidadValida = unidades.includes(nextItem.unidad);
            return {
              ...nextItem,
              unidad: (unidadValida ? nextItem.unidad : unidades[0]) as 'un' | 'paq' | 'gr' | 'kg',
            };
          }
          return nextItem;
        })
      );
    },
    [productosOrdenados]
  );

  const handleImprimirPrearmado = useCallback(() => {
    if (!prearmCliente) return;
    const detalleItems = prearmItems
      .filter((item) => item.producto_id && Number(item.cantidad) > 0)
      .map((item) => {
        const producto = productosOrdenados.find((prod) => prod.id === item.producto_id);
        return {
          nombre: producto?.nombre ?? 'Producto',
          cantidad: Number(item.cantidad ?? 0),
          precioUnitario: Number(producto?.precio ?? 0),
          unidad: item.unidad,
          observaciones: item.observaciones,
        };
      });
    const detallePromos = prearmPromos
      .filter((promo) => promo.promocion_id && Number(promo.cantidad) > 0)
      .map((promo) => {
        const promoData = promocionesReventa.find((p) => p.id === promo.promocion_id);
        const totalPromo = Number(promo.cantidad ?? 0) * Number(promoData?.cantidad ?? 0);
        const unidadPromo = promoData?.unidad ?? 'un';
        const totalLabel = formatPromoTotalLabel(totalPromo, unidadPromo);
        const unidadLabel = unidadPromo === 'paq' ? 'paquetes' : unidadPromo;
        return {
          nombre: promoData
            ? `Promo: ${promoData.producto} (${totalLabel} ${unidadLabel})`
            : 'Promo',
          cantidad: Number(promo.cantidad ?? 0),
          precioUnitario: Number(promoData?.precio ?? 0),
          unidad: 'pr' as const,
        };
      });
    if (!detalleItems.length && !detallePromos.length) return;

    const html = buildReventaEntregaPdfHtml({
      pedidoId: null,
      pedidoReventa: null,
      fecha: formatDate(new Date()),
      clienteNombre: prearmCliente.nombre,
      includeSaldo: false,
      showPrices: false,
      showTotal: false,
      observaciones: prearmObservaciones.trim() || undefined,
      items: [...detalleItems, ...detallePromos],
    });
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const iframeWindow = iframe.contentWindow;
    if (!iframeWindow) {
      document.body.removeChild(iframe);
      return;
    }
    const iframeDoc = iframeWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    let printed = false;
    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };
    const doPrint = () => {
      if (printed) return;
      printed = true;
      iframeWindow.focus();
      iframeWindow.print();
      window.setTimeout(cleanup, 1000);
    };
    iframe.addEventListener('load', doPrint);
    window.setTimeout(doPrint, 0);
  }, [prearmCliente, prearmItems, prearmPromos, prearmObservaciones, productosOrdenados, promocionesReventa]);

  useEffect(() => {
    if (!prearmDiasSeleccionados.length) return;
    if (!prearmDiasSeleccionados.includes(prearmDiaActivo)) {
      setPrearmDiaActivo(prearmDiasSeleccionados[0]);
    }
  }, [prearmDiasSeleccionados, prearmDiaActivo]);

  useEffect(() => {
    if (!prearmModalOpen) return;
    const plantilla = prearmPlantillasMap[prearmDiaActivo] ?? prearmPlantillasMap[0];
    const nextItems =
      plantilla?.items?.map((item) => {
        const producto = productosOrdenados.find((prod) => prod.id === item.producto_id);
        const unidades = getUnidadesPermitidas(producto);
        return unidades.includes(item.unidad)
          ? item
          : { ...item, unidad: unidades[0] as 'un' | 'paq' | 'gr' | 'kg' };
      }) ?? [];
    setPrearmItems(nextItems);
    const nextPromos =
      plantilla?.promos?.map((promo) => ({
        promocion_id: promo.promocion_id,
        cantidad: promo.cantidad ?? 0,
      })) ?? [];
    setPrearmPromos(nextPromos);
    const observacionGlobal =
      plantilla?.items?.find((item) => item.observaciones && item.observaciones.trim())?.observaciones ?? '';
    setPrearmObservaciones(observacionGlobal);
  }, [prearmDiaActivo, prearmModalOpen, prearmPlantillasMap, productosOrdenados]);

  const handleGuardarPrearmado = useCallback(async () => {
    if (!prearmCliente) return;
    if (!prearmDiasSeleccionados.length) {
      showToast('Selecciona al menos un dia.', 'info');
      return;
    }

    const observacionesGlobal = prearmObservaciones.trim() || null;
    const cleanItems = prearmItems
      .filter((item) => item.producto_id && Number(item.cantidad) > 0)
      .map((item) => ({
        producto_id: item.producto_id,
        cantidad: Number(item.cantidad),
        observaciones: observacionesGlobal,
        unidad: item.unidad,
      }));
    const cleanPromos = prearmPromos
      .filter((promo) => promo.promocion_id && Number(promo.cantidad) > 0)
      .map((promo) => ({
        promocion_id: promo.promocion_id,
        cantidad: Number(promo.cantidad),
      }));

    if (!cleanItems.length && !cleanPromos.length) {
      showToast('Agrega al menos un producto.', 'info');
      return;
    }


    setPrearmSaving(true);
    try {
      const { data: plantillasRows, error: plantillasError } = await (supabase as any)
        .from('reventa_plantillas')
        .upsert(
          prearmDiasSeleccionados.map((dia) => ({
            cliente_id: prearmCliente.id,
            day_of_week: dia,
          })),
          { onConflict: 'cliente_id,day_of_week' }
        )
        .select('id, day_of_week');

      if (plantillasError) throw plantillasError;

      const plantillaIds = new Map<number, string>();
      (plantillasRows ?? []).forEach((row: any) => {
        if (row?.day_of_week && row?.id) {
          plantillaIds.set(row.day_of_week, row.id);
        }
      });

      await Promise.all(
        prearmDiasSeleccionados.map(async (dia) => {
          const plantillaId = plantillaIds.get(dia);
          if (!plantillaId) throw new Error('No se pudo guardar la plantilla');

          const deleteItems = (supabase as any)
            .from('reventa_plantilla_items')
            .delete()
            .eq('plantilla_id', plantillaId);
          const deletePromos = (supabase as any)
            .from('reventa_plantilla_promociones')
            .delete()
            .eq('plantilla_id', plantillaId);

          const [{ error: deleteItemsError }, { error: deletePromosError }] = await Promise.all([
            deleteItems,
            deletePromos,
          ]);

          if (deleteItemsError) throw deleteItemsError;
          if (deletePromosError) throw deletePromosError;

          const insertOps: Array<Promise<any>> = [];
          if (cleanItems.length) {
            insertOps.push(
              (supabase as any)
                .from('reventa_plantilla_items')
                .insert(cleanItems.map((item) => ({ ...item, plantilla_id: plantillaId })))
            );
          }
          if (cleanPromos.length) {
            insertOps.push(
              (supabase as any)
                .from('reventa_plantilla_promociones')
                .insert(cleanPromos.map((promo) => ({ ...promo, plantilla_id: plantillaId })))
            );
          }

          if (insertOps.length) {
            const results = await Promise.all(insertOps);
            const insertError = results.find((res) => res?.error)?.error;
            if (insertError) throw insertError;
          }
        })
      );

      const today = formatDate(new Date());
      const todayDay = getDayOfWeekFromDate(today);
      if (prearmDiasSeleccionados.includes(todayDay)) {
        try {
          const { data: pendingPedido, error: pendingError } = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select('id')
            .eq('cliente_id', prearmCliente.id)
            .eq('fecha_entrega', today)
            .eq('entregado', false)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (pendingError) throw pendingError;

          if (pendingPedido?.id) {
            const deleteItems = (supabase as any)
              .from('reventa_pedido_items')
              .delete()
              .eq('pedido_id', pendingPedido.id);
            const deletePromos = (supabase as any)
              .from('reventa_pedido_promociones')
              .delete()
              .eq('pedido_id', pendingPedido.id);

            const [{ error: deleteItemsError }, { error: deletePromosError }] = await Promise.all([
              deleteItems,
              deletePromos,
            ]);

            if (deleteItemsError) throw deleteItemsError;
            if (deletePromosError) throw deletePromosError;

            const insertOps: Array<Promise<any>> = [];
            if (cleanItems.length) {
              insertOps.push(
                (supabase as any)
                  .from('reventa_pedido_items')
                  .insert(cleanItems.map((item) => ({ ...item, pedido_id: pendingPedido.id })))
              );
            }
            if (cleanPromos.length) {
              insertOps.push(
                (supabase as any)
                  .from('reventa_pedido_promociones')
                  .insert(cleanPromos.map((promo) => ({ ...promo, pedido_id: pendingPedido.id })))
              );
            }

            if (insertOps.length) {
              const results = await Promise.all(insertOps);
              const insertError = results.find((res) => res?.error)?.error;
              if (insertError) throw insertError;
            }
          }
        } catch (err) {
          console.error('Error sincronizando pedido pendiente:', err);
        }
      }

      showToast('Pedido guardado.', 'success');
      setPrearmadoMap((prev) => ({ ...prev, [prearmCliente.id]: true }));
      await cargarPrearmados();
      triggerResumenRefresh();
      closePrearmModal();
    } catch (err) {
      console.error('Error guardando prearmado:', err);
      showToast('No se pudo guardar el pedido.', 'error');
    } finally {
      setPrearmSaving(false);
    }
  }, [
    prearmCliente,
    prearmDiasSeleccionados,
    prearmItems,
    prearmPromos,
    prearmObservaciones,
    showToast,
    closePrearmModal,
    cargarPrearmados,
    triggerResumenRefresh,
  ]);

  const handleEliminarPrearmado = useCallback(() => {
    if (!prearmCliente) return;
    if (!prearmadoMap[prearmCliente.id]) return;
    if (!prearmDiasSeleccionados.length) {
      showToast('Selecciona al menos un dia.', 'info');
      return;
    }
    setConfirmEliminarPrearmadoOpen(true);
  }, [prearmCliente, prearmadoMap, prearmDiasSeleccionados, showToast]);

  const confirmEliminarPrearmado = useCallback(async () => {
    if (!prearmCliente) return;
    if (!prearmadoMap[prearmCliente.id]) return;
    if (!prearmDiasSeleccionados.length) {
      showToast('Selecciona al menos un dia.', 'info');
      return;
    }

    setPrearmSaving(true);
    try {
      const { data: plantillasRows, error: plantillaError } = await (supabase as any)
        .from('reventa_plantillas')
        .select('id, day_of_week')
        .eq('cliente_id', prearmCliente.id)
        .in('day_of_week', prearmDiasSeleccionados);

      if (plantillaError) throw plantillaError;

      for (const plantilla of plantillasRows ?? []) {
        if (!plantilla?.id) continue;
        const { error: deletePlantillaItemsError } = await (supabase as any)
          .from('reventa_plantilla_items')
          .delete()
          .eq('plantilla_id', plantilla.id);

        if (deletePlantillaItemsError) throw deletePlantillaItemsError;

        const { error: deletePlantillaError } = await (supabase as any)
          .from('reventa_plantillas')
          .delete()
          .eq('id', plantilla.id);

        if (deletePlantillaError) throw deletePlantillaError;
      }

      showToast('Pedido eliminado.', 'success');
      await cargarPrearmados();
      triggerResumenRefresh();
      closePrearmModal();
    } catch (err) {
      console.error('Error eliminando prearmado:', err);
      showToast('No se pudo eliminar el pedido.', 'error');
    } finally {
      setPrearmSaving(false);
    }
  }, [
    prearmCliente,
    prearmadoMap,
    prearmDiasSeleccionados,
    showToast,
    closePrearmModal,
    cargarPrearmados,
    triggerResumenRefresh,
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
      triggerResumenRefresh();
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
      setHistorialFechaDesdeFiltro('');
      setHistorialFechaHastaFiltro('');
      setHistorialAjustesManuales([]);
      try {
        const pedidosPromise = (supabase as any)
          .from('reventa_pedidos_dia')
          .select(
            'id, pedido_reventa, fecha_entrega, created_at, cadete_id, monto_pagado, saldo_previo, entregado, items:reventa_pedido_items(cantidad, unidad, reventa_productos(nombre, precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(producto, precio, unidad, cantidad, detalle))'
          )
          .eq('cliente_id', cliente.id)
          .order('fecha_entrega', { ascending: false })
          .order('created_at', { ascending: false })
          .order('pedido_reventa', { ascending: false });
        const devolucionesPromise = isFanzolato(cliente.nombre)
          ? (supabase as any)
            .from('reventa_pedido_movimientos')
            .select('id, fecha_entrega, cantidad, precio_unitario, subtotal, producto:reventa_productos(nombre)')
            .eq('cliente_id', cliente.id)
            .eq('tipo', 'devolucion')
            .order('fecha_entrega', { ascending: false })
          : Promise.resolve({ data: [], error: null });
        const ajustesPromise = (async () => {
          const queryWithAuthor = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .select('id, pedido_id, pedido_fecha, monto, nota, created_at, created_by_username, created_by_nombre')
            .eq('cliente_id', cliente.id)
            .order('pedido_fecha', { ascending: false })
            .order('created_at', { ascending: false });
          if (queryWithAuthor.error && isMissingAjusteAuthorColumnError(queryWithAuthor.error)) {
            const queryLegacy = await (supabase as any)
              .from('reventa_pagos_ajustes')
              .select('id, pedido_id, pedido_fecha, monto, nota, created_at')
              .eq('cliente_id', cliente.id)
              .order('pedido_fecha', { ascending: false })
              .order('created_at', { ascending: false });
            if (queryLegacy.error) throw queryLegacy.error;
            return queryLegacy;
          }
          return queryWithAuthor;
        })();

        const [pedidosRes, devolucionesRes, ajustesRes] = await Promise.all([
          pedidosPromise,
          devolucionesPromise,
          ajustesPromise,
        ]);

        if (pedidosRes.error) throw pedidosRes.error;
        if (devolucionesRes.error) throw devolucionesRes.error;
        if (ajustesRes.error) throw ajustesRes.error;

        const pedidosData = pedidosRes.data ?? [];
        setHistorialPedidos(pedidosData);
        setHistorialDevoluciones((devolucionesRes.data ?? []) as HistorialDevolucion[]);
        const ajustesCliente = (ajustesRes.data ?? []) as HistorialAjusteManual[];
        setHistorialAjustesSaldoObjetivoMap(computeManualSaldoObjetivoMap(ajustesCliente));
        setHistorialAjustesManuales(ajustesCliente.filter((ajuste) => isSaldoEditFromButton(ajuste)));
      } catch (err) {
        console.error('Error cargando historial de pedidos:', err);
        showToast('No se pudo cargar el historial.', 'error');
        setHistorialPedidos([]);
        setHistorialDevoluciones([]);
        setHistorialAjustesManuales([]);
        setHistorialAjustesSaldoObjetivoMap({});
      } finally {
        setHistorialLoading(false);
      }
    },
    [showToast]
  );

  const handleEliminarHistorialPedido = useCallback(async () => {
    if (!historialDeleteTarget) return;
    setHistorialDeleting(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .delete()
        .eq('id', historialDeleteTarget.id);

      if (error) throw error;

      setHistorialPedidos((prev) => {
        const next = prev.filter((pedido) => pedido.id !== historialDeleteTarget.id);
        if (historialCliente && historialDeleteTarget.fecha_entrega === pedidosDiaFecha) {
          const remainingToday = next.filter((pedido) => pedido.fecha_entrega === pedidosDiaFecha);
          setPedidosDiaMap((mapPrev) => {
            const updated = { ...mapPrev };
            if (remainingToday.length === 0) {
              delete updated[historialCliente.id];
            } else {
              updated[historialCliente.id] = true;
            }
            return updated;
          });
          setPedidosDiaEntregadoMap((mapPrev) => {
            const updated = { ...mapPrev };
            if (remainingToday.length === 0) {
              delete updated[historialCliente.id];
            } else {
              updated[historialCliente.id] = remainingToday.some((pedido) => Boolean(pedido.entregado));
            }
            return updated;
          });
        }
        return next;
      });
      await cargarSaldoBadges();
      showToast('Pedido eliminado.', 'success');
      setHistorialDeleteTarget(null);
      triggerResumenRefresh();
    } catch (err) {
      console.error('Error eliminando pedido del historial:', err);
      showToast('No se pudo eliminar el pedido.', 'error');
    } finally {
      setHistorialDeleting(false);
    }
  }, [cargarSaldoBadges, historialDeleteTarget, historialCliente, pedidosDiaFecha, showToast, triggerResumenRefresh]);

  const handleEliminarHistorialDevolucion = useCallback(async () => {
    if (!historialDevolucionDeleteTarget) return;
    setHistorialDevolucionDeleting(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_pedido_movimientos')
        .delete()
        .eq('id', historialDevolucionDeleteTarget.id);

      if (error) throw error;

      setHistorialDevoluciones((prev) =>
        prev.filter((mov) => mov.id !== historialDevolucionDeleteTarget.id)
      );
      showToast('Devolución eliminada.', 'success');
      setHistorialDevolucionDeleteTarget(null);
    } catch (err) {
      console.error('Error eliminando devolucion del historial:', err);
      showToast('No se pudo eliminar la devolución.', 'error');
    } finally {
      setHistorialDevolucionDeleting(false);
    }
  }, [historialDevolucionDeleteTarget, showToast]);

  const openEditarSaldo = useCallback(
    (cliente: ReventaCliente) => {
      const saldoActual = saldosMap[cliente.id] ?? 0;
      setSaldoEditTarget(cliente);
      setSaldoEditValue(saldoActual ? String(Math.round(saldoActual)) : '');
    },
    [saldosMap]
  );

  const handleGuardarSaldo = useCallback(async () => {
    if (!isDeveloper) {
      showToast('Solo un desarrollador puede editar saldo.', 'error');
      setSaldoEditTarget(null);
      setSaldoEditValue('');
      return;
    }
    if (!saldoEditTarget) return;
    const saldoActual = saldosMap[saldoEditTarget.id] ?? 0;
    const nuevoSaldo = parseSignedNumberInput(saldoEditValue);
    const diferencia = nuevoSaldo - saldoActual;
    if (Math.abs(diferencia) < 0.01) {
      showToast('Sin cambios de saldo.', 'info');
      setSaldoEditTarget(null);
      setSaldoEditValue('');
      return;
    }

    const fechaPedido = formatDate(new Date());
    const fechaAlerta = (() => {
      const date = new Date(`${fechaPedido}T00:00:00`);
      date.setDate(date.getDate() + 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    })();

    setSaldoEditSaving(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pagos_ajustes')
        .insert({
          cliente_id: saldoEditTarget.id,
          monto: diferencia,
          nota: 'Ajuste manual de saldo',
          alertar_en_fecha: fechaAlerta,
          pedido_fecha: fechaPedido,
          created_by_username: username ?? null,
          created_by_nombre: userName ?? null,
        })
        .select('id, pedido_id, pedido_fecha, monto, nota, created_at, created_by_username, created_by_nombre')
        .single();

      if (error) throw error;
      if (historialCliente?.id === saldoEditTarget.id && data) {
        const nuevoAjuste = data as HistorialAjusteManual;
        setHistorialAjustesManuales((prev) => [nuevoAjuste, ...prev]);
        setHistorialAjustesSaldoObjetivoMap((prev) => ({
          ...prev,
          [nuevoAjuste.id]: nuevoSaldo,
        }));
      }

      await refetchSaldos();
      showToast('Saldo actualizado.', 'success');
      setSaldoEditTarget(null);
      setSaldoEditValue('');
    } catch (err) {
      console.error('Error actualizando saldo:', err);
      showToast('No se pudo actualizar el saldo.', 'error');
    } finally {
      setSaldoEditSaving(false);
    }
  }, [historialCliente, isDeveloper, refetchSaldos, saldoEditTarget, saldoEditValue, saldosMap, showToast, username, userName]);

  const openCobroSinMercaderia = useCallback((cliente: ReventaCliente) => {
    setCobroSinMercaderiaTarget(cliente);
    setCobroSinMercaderiaMonto('');
    setCobroSinMercaderiaNota('');
  }, []);

  const closeCobroSinMercaderia = useCallback(() => {
    setCobroSinMercaderiaTarget(null);
    setCobroSinMercaderiaMonto('');
    setCobroSinMercaderiaNota('');
  }, []);

  const handleConfirmarCobroSinMercaderia = useCallback(async () => {
    if (!cobroSinMercaderiaTarget) return;

    const monto = parseNumberInput(cobroSinMercaderiaMonto);
    if (!Number.isFinite(monto) || monto <= 0) {
      showToast('Ingresa un monto mayor a cero.', 'info');
      return;
    }

    const fechaPedido = formatDate(new Date());
    const fechaAlerta = (() => {
      const date = new Date(`${fechaPedido}T00:00:00`);
      date.setDate(date.getDate() + 1);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    })();

    const clienteId = cobroSinMercaderiaTarget.id;
    const saldoPrevio = Number(saldosMap[clienteId] ?? 0);
    const notaExtra = cobroSinMercaderiaNota.trim();
    const nota = notaExtra ? `Cobro sin mercaderia: ${notaExtra}` : 'Cobro sin mercaderia';

    setCobroSinMercaderiaSaving(true);
    try {
      // Pedido del dia sin items ni promos: no aparece como entrega en la lista
      // (cargarPedidosDia ignora los pedidos vacios) pero si suma al arqueo y al
      // resumen del dia, que se calculan sobre monto_pagado.
      const { data: pedidoRow, error: pedidoError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .insert({
          cliente_id: clienteId,
          fecha_entrega: fechaPedido,
          entregado: true,
          monto_pagado: monto,
          saldo_previo: saldoPrevio,
        })
        .select('id')
        .single();

      if (pedidoError) throw pedidoError;

      // Monto positivo: baja la deuda del cliente.
      const { error: ajusteError } = await (supabase as any)
        .from('reventa_pagos_ajustes')
        .insert({
          pedido_id: pedidoRow?.id ?? null,
          cliente_id: clienteId,
          monto,
          nota,
          alertar_en_fecha: fechaAlerta,
          pedido_fecha: fechaPedido,
          created_by_username: username ?? null,
          created_by_nombre: userName ?? null,
        });

      if (ajusteError) throw ajusteError;

      await refetchSaldos();
      await cargarPedidosDia(fechaPedido);
      triggerResumenRefresh();
      showToast(`Cobro registrado: ${formatCurrency(monto)}`, 'success');
      closeCobroSinMercaderia();
    } catch (err) {
      console.error('Error registrando cobro sin mercaderia:', err);
      showToast('No se pudo registrar el cobro.', 'error');
    } finally {
      setCobroSinMercaderiaSaving(false);
    }
  }, [
    cargarPedidosDia,
    closeCobroSinMercaderia,
    cobroSinMercaderiaMonto,
    cobroSinMercaderiaNota,
    cobroSinMercaderiaTarget,
    refetchSaldos,
    saldosMap,
    showToast,
    triggerResumenRefresh,
    username,
    userName,
  ]);

  const resetEntregaData = useCallback(() => {
    setEntregaPedidoId(null);
    setEntregaPedidoEncontrado(false);
    setEntregaPedidoEntregado(false);
    setEntregaItems([]);
    setEntregaObservaciones('');
    setEntregaPromos([]);
    setEntregaLoadingPedido(false);
    entregaItemsDirtyRef.current = false;
    entregaObservacionesDirtyRef.current = false;
  }, []);

  const closeEntregaTipoModal = useCallback(() => {
    setEntregaTipoModalOpen(false);
    setEntregaModalOpen(false);
    setEntregaPaso('inicio');
    setEntregaModo(null);
    setEntregaVista('pedido');
    setEntregaCadeteId('');
    setEntregaSeleccionada(null);
    resetEntregaData();
  }, [resetEntregaData]);

  const closeEntregaModal = useCallback(() => {
    setEntregaModalOpen(false);
    setEntregaModo(null);
    setEntregaVista('pedido');
    setEntregaCadeteId('');
    setEntregaSeleccionada(null);
    resetEntregaData();
  }, [resetEntregaData]);

  const handleAbrirEntregaCliente = (clienteId: string, vista: 'pedido' | 'entrega', crearNuevo = false) => {
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!cliente) return;
    const esEspecial = isSpecialCliente(cliente.nombre);
    const saldoPrevio = esEspecial ? 0 : (saldosMap[clienteId] ?? 0);
    setEntregaVista(vista);
    setEntregaSeleccionada({
      clienteId,
      clienteNombre: cliente.nombre,
      saldoPrevio,
      esEspecial,
    });
    setEntregaFecha(formatDate(new Date()));
    setEntregaCrearNuevo(Boolean(crearNuevo && vista === 'pedido'));
    resetEntregaData();
    setEntregaCadeteId('');
    setEntregaPaso('inicio');
    if (vista === 'entrega') {
      setEntregaModo(null);
      setEntregaTipoModalOpen(true);
      setEntregaModalOpen(false);
    } else {
      setEntregaModo('local');
      setEntregaTipoModalOpen(false);
      setEntregaModalOpen(true);
    }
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

  useImperativeHandle(
    ref,
    () => ({
      openPrearmado: (clienteId: string) => {
        const cliente = clientes.find((item) => item.id === clienteId);
        if (!cliente) return;
        void openPrearmDiasModal(cliente);
      },
      openEntrega: (clienteId: string, vista: 'pedido' | 'entrega') => {
        handleAbrirEntregaCliente(clienteId, vista);
      },
      openEliminarPrearmado: async (clienteId: string) => {
        const cliente = clientes.find((item) => item.id === clienteId);
        if (!cliente) return;
        setPrearmDiasModalOpen(false);
        setPrearmModalOpen(false);
        await cargarPrearmadoCliente(cliente);
        setConfirmEliminarPrearmadoOpen(true);
      },
    }),
    [clientes, openPrearmDiasModal, handleAbrirEntregaCliente, cargarPrearmadoCliente]
  );



  const handleConfirmarEntrega = async (params: {
    montoPagado: number;
    cadeteId: string;
    nota: string;
    entregaModo: 'local' | 'cadete';
    fecha: string;
    items: Array<{
      producto_id: string;
      cantidad: number;
      precioUnitario: number;
      unidad: 'gr' | 'kg' | 'un' | 'paq';
      observaciones?: string;
    }>;
    promos: Array<{ promocion_id: string; cantidad: number; precioUnitario: number }>;
  }) => {
    if (!entregaSeleccionada || !entregaModo) return;
    if (entregaPedidoEntregado && entregaVista === 'entrega') {
      showToast('El pedido ya fue entregado. Reverti la entrega para cargarlo de nuevo.', 'info');
      return;
    }

    const registrarPago = !entregaSeleccionada.esEspecial && entregaModo !== 'cadete';
    const esVistaEntrega = entregaVista === 'entrega';
    const marcarEntregado = esVistaEntrega;
    const montoPagado = registrarPago ? params.montoPagado : 0;

    try {
      let pedidoId = entregaPedidoId;
      if (!pedidoId && esVistaEntrega) {
        showToast('No existe un pedido para entregar.', 'info');
        return;
      }
      if (!pedidoId && !esVistaEntrega) {
        const { data: pedidoRow, error: pedidoError } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .insert({ cliente_id: entregaSeleccionada.clienteId, fecha_entrega: params.fecha, entregado: false })
          .select('id')
          .single();

        if (pedidoError) {
          const errorMessage = (pedidoError as any)?.message ?? '';
          const errorCode = (pedidoError as any)?.code ?? '';
          const isDuplicate = errorCode === '23505' || errorMessage.toLowerCase().includes('duplicate');
          if (isDuplicate) {
            const { data: existingRow, error: existingError } = await (supabase as any)
              .from('reventa_pedidos_dia')
              .select('id')
              .eq('cliente_id', entregaSeleccionada.clienteId)
              .eq('fecha_entrega', params.fecha)
              .order('updated_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (existingError) throw existingError;
            pedidoId = existingRow?.id ?? null;
          } else {
            throw pedidoError;
          }
        } else {
          pedidoId = pedidoRow?.id ?? null;
        }
      }

      if (!pedidoId) throw new Error('No se pudo crear el pedido');

      const deleteItems = (supabase as any)
        .from('reventa_pedido_items')
        .delete()
        .eq('pedido_id', pedidoId);
      const deletePromos = (supabase as any)
        .from('reventa_pedido_promociones')
        .delete()
        .eq('pedido_id', pedidoId);

      const [{ error: deleteItemsError }, { error: deletePromosError }] = await Promise.all([
        deleteItems,
        deletePromos,
      ]);

      if (deleteItemsError) throw deleteItemsError;
      if (deletePromosError) throw deletePromosError;

      const insertOps: Array<Promise<any>> = [];
      if (params.items.length) {
        insertOps.push(
          (supabase as any)
            .from('reventa_pedido_items')
            .insert(
              params.items.map((item) => ({
                pedido_id: pedidoId,
                producto_id: item.producto_id,
                cantidad: item.cantidad,
                unidad: item.unidad,
                observaciones: item.observaciones ?? null,
              }))
            )
        );
      }
      if (params.promos.length) {
        insertOps.push(
          (supabase as any)
            .from('reventa_pedido_promociones')
            .insert(
              params.promos.map((promo) => ({
                pedido_id: pedidoId,
                promocion_id: promo.promocion_id,
                cantidad: promo.cantidad,
              }))
            )
        );
      }

      if (insertOps.length) {
        const results = await Promise.all(insertOps);
        const insertError = results.find((res) => res?.error)?.error;
        if (insertError) throw insertError;
      }

      // 1. Marcar pedido como entregado
      const updatePayload: Record<string, any> = {
        entregado: marcarEntregado,
        cadete_id: esVistaEntrega ? params.cadeteId || null : null,
        monto_pagado: registrarPago ? montoPagado : null,
        saldo_previo: registrarPago ? entregaSeleccionada.saldoPrevio : null,
      };
      let { error: updateError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update(updatePayload)
        .eq('id', pedidoId);

      if (updateError) {
        const message = (updateError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const retry = await (supabase as any)
            .from('reventa_pedidos_dia')
            .update({
              entregado: marcarEntregado,
              cadete_id: params.cadeteId || null,
            })
            .eq('id', pedidoId);
          updateError = retry.error;
        }
      }

      if (updateError) throw updateError;

      // 2. Registrar ajuste de saldo
      if (esVistaEntrega && entregaSeleccionada.esEspecial) {
        const movimientosPayload = params.items.map((item) => ({
          pedido_id: pedidoId,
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
      } else if (esVistaEntrega && registrarPago) {
        await registrarAjusteEntrega({
          pedidoId,
          clienteId: entregaSeleccionada.clienteId,
          fechaPedido: params.fecha,
          montoPagado,
          totalPedido: entregaTotalPedido,
          saldoPrevio: entregaSeleccionada.saldoPrevio,
        });
      }

      await cargarPedidosDia(entregaFecha);
      await cargarSaldoBadges();
      showToast(esVistaEntrega ? 'Entrega registrada exitosamente' : 'Pedido del dia creado exitosamente', 'success');
      triggerResumenRefresh();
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
      await cargarPedidosDia(entregaFecha);
      await cargarSaldoBadges();
      showToast('Entrega revertida.', 'success');
      triggerResumenRefresh();
      setEntregaPedidoEntregado(false);
      setEntregaPedidoId(null);
      setEntregaPedidoEncontrado(false);
      setEntregaItems([]);
      await cargarPedidoEntrega(
        entregaSeleccionada.clienteId,
        entregaFecha,
        entregaDiaPlantilla,
        entregaVista,
        false
      );
    } catch (err) {
      console.error('Error revirtiendo entrega:', err);
      showToast('No se pudo revertir la entrega', 'error');
    }
  };

  const renderClienteRow = (cliente: ReventaCliente) => {
    const saldoBadge =
      saldoBadgeMap[cliente.id] ?? computeSaldoBadgeFromSaldo(Number(saldosMap[cliente.id] ?? 0));
    const esEdicion = editandoId === cliente.id;
    const mostrarDevolucion = isFanzolato(cliente.nombre);
    const diasPermitidos = prearmadoDiasPermitidosMap[cliente.id] ?? [];
    const puedeCrearPedidoHoy =
      !diasPermitidos.length || diasPermitidos.includes(0) || diasPermitidos.includes(diaSemanaHoy);
    const bloqueoPorPedido = pedidosDiaMap[cliente.id] && !pedidosDiaEntregadoMap[cliente.id];
    const bloqueoPorDia = !puedeCrearPedidoHoy;
    const disableCrearPedido = bloqueoPorPedido || bloqueoPorDia;
    const diasPermitidosLabel = prearmadoDiasMap[cliente.id]?.join(' / ') ?? '';
    const tienePedidoHoy = Boolean(pedidosDiaMap[cliente.id]);
    const pedidoEntregadoHoy = Boolean(pedidosDiaEntregadoMap[cliente.id]);
    const mostrarAccionPedido = prearmadoMap[cliente.id] || tienePedidoHoy;
    const accionPedidoLabel = !tienePedidoHoy
      ? 'Crear pedido para hoy'
      : pedidoEntregadoHoy
        ? 'Entregar otro pedido'
        : 'Entregar pedido';
    const accionPedidoDisabled = (!tienePedidoHoy || pedidoEntregadoHoy) ? disableCrearPedido : false;
    const accionPedidoTitle = accionPedidoDisabled
      ? bloqueoPorDia
        ? `El pedido prearmado es para ${diasPermitidosLabel || 'otro día'}`
        : 'Entregá el pedido actual para crear otro'
      : undefined;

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
            <div className="flex flex-1 items-center gap-2">
              <span className="font-medium text-zinc-900 dark:text-white">
                {cliente.nombre}
              </span>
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
                className="rounded p-1 text-zinc-700 hover:bg-primary/10"
                title="Historial"
                aria-label="Historial"
              >
                <History size={16} />
              </button>
              {prearmadoDiasMap[cliente.id]?.length ? (
                <div className="flex flex-col gap-1 text-[10px] font-semibold text-zinc-400 dark:text-dark-text-secondary">
                  <div className="flex flex-col">
                    {prearmadoDiasMap[cliente.id].map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                  {pedidosDiaMap[cliente.id] && (
                    <div className="inline-flex items-center gap-2">
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-200">
                        Pedido {etiquetaDiaHoy}
                      </span>
                      {pedidosDiaEntregadoMap[cliente.id] && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200">
                          Entregado
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${saldoBadge.estado === 'al_dia'
                  ? 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-200'
                  : saldoBadge.estado === 'a_favor'
                    ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                    : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                  }`}
              >
                {saldoBadge.estado === 'al_dia'
                  ? 'Al día'
                  : `${saldoBadge.estado === 'a_favor' ? 'A favor: ' : 'Deuda: '}${formatCurrency(saldoBadge.monto)}`}
              </span>
            </div>

            {cliente.bloqueado && (
              <button
                type="button"
                onClick={() => void handleDesbloquearCliente(cliente.id)}
                className="btn-danger btn-xs"
                title={cliente.bloqueado_razon ?? 'Cliente bloqueado'}
              >
                Bloqueado
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {mostrarDevolucion && (
                <button
                  type="button"
                  className="btn-action-purple"
                  onClick={() => openDevolucionModal(cliente)}
                >
                  Devolver productos
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  className="btn-action-sky group relative"
                  onClick={() => void openPrearmDiasModal(cliente)}
                  disabled={prearmadoLoading}
                >
                  {prearmadoMap[cliente.id] ? (
                    <>
                      <span className="invisible whitespace-nowrap">Editar pedido prearmado</span>
                      <span className="absolute inset-0 flex items-center justify-center opacity-100 transition-opacity group-hover:opacity-0">
                        Pedido prearmado
                      </span>
                      <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                        Editar pedido prearmado
                      </span>
                    </>
                  ) : (
                    'Prearmar pedido'
                  )}
                </button>
              )}
              {mostrarAccionPedido && (
                <button
                  type="button"
                  className={`btn-action-emerald ${accionPedidoDisabled ? 'cursor-not-allowed opacity-60' : ''
                    }`}
                  onClick={() => {
                    if (accionPedidoDisabled) return;
                    if (!tienePedidoHoy || pedidoEntregadoHoy) {
                      handleAbrirEntregaCliente(cliente.id, 'pedido', tienePedidoHoy);
                      return;
                    }
                    handleAbrirEntregaCliente(cliente.id, 'entrega');
                  }}
                  disabled={accionPedidoDisabled}
                  title={accionPedidoTitle}
                >
                  {accionPedidoLabel}
                </button>
              )}
              <button
                type="button"
                className="btn-action-amber"
                onClick={() => openCobroSinMercaderia(cliente)}
                title="Cobrar al cliente sin entregarle productos"
              >
                Pagar sin llevar mercaderia
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderClienteEspecialRow = (cliente: ReventaCliente) => {
    const diasPermitidos = prearmadoDiasPermitidosMap[cliente.id] ?? [];
    const puedeCrearPedidoHoy =
      !diasPermitidos.length || diasPermitidos.includes(0) || diasPermitidos.includes(diaSemanaHoy);
    const bloqueoPorPedido = pedidosDiaMap[cliente.id] && !pedidosDiaEntregadoMap[cliente.id];
    const bloqueoPorDia = !puedeCrearPedidoHoy;
    const disableCrearPedido = bloqueoPorPedido || bloqueoPorDia;
    const diasPermitidosLabel = prearmadoDiasMap[cliente.id]?.join(' / ') ?? '';
    const tienePedidoHoy = Boolean(pedidosDiaMap[cliente.id]);
    const pedidoEntregadoHoy = Boolean(pedidosDiaEntregadoMap[cliente.id]);
    const mostrarAccionPedido = prearmadoMap[cliente.id] || tienePedidoHoy;
    const accionPedidoLabel = !tienePedidoHoy
      ? 'Crear pedido para hoy'
      : pedidoEntregadoHoy
        ? 'Entregar otro pedido'
        : 'Entregar pedido';
    const accionPedidoDisabled = (!tienePedidoHoy || pedidoEntregadoHoy) ? disableCrearPedido : false;
    const accionPedidoTitle = accionPedidoDisabled
      ? bloqueoPorDia
        ? `El pedido prearmado es para ${diasPermitidosLabel || 'otro d?a'}`
        : 'Entreg? el pedido actual para crear otro'
      : undefined;
    return (
      <div key={cliente.id} className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void openHistorialCliente(cliente)}
          className="btn-secondary h-10 px-4 text-sm"
        >
          Historial
        </button>
        {prearmadoDiasMap[cliente.id]?.length ? (
          <div className="flex flex-col gap-1 text-[10px] font-semibold text-zinc-500 dark:text-dark-text-secondary">
            <div className="flex flex-col">
              {prearmadoDiasMap[cliente.id].map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
            {pedidosDiaMap[cliente.id] && (
              <div className="inline-flex items-center gap-2">
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-200">
                  Pedido {etiquetaDiaHoy}
                </span>
                {pedidosDiaEntregadoMap[cliente.id] && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200">
                    Entregado
                  </span>
                )}
              </div>
            )}
          </div>
        ) : null}
        {mode === 'fanzolato' && (
          <button
            type="button"
            className="btn-action-purple"
            onClick={() => openDevolucionModal(cliente)}
          >
            Devolver productos
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            className="btn-action-sky group relative"
            onClick={() => void openPrearmDiasModal(cliente)}
            disabled={prearmadoLoading}
          >
            {prearmadoMap[cliente.id] ? (
              <>
                <span className="invisible whitespace-nowrap">Editar pedido prearmado</span>
                <span className="absolute inset-0 flex items-center justify-center opacity-100 transition-opacity group-hover:opacity-0">
                  Pedido prearmado
                </span>
                <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                  Editar pedido prearmado
                </span>
              </>
            ) : (
              'Prearmar pedido'
            )}
          </button>
        )}
        {mostrarAccionPedido && (
          <button
            type="button"
            className={`btn-action-emerald ${accionPedidoDisabled ? 'cursor-not-allowed opacity-60' : ''
              }`}
            onClick={() => {
              if (accionPedidoDisabled) return;
              if (!tienePedidoHoy || pedidoEntregadoHoy) {
                handleAbrirEntregaCliente(cliente.id, 'pedido', tienePedidoHoy);
                return;
              }
              handleAbrirEntregaCliente(cliente.id, 'entrega');
            }}
            disabled={accionPedidoDisabled}
            title={accionPedidoTitle}
          >
            {accionPedidoLabel}
          </button>
        )}
        <button
          type="button"
          className="btn-action-amber"
          onClick={() => openCobroSinMercaderia(cliente)}
          title="Cobrar al cliente sin entregarle productos"
        >
          Pagar sin llevar mercaderia
        </button>
      </div>
    );
  };

  const cargarSalonPedidoItems = useCallback(
    (clienteId: string, fecha: string) => {
      const key = `${clienteId}-${fecha}`;
      const existing = salonPedidosMap[key];
      if (existing?.items?.length) {
        setSalonPedidoItems(
          existing.items.map((item) => ({
            variedad: item.variedad,
            cantidad: Number(item.cantidad ?? 0),
            unidad: item.unidad ?? 'un',
            precio: Number(item.precio ?? 0),
          }))
        );
        setSalonPedidoObservaciones(existing.observaciones ?? '');
      } else {
        setSalonPedidoItems([{ variedad: '', cantidad: '', unidad: 'un', precio: 0 }]);
        setSalonPedidoObservaciones('');
      }
    },
    [salonPedidosMap]
  );

  const abrirSalonPedido = (cliente: SalonCliente) => {
    setSalonPedidoCliente(cliente);
    cargarSalonPedidoItems(cliente.id, salonPedidoFecha);
    setSalonPedidoOpen(true);
  };

  useEffect(() => {
    if (!salonPedidoOpen || !salonPedidoCliente) return;
    cargarSalonPedidoItems(salonPedidoCliente.id, salonPedidoFecha);
  }, [salonPedidoOpen, salonPedidoCliente, salonPedidoFecha, cargarSalonPedidoItems]);

  const addSalonPedidoItem = useCallback(() => {
    setSalonPedidoItems((prev) => [...prev, { variedad: '', cantidad: '', unidad: 'un', precio: 0 }]);
  }, []);

  const focusSalonField = useCallback((rowIndex: number, field: 'producto' | 'cantidad' | 'unidad') => {
    const selector = `[data-salon-row="${rowIndex}"][data-salon-field="${field}"]`;
    const element = salonModalRef.current?.querySelector<HTMLElement>(selector);
    if (element) {
      element.focus();
    }
  }, []);

  const scheduleFocusSalonField = useCallback(
    (rowIndex: number, field: 'producto' | 'cantidad' | 'unidad') => {
      window.requestAnimationFrame(() => focusSalonField(rowIndex, field));
    },
    [focusSalonField]
  );

  const handleSalonItemKeyDown = useCallback(
    (
      event: ReactKeyboardEvent<HTMLElement>,
      index: number,
      field: 'producto' | 'cantidad' | 'unidad'
    ) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey) {
          addSalonPedidoItem();
          scheduleFocusSalonField(index + 1, 'producto');
          return;
        }
        if (field === 'producto') {
          scheduleFocusSalonField(index, 'cantidad');
          return;
        }
        if (field === 'cantidad') {
          scheduleFocusSalonField(index, 'unidad');
          return;
        }
        if (field === 'unidad') {
          const isLastRow = index === salonPedidoItems.length - 1;
          if (isLastRow) {
            addSalonPedidoItem();
            scheduleFocusSalonField(index + 1, 'producto');
          } else {
            scheduleFocusSalonField(index + 1, 'producto');
          }
        }
        return;
      }

      if (field === 'cantidad' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const nextIndex = event.key === 'ArrowDown' ? index + 1 : index - 1;
        if (nextIndex >= 0 && nextIndex < salonPedidoItems.length) {
          scheduleFocusSalonField(nextIndex, 'cantidad');
        }
      }
    },
    [addSalonPedidoItem, salonPedidoItems.length, scheduleFocusSalonField]
  );

  const updateSalonPedidoItem = (
    index: number,
    field: 'variedad' | 'cantidad' | 'unidad',
    value: string
  ) => {
    setSalonPedidoItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'variedad') {
          const producto = salonProductos.find((prod) => prod.nombre === value);
          const unidades = getUnidadesPermitidasSalon(producto);
          const unidadValida = unidades.includes(item.unidad);
          return {
            ...item,
            variedad: value,
            precio: Number(producto?.precio ?? 0),
            unidad: (unidadValida ? item.unidad : unidades[0]) as SalonPedidoItem['unidad'],
          };
        }
        if (field === 'unidad') {
          return {
            ...item,
            unidad: value as SalonPedidoItem['unidad'],
          };
        }
        return {
          ...item,
          cantidad: value === '' ? '' : value,
        };
      })
    );
  };

  const removeSalonPedidoItem = (index: number) => {
    setSalonPedidoItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const totalSalonPedido = useMemo(() => {
    return salonPedidoItems.reduce((acc, item) => {
      const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
      return acc + Number(item.precio ?? 0) * cantidad;
    }, 0);
  }, [salonPedidoItems]);

  const salonPedidoActual = useMemo(() => {
    if (!salonPedidoCliente || !salonPedidoFecha) return null;
    return salonPedidosMap[`${salonPedidoCliente.id}-${salonPedidoFecha}`] ?? null;
  }, [salonPedidoCliente, salonPedidoFecha, salonPedidosMap]);

  const salonHistorialPedidos = useMemo(() => {
    if (!salonHistorialCliente) return [];
    const desde = isValidDateString(salonHistorialFechaDesdeFiltro) ? salonHistorialFechaDesdeFiltro : '';
    const hasta = isValidDateString(salonHistorialFechaHastaFiltro) ? salonHistorialFechaHastaFiltro : '';
    return Object.values(salonPedidosMap)
      .filter((pedido) => {
        if (pedido.salonClienteId !== salonHistorialCliente.id) return false;
        return (!desde || pedido.fecha >= desde) && (!hasta || pedido.fecha <= hasta);
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [isValidDateString, salonHistorialCliente, salonHistorialFechaDesdeFiltro, salonHistorialFechaHastaFiltro, salonPedidosMap]);

  const salonHistorialPagos = useMemo(() => {
    if (!salonHistorialCliente) return [];
    const desde = isValidDateString(salonHistorialFechaDesdeFiltro) ? salonHistorialFechaDesdeFiltro : '';
    const hasta = isValidDateString(salonHistorialFechaHastaFiltro) ? salonHistorialFechaHastaFiltro : '';
    return (salonPagosHistorialMap[salonHistorialCliente.id] ?? []).filter((pago) => {
      if (!desde && !hasta) return true;
      const fecha = pago.createdAt?.slice(0, 10);
      if (!fecha) return false;
      return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
    });
  }, [isValidDateString, salonHistorialCliente, salonHistorialFechaDesdeFiltro, salonHistorialFechaHastaFiltro, salonPagosHistorialMap]);

  const salonHistorialTotalFiltrado = useMemo(
    () =>
      salonHistorialPedidos.reduce(
        (acc, pedido) =>
          acc +
          pedido.items.reduce(
            (itemAcc, item) => itemAcc + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
            0
          ),
        0
      ),
    [salonHistorialPedidos]
  );

  const handleImprimirSalonPedido = useCallback((pedido: SalonPedido, clienteNombre: string) => {
    const detalleItems = (pedido.items ?? []).map((item) => ({
      nombre: item.variedad ?? 'Producto',
      cantidad: Number(item.cantidad ?? 0),
      precioUnitario: Number(item.precio ?? 0),
      unidad: item.unidad ?? 'un',
      observaciones: pedido.observaciones ?? undefined,
    }));

    if (!detalleItems.length) return;

    const monthLabel = formatMonthLabel(pedido.fecha.slice(0, 7));
    const clienteLabel = monthLabel ? `${clienteNombre} (${monthLabel})` : clienteNombre;
    const html = buildReventaEntregaPdfHtml({
      pedidoId: pedido.id,
      pedidoReventa: null,
      fecha: pedido.fecha,
      clienteNombre: clienteLabel,
      includeSaldo: false,
      showPrices: true,
      showTotal: true,
      observaciones: pedido.observaciones ?? undefined,
      items: detalleItems,
    });

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const iframeWindow = iframe.contentWindow;
    if (!iframeWindow) {
      document.body.removeChild(iframe);
      return;
    }
    const iframeDoc = iframeWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    let printed = false;
    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };
    const doPrint = () => {
      if (printed) return;
      printed = true;
      iframeWindow.focus();
      iframeWindow.print();
      window.setTimeout(cleanup, 1000);
    };
    iframe.addEventListener('load', doPrint);
    window.setTimeout(doPrint, 0);
  }, []);

  const handleImprimirSalonResumenProductos = useCallback(
    (
      rows: Array<{ variedad: string; cantidadTotal: number; montoTotal: number }>,
      clienteNombre: string,
      monthKey: string
    ) => {
      if (!rows.length) return;

      const periodoLabel = formatMonthLabel(monthKey);
      const totalMonto = rows.reduce((acc, row) => acc + Number(row.montoTotal || 0), 0);
      const generado = formatearInstanteAR(new Date());

      const bodyRows = rows
        .map(
          (row) => `<tr>
            <td>${String(row.variedad ?? 'Producto')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')}</td>
            <td class="num">${Number(row.cantidadTotal || 0).toLocaleString('es-AR')}</td>
            <td class="num">${formatCurrency(Number(row.montoTotal || 0)).replace(/&/g, '&amp;')}</td>
          </tr>`
        )
        .join('');

      const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Total por producto - ${clienteNombre}</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; padding: 24px; font-family: Arial, Helvetica, sans-serif; color: #0f172a; }
      h1 { margin: 0; font-size: 20px; }
      .meta { margin-top: 6px; font-size: 12px; color: #475569; }
      table { width: 100%; border-collapse: collapse; margin-top: 16px; }
      th, td { border: 1px solid #cbd5e1; padding: 8px 10px; font-size: 13px; }
      th { background: #f8fafc; text-align: left; }
      .num { text-align: right; white-space: nowrap; }
      tfoot td { font-weight: 700; background: #f8fafc; }
      @page { size: landscape; margin: 12mm; }
      @media print { body { padding: 0; } }
    </style>
  </head>
  <body>
    <h1>Total por producto</h1>
    <div class="meta">Cliente: ${clienteNombre}</div>
    <div class="meta">Periodo: ${periodoLabel}</div>
    <div class="meta">Generado: ${generado}</div>
    <table>
      <thead>
        <tr>
          <th>Producto</th>
          <th class="num">Cantidad</th>
          <th class="num">Total</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td class="num"></td>
          <td class="num">${formatCurrency(totalMonto)}</td>
        </tr>
      </tfoot>
    </table>
  </body>
</html>`;

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);
      const iframeWindow = iframe.contentWindow;
      if (!iframeWindow) {
        document.body.removeChild(iframe);
        return;
      }
      const iframeDoc = iframeWindow.document;
      iframeDoc.open();
      iframeDoc.write(html);
      iframeDoc.close();

      let printed = false;
      const cleanup = () => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      };
      const doPrint = () => {
        if (printed) return;
        printed = true;
        iframeWindow.focus();
        iframeWindow.print();
        window.setTimeout(cleanup, 1000);
      };
      iframe.addEventListener('load', doPrint);
      window.setTimeout(doPrint, 0);
    },
    []
  );

  const handleImprimirHistorialPedido = useCallback((pedido: {
    id: string;
    pedido_reventa?: number | null;
    fecha_entrega: string;
    saldo_previo?: number | null;
    monto_pagado?: number | null;
    items: Array<{ cantidad: number; unidad?: 'gr' | 'kg' | 'un' | 'paq' | null; reventa_productos: { nombre: string; precio: number } }>;
    promos?: Array<{
      cantidad: number;
      promocion?: {
        producto: string;
        precio: number;
        unidad?: 'un' | 'kg' | 'paq' | 'gr' | null;
        cantidad?: number;
        detalle?: {
          tipo: 'surtidas' | 'detalle';
          items?: Array<{ nombre: string; cantidad: number }>;
        } | null;
      } | null;
    }>;
  }, clienteNombre: string) => {
    const detalleItems = (pedido.items ?? []).map((item) => ({
      nombre: item.reventa_productos?.nombre ?? 'Producto',
      cantidad: Number(item.cantidad ?? 0),
      precioUnitario: Number(item.reventa_productos?.precio ?? 0),
      unidad: item.unidad ?? 'un',
    }));
    const detallePromos = (pedido.promos ?? []).map((promo) => {
      const promoData = promo.promocion;
      const detalle = formatPromocionDetalle(promoData?.detalle);
      const unidades = Number(promoData?.cantidad ?? 0) * Number(promo.cantidad ?? 0);
      const unidadesLabel = unidades > 0 ? formatPromoTotalLabel(unidades, promoData?.unidad ?? 'un') : '';
      const unidadLabel =
        promoData?.unidad === 'paq'
          ? 'paquetes'
          : promoData?.unidad === 'gr'
            ? 'gr'
            : promoData?.unidad === 'kg'
              ? 'kg'
              : 'un';
      const unidadesTexto = unidadesLabel ? ` (${unidadesLabel} ${unidadLabel})` : '';
      const detalleTexto = detalle && detalle !== 'Surtidas' ? ` (${detalle})` : '';
      const nombre = promoData?.producto
        ? `Promo: ${promoData.producto}${detalleTexto}${unidadesTexto}`
        : `Promo${unidadesTexto}`;
      return {
        nombre,
        cantidad: Number(promo.cantidad ?? 0),
        precioUnitario: Number(promoData?.precio ?? 0),
        unidad: 'pr' as const,
      };
    });

    const itemsImprimir = [...detalleItems, ...detallePromos].filter(
      (item) => Number(item.cantidad) > 0
    );

    if (!itemsImprimir.length) return;

    // Sin pago registrado (monto_pagado null) interpretamos que el cliente pagó
    // el total a cobrar, igual que el resto del sistema (ver page.tsx).
    const saldoAnterior = Number(pedido.saldo_previo ?? 0);
    const totalCobrar =
      itemsImprimir.reduce(
        (acc, item) => acc + Number(item.cantidad) * Number(item.precioUnitario),
        0
      ) - saldoAnterior;
    const pagoSinRegistrar = pedido.monto_pagado === null || pedido.monto_pagado === undefined;
    const montoPagado = pagoSinRegistrar ? totalCobrar : Number(pedido.monto_pagado);

    const html = buildReventaEntregaPdfHtml({
      pedidoId: pedido.id,
      pedidoReventa: pedido.pedido_reventa ?? null,
      fecha: pedido.fecha_entrega,
      clienteNombre,
      saldoAnterior,
      montoPagado,
      includePago: true,
      includeSaldo: true,
      showPrices: true,
      showTotal: true,
      items: itemsImprimir,
    });

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const iframeWindow = iframe.contentWindow;
    if (!iframeWindow) {
      document.body.removeChild(iframe);
      return;
    }
    const iframeDoc = iframeWindow.document;
    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    let printed = false;
    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };
    const doPrint = () => {
      if (printed) return;
      printed = true;
      iframeWindow.focus();
      iframeWindow.print();
      window.setTimeout(cleanup, 1000);
    };
    iframe.addEventListener('load', doPrint);
    window.setTimeout(doPrint, 0);
  }, []);

  const handleGuardarSalonPedido = async () => {
    if (!salonPedidoCliente) return;
    if (!salonPedidoFecha || !isValidDateString(salonPedidoFecha)) {
      showToast('Selecciona una fecha valida.', 'error');
      return;
    }
    if (!salonPedidoFecha.startsWith(salonMonth)) {
      showToast('La fecha debe estar dentro del mes seleccionado.', 'error');
      return;
    }
    const mesPedido = `${salonPedidoFecha.slice(0, 7)}-01`;
    const itemsValidos = salonPedidoItems
      .filter((item) => item.variedad && Number(item.cantidad ?? 0) > 0)
      .map((item) => ({
        variedad: item.variedad,
        cantidad: Number(item.cantidad ?? 0),
        unidad: item.unidad,
        precio: Number(item.precio ?? 0),
      }));
    if (!itemsValidos.length) {
      showToast('Agrega productos al pedido del dia.', 'info');
      return;
    }

    setSalonPedidoSaving(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pedidos_salon')
        .upsert(
          {
            salon_cliente_id: salonPedidoCliente.id,
            mes: mesPedido,
            fecha: salonPedidoFecha,
            observaciones: salonPedidoObservaciones.trim() || null,
          },
          { onConflict: 'salon_cliente_id,fecha' }
        )
        .select('id')
        .single();

      if (error) throw error;
      const pedidoId = data?.id;
      if (!pedidoId) throw new Error('No se pudo guardar el pedido del dia.');

      const { error: deleteError } = await (supabase as any)
        .from('reventa_pedido_salon_items')
        .delete()
        .eq('pedido_id', pedidoId);
      if (deleteError) throw deleteError;

      const { error: insertError } = await (supabase as any)
        .from('reventa_pedido_salon_items')
        .insert(
          itemsValidos.map((item) => ({
            pedido_id: pedidoId,
            variedad: item.variedad,
            cantidad: item.cantidad,
            unidad: item.unidad,
            precio: item.precio,
          }))
        );
      if (insertError) throw insertError;

      showToast('Pedido del dia guardado.', 'success');
      setSalonPedidoOpen(false);
      setSalonPedidoCliente(null);
      await cargarSalonResumen();
    } catch (err) {
      console.error('Error guardando pedido del dia:', err);
      showToast('No se pudo guardar el pedido del dia.', 'error');
    } finally {
      setSalonPedidoSaving(false);
    }
  };

  const abrirSalonPago = (cliente: SalonCliente) => {
    setSalonPagoCliente(cliente);
    setSalonPagoMonto('');
    setSalonPagoOpen(true);
  };

  const handleGuardarSalonPago = async () => {
    if (!salonPagoCliente) return;
    if (!salonMonthDate) {
      showToast('Selecciona un mes valido.', 'error');
      return;
    }
    const monto = parseNumberInput(salonPagoMonto);
    if (!Number.isFinite(monto) || monto <= 0) {
      showToast('Ingresa un monto valido.', 'info');
      return;
    }

    setSalonPagoSaving(true);
    try {
      const { error: historialError } = await (supabase as any)
        .from('reventa_pagos_salon_historial')
        .insert({
          salon_cliente_id: salonPagoCliente.id,
          mes: salonMonthDate,
          monto_pagado: monto,
        });
      if (historialError) throw historialError;

      const montoActual = Number(salonPagosMap[salonPagoCliente.id] ?? 0);
      const { error: totalError } = await (supabase as any)
        .from('reventa_pagos_salon')
        .upsert(
          {
            salon_cliente_id: salonPagoCliente.id,
            mes: salonMonthDate,
            monto_pagado: montoActual + monto,
          },
          { onConflict: 'salon_cliente_id,mes' }
        );

      if (totalError) throw totalError;
      showToast('Pago mensual registrado.', 'success');
      setSalonPagoOpen(false);
      setSalonPagoCliente(null);
      await cargarSalonResumen();
    } catch (err) {
      console.error('Error registrando pago mensual:', err);
      showToast('No se pudo registrar el pago mensual.', 'error');
    } finally {
      setSalonPagoSaving(false);
    }
  };

  const handleGuardarEdicionPagoSalon = async () => {
    if (!salonPagoEditTarget) return;
    const monto = parseNumberInput(salonPagoEditMonto);
    if (!Number.isFinite(monto) || monto <= 0) {
      showToast('Ingresa un monto valido.', 'info');
      return;
    }

    setSalonPagoEditSaving(true);
    try {
      const { error: updateError } = await (supabase as any)
        .from('reventa_pagos_salon_historial')
        .update({ monto_pagado: monto })
        .eq('id', salonPagoEditTarget.id);
      if (updateError) throw updateError;

      const historialActual = salonPagosHistorialMap[salonPagoEditTarget.salonClienteId] ?? [];
      const totalActual = historialActual.reduce(
        (acc, pago) => acc + (pago.id === salonPagoEditTarget.id ? monto : Number(pago.monto ?? 0)),
        0
      );
      const { error: totalError } = await (supabase as any)
        .from('reventa_pagos_salon')
        .upsert(
          {
            salon_cliente_id: salonPagoEditTarget.salonClienteId,
            mes: salonPagoEditTarget.mes,
            monto_pagado: totalActual,
          },
          { onConflict: 'salon_cliente_id,mes' }
        );
      if (totalError) throw totalError;

      showToast('Pago actualizado.', 'success');
      setSalonPagoEditTarget(null);
      setSalonPagoEditMonto('');
      await cargarSalonResumen();
    } catch (err) {
      console.error('Error actualizando pago mensual:', err);
      showToast('No se pudo actualizar el pago.', 'error');
    } finally {
      setSalonPagoEditSaving(false);
    }
  };

  const handleEliminarPagoSalon = async () => {
    if (!salonPagoDeleteTarget) return;
    setSalonPagoEditSaving(true);
    try {
      const { error: deleteError } = await (supabase as any)
        .from('reventa_pagos_salon_historial')
        .delete()
        .eq('id', salonPagoDeleteTarget.id);
      if (deleteError) throw deleteError;

      const historialActual = salonPagosHistorialMap[salonPagoDeleteTarget.salonClienteId] ?? [];
      const totalActual = historialActual.reduce(
        (acc, pago) => acc + (pago.id === salonPagoDeleteTarget.id ? 0 : Number(pago.monto ?? 0)),
        0
      );
      const { error: totalError } = await (supabase as any)
        .from('reventa_pagos_salon')
        .upsert(
          {
            salon_cliente_id: salonPagoDeleteTarget.salonClienteId,
            mes: salonPagoDeleteTarget.mes,
            monto_pagado: totalActual,
          },
          { onConflict: 'salon_cliente_id,mes' }
        );
      if (totalError) throw totalError;

      showToast('Pago eliminado.', 'success');
      setSalonPagoDeleteTarget(null);
      await cargarSalonResumen();
    } catch (err) {
      console.error('Error eliminando pago mensual:', err);
      showToast('No se pudo eliminar el pago.', 'error');
    } finally {
      setSalonPagoEditSaving(false);
    }
  };

  const handleAgregarSalonCliente = async () => {
    if (!salonClienteNombre.trim()) {
      showToast('Ingresa un nombre.', 'info');
      return;
    }
    try {
      const { error } = await (supabase as any)
        .from('reventa_clientes_salon')
        .insert({ nombre: salonClienteNombre.trim() });
      if (error) throw error;
      showToast('Cliente agregado.', 'success');
      setSalonClienteNombre('');
      setSalonAgregarOpen(false);
      await cargarSalonClientes();
    } catch (err) {
      if (isLegacySalonSchemaError(err)) {
        const nombre = salonClienteNombre.trim();
        try {
          const existing = clientes.find(
            (cliente) => normalizeClienteNombre(cliente.nombre) === normalizeClienteNombre(nombre)
          );
          let clienteId = existing?.id;
          if (!clienteId) {
            const { data: nuevoCliente, error: crearError } = await (supabase as any)
              .from('reventa_clientes')
              .insert({ nombre })
              .select('id')
              .single();
            if (crearError) throw crearError;
            clienteId = nuevoCliente?.id;
          }
          const { error: insertError } = await (supabase as any)
            .from('reventa_clientes_salon')
            .insert({ cliente_id: clienteId });
          if (insertError) throw insertError;
          showToast('Cliente agregado.', 'success');
          setSalonClienteNombre('');
          setSalonAgregarOpen(false);
          await cargarSalonClientes();
          return;
        } catch (legacyErr) {
          console.error('Error agregando cliente salon (legacy):', legacyErr);
        }
      }
      console.error('Error agregando cliente salon:', err);
      showToast('No se pudo agregar el cliente.', 'error');
    }
  };

  const handleEliminarSalonCliente = async (clienteId: string) => {
    try {
      const { error } = await (supabase as any)
        .from('reventa_clientes_salon')
        .delete()
        .eq('id', clienteId);
      if (error) throw error;
      showToast('Cliente removido.', 'success');
      await cargarSalonClientes();
      await cargarSalonResumen();
    } catch (err) {
      console.error('Error eliminando cliente salon:', err);
      showToast('No se pudo eliminar el cliente.', 'error');
    }
  };

  const handleEliminarSalonPedido = async (clienteId: string, fecha: string) => {
    const key = `${clienteId}-${fecha}`;
    const pedido = salonPedidosMap[key];
    if (!pedido?.id) {
      showToast('No hay pedido del dia para eliminar.', 'info');
      return;
    }
    try {
      const { error: deleteItemsError } = await (supabase as any)
        .from('reventa_pedido_salon_items')
        .delete()
        .eq('pedido_id', pedido.id);
      if (deleteItemsError) throw deleteItemsError;

      const { error } = await (supabase as any)
        .from('reventa_pedidos_salon')
        .delete()
        .eq('id', pedido.id);
      if (error) throw error;

      setSalonPedidosMap((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      showToast('Pedido del dia eliminado.', 'success');
      await cargarSalonResumen();
    } catch (err) {
      console.error('Error eliminando pedido del dia:', err);
      showToast('No se pudo eliminar el pedido del dia.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {mode === 'mensuales' && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                Clientes con precio de salón
              </p>
              <h3 className="text-2xl font-semibold text-zinc-900 dark:text-white">
                {formatMonthLabel(salonMonth)}
              </h3>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-zinc-700 dark:text-white">Mes</label>
                <input
                  type="month"
                  className="input-field"
                  value={salonMonth}
                  onChange={(e) => { setSalonMonth(e.target.value); setSalonWeek(0); }}
                />
              </div>
              <button
                type="button"
                className="btn-primary flex items-center gap-2"
                onClick={() => setSalonAgregarOpen(true)}
              >
                <Plus size={16} />
                Agregar cliente
              </button>
            </div>
          </div>

          {salonWeeks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${salonWeek === 0 ? 'bg-primary text-white' : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'}`}
                onClick={() => setSalonWeek(0)}
              >
                Todo el mes
              </button>
              {salonWeeks.map((week, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${salonWeek === idx + 1 ? 'bg-primary text-white' : 'bg-primary/10 text-primary-dark hover:bg-primary/20 dark:bg-dark-hover dark:text-white'}`}
                  onClick={() => setSalonWeek(idx + 1)}
                  title={`${formatDateDisplay(week.start)} - ${formatDateDisplay(week.end)}`}
                >
                  {week.label}
                </button>
              ))}
            </div>
          )}

          {salonLoading ? (
            <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">Cargando...</p>
          ) : salonClientes.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
              No hay clientes con precio de salón.
            </p>
          ) : (
            <div className="space-y-2">
              {salonClientes.map((cliente) => {
                const totalPedido = salonWeek === 0
                  ? (salonPedidosTotales[cliente.id] ?? 0)
                  : (salonFilteredTotales[cliente.id] ?? 0);
                const pago = salonPagosMap[cliente.id] ?? 0;
                const diferencia = totalPedido - pago;
                return (
                  <div
                    key={cliente.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/15 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-card"
                  >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-zinc-700 dark:text-white">
                            {cliente.nombre}
                          </span>
                          <button
                            type="button"
                            className="rounded p-1 text-zinc-900 hover:bg-primary/10 dark:text-white"
                            onClick={() => {
                              setSalonHistorialCliente(cliente);
                              setSalonHistorialFechaDesdeFiltro('');
                              setSalonHistorialFechaHastaFiltro('');
                            }}
                            title="Historial"
                            aria-label="Historial"
                          >
                            <History size={16} />
                          </button>
                          <button
                            type="button"
                            className="rounded p-1 text-red-600 hover:bg-red-50"
                            onClick={() => void handleEliminarSalonCliente(cliente.id)}
                            title="Eliminar cliente"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                        <div className="text-xs text-zinc-400 dark:text-dark-text-secondary">
                          Total pedido: {formatCurrency(totalPedido)}
                        </div>
                        <div className="text-xs text-zinc-400 dark:text-dark-text-secondary">
                          Pagado: {formatCurrency(pago)}
                        </div>
                        <div
                          className={`text-xs font-semibold ${diferencia > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-green-600 dark:text-green-400'
                            }`}
                        >
                          {diferencia > 0 ? 'Falta' : 'Al dia'}: {formatCurrency(Math.abs(diferencia))}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="btn-secondary h-10 px-4 text-sm"
                          onClick={() => abrirSalonPedido(cliente)}
                        >
                          Pedido del dia
                        </button>
                        <button
                          type="button"
                          className="btn-secondary h-10 px-4 text-sm"
                          onClick={() => abrirSalonPago(cliente)}
                        >
                          {salonPagosMap[cliente.id] > 0 ? 'Registrar otro pago' : 'Registrar pago mensual'}
                        </button>
                      </div>
                  </div>
                );
              })}
            </div>
          )}
          {salonProductos.length === 0 && (
            <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
              No hay productos en la categoria Pedidos.
            </p>
          )}
        </div>
      )}
      {/* Sección de gestión de clientes */}
      {mode !== 'mensuales' && (
        <div className="card space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-4">
            {!isSpecialTab && (
              <div>
                <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                  Gestion de clientes
                </p>
                <h2 className="text-2xl font-semibold text-zinc-900 dark:text-white">Clientes Reventa</h2>
                <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                  Administrar cuentas, ver saldos y rastrear historial de pedidos.
                </p>
              </div>
            )}
            {(allowBuscarCliente || allowCrearCliente) && (
              <div className="w-full max-w-2xl space-y-2 rounded-xl border border-primary/15 bg-primary/5 p-3 dark:border-dark-border dark:bg-dark-hover">
                {allowBuscarCliente && (
                  <input
                    type="text"
                    placeholder="Buscar cliente"
                    className="input-field"
                    ref={searchInputRef}
                    value={searchClientes}
                    onChange={(e) => setSearchClientes(e.target.value)}
                  />
                )}
                {allowCrearCliente && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      placeholder="Nombre del nuevo cliente"
                      className="input-field sm:flex-1"
                      value={nuevoNombre}
                      onChange={(e) => setNuevoNombre(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void handleCrearCliente()}
                    />
                    <button
                      type="button"
                      className="btn-primary inline-flex h-11 items-center justify-center gap-2 px-5 sm:shrink-0"
                      onClick={() => void handleCrearCliente()}
                    >
                      <Plus size={16} />
                      Nuevo cliente
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {!isSpecialTab && (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
                <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                  Saldo pendiente total
                </p>
                <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
                  {formatCurrency(saldoPendienteTotal)}
                </p>
                <p className="text-xs text-rose-600">{formatNumber(clientesConSaldo)} clientes con deuda</p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
                <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                  Clientes activos
                </p>
                <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
                  {formatNumber(clientesVisibles.length)}
                </p>
                <p className="text-xs text-emerald-600">Total registrados</p>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
                <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                  Clientes con deuda
                </p>
                <p className="mt-2 text-2xl font-bold text-zinc-900 dark:text-white">
                  {formatNumber(clientesConSaldo)}
                </p>
                <p className="text-xs text-zinc-500">Saldo negativo</p>
              </div>
            </div>
          )}

          {loading ? (
            <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">Cargando...</p>
          ) : isSpecialTab ? (
            <div className="space-y-3">
              {clientesVisibles.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                  No hay clientes cargados.
                </p>
              ) : (
                <div className="rounded-lg border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
                  {renderClienteEspecialRow(clientesVisibles[0])}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {clientesEspeciales.length > 0 && (
                <div className="space-y-2">
                  <div className="flex w-full items-center justify-between rounded-md bg-primary/5 px-3 py-2 text-xs font-semibold text-zinc-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                    <span>Especiales</span>
                    <span className="text-[11px] font-semibold text-zinc-400 dark:text-dark-text-secondary">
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
                      className="flex w-full items-center justify-between rounded-md bg-primary/5 px-3 py-2 text-xs font-semibold text-zinc-600 dark:bg-dark-hover dark:text-dark-text-secondary"
                      onClick={() => handleToggleGrupo(letra)}
                      aria-expanded={isExpanded}
                    >
                      <span>{letra}</span>
                      <span className="flex items-center gap-2 text-[11px] font-semibold text-zinc-400 dark:text-dark-text-secondary">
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
      )}

      {/* Modal de entrega rapida */}
      {entregaTipoModalOpen && entregaSeleccionada && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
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
                <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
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
                  <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-dark-text">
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
                    <p className="mt-2 text-xs text-zinc-400 dark:text-dark-text-secondary">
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
        </div>,
        document.body,
      )}

      {entregaSeleccionada && entregaModo && (
        <EntregaQuickModal
          isOpen={entregaModalOpen}
          onClose={closeEntregaModal}
          vista={entregaVista}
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
          diaPlantilla={entregaDiaPlantilla}
          onDiaPlantillaChange={setEntregaDiaPlantilla}
          items={entregaItems}
          productos={productosOrdenados}
          promociones={promocionesReventa}
          promoItems={entregaPromos}
          observaciones={entregaObservaciones}
          onObservacionesChange={handleEntregaObservacionesChange}
          loadingPedido={entregaLoadingPedido}
          pedidoEncontrado={entregaPedidoEncontrado}
          pedidoEntregado={entregaPedidoEntregado}
          onAddItem={addEntregaItem}
          onAddPromo={addEntregaPromo}
          onRemoveItem={removeEntregaItem}
          onRemovePromo={removeEntregaPromo}
          onUpdateItem={updateEntregaItem}
          onUpdatePromo={updateEntregaPromo}
          onRevertirEntrega={handleRevertirEntrega}
          onConfirmar={handleConfirmarEntrega}
        />
      )}

      {devolucionModalOpen && devolucionCliente && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-start justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <div className="space-y-1">
                <p className="text-[11px] text-zinc-500 dark:text-dark-text-secondary">
                  Devolución de productos
                </p>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                  {devolucionCliente.nombre}
                </h3>
              </div>
              <div className="flex-1" />
              <button
                type="button"
                onClick={closeDevolucionModal}
                className="rounded-md p-1 text-zinc-600 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            {!isFanzolato(devolucionCliente.nombre) && (
              <div className="mb-4">
                <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-dark-text">
                  Fecha del pedido
                </label>
                <input
                  type="date"
                  className="input-field"
                  value={devolucionFecha}
                  onChange={(e) => setDevolucionFecha(e.target.value)}
                />
              </div>
            )}

            {devolucionLoading ? (
              <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">Cargando pedido...</p>
            ) : !devolucionPedidoEncontrado ? (
              <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                {isFanzolato(devolucionCliente.nombre)
                  ? 'No hay productos disponibles.'
                  : 'No hay productos entregados.'}
              </p>
            ) : !devolucionPedidoEntregado ? (
              <p className="text-sm text-red-600 dark:text-red-300">
                El pedido no esta entregado. Solo se permiten devoluciones en pedidos entregados.
              </p>
            ) : (
              <>
                {isFanzolato(devolucionCliente.nombre) ? (
                  <>
                    <div className="overflow-x-auto overflow-y-visible rounded-xl border border-primary/20 dark:border-dark-border">
                      <table className="min-w-full text-sm">
                        <thead className="bg-primary/5 dark:bg-dark-hover">
                          <tr className="text-left text-zinc-700 dark:text-white">
                            <th className="px-3 py-1.5 font-semibold w-[45%]">Producto</th>
                            <th className="px-3 py-1.5 font-semibold w-[15%]">Cantidad</th>
                            <th className="px-3 py-1.5 font-semibold w-[15%]">Unidad</th>
                            <th className="px-3 py-1.5 text-right font-semibold w-[15%]">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {devolucionSeleccionItems.length === 0 ? (
                            <tr>
                              <td className="px-3 py-2 text-zinc-500 dark:text-dark-text-secondary" colSpan={4}>
                                Sin productos seleccionados.
                              </td>
                            </tr>
                          ) : (
                            devolucionSeleccionItems.map((item, index) => {
                              const permiteDecimal =
                                item.unidad === 'kg' || (item.nombre && KILO_PATTERN.test(item.nombre));
                              return (
                                <tr key={item.itemId} className="border-t border-primary/10 dark:border-dark-border">
                                  <td className="px-3 py-1.5 w-[45%]">
                                    <ProductCombobox
                                      className="input-field"
                                      value={item.productoId ? `${item.productoId}::${item.unidad ?? ''}` : ''}
                                      options={devolucionItems.map((prod) => ({
                                        id: `${prod.productoId}::${prod.unidad ?? ''}`,
                                        nombre: prod.nombre,
                                      }))}
                                      onChange={(nextValue) =>
                                        updateDevolucionSeleccionItem(index, 'productoId', nextValue)
                                      }
                                      placeholder="Selecciona producto"
                                    />
                                  </td>
                                  <td className="px-3 py-1.5 w-[15%]">
                                    <input
                                      type="text"
                                      inputMode={permiteDecimal ? 'decimal' : 'numeric'}
                                      pattern={permiteDecimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
                                      className="input-field"
                                      value={
                                        item.cantidadDevolver === ''
                                          ? ''
                                          : permiteDecimal
                                            ? String(item.cantidadDevolver)
                                            : formatNumberInput(item.cantidadDevolver)
                                      }
                                      onChange={(e) =>
                                        updateDevolucionSeleccionItem(
                                          index,
                                          'cantidad',
                                          permiteDecimal
                                            ? stripNonDigitsAllowDecimal(e.target.value)
                                            : stripNonDigits(e.target.value)
                                        )
                                      }
                                    />
                                  </td>
                                  <td className="px-3 py-1.5 w-[15%] text-zinc-700 dark:text-white">
                                    {item.unidad === 'paq' ? 'Paquetes' : item.unidad || 'un'}
                                  </td>
                                  <td className="px-3 py-1.5 w-[15%] text-right">
                                    <button
                                      type="button"
                                      className="rounded-lg border border-red-300 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:bg-dark-bg dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                                      onClick={() => removeDevolucionSeleccionItem(index)}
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
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        className="btn-primary inline-flex h-10 items-center gap-2 px-4 text-sm"
                        onClick={addDevolucionSeleccionItem}
                      >
                        <Plus className="h-4 w-4" />
                        Agregar producto
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="overflow-x-auto overflow-y-visible rounded-xl border border-primary/20 dark:border-dark-border">
                      <table className="min-w-full text-sm">
                        <thead className="bg-primary/5 dark:bg-dark-hover">
                          <tr className="text-left text-zinc-700 dark:text-white">
                            <th className="px-3 py-1.5 font-semibold">Producto</th>
                            <th className="px-3 py-1.5 font-semibold">Cantidad</th>
                            <th className="px-3 py-1.5 font-semibold w-[120px]">Devolver</th>
                            {mostrarPreciosDevolucion && (
                              <>
                                <th className="px-3 py-1.5 font-semibold">Precio</th>
                                <th className="px-3 py-1.5 font-semibold">Subtotal</th>
                              </>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {devolucionItems.length === 0 ? (
                            <tr>
                              <td className="px-3 py-2 text-zinc-500 dark:text-dark-text-secondary" colSpan={mostrarPreciosDevolucion ? 5 : 3}>
                                Sin productos.
                              </td>
                            </tr>
                          ) : (
                            devolucionItems.map((item, index) => {
                          const cantidadDevolver = item.cantidadDevolver === '' ? 0 : Number(item.cantidadDevolver);
                              const subtotal = Number(item.precio ?? 0) * cantidadDevolver;
                              const permiteDecimal =
                                item.unidad === 'kg' || (item.nombre && KILO_PATTERN.test(item.nombre));
                              const unidadLabel =
                                item.unidad === 'paq' ? 'paq' : item.unidad === 'un' ? 'un' : item.unidad ?? '';
                              return (
                                <tr key={item.itemId} className="border-t border-primary/10 dark:border-dark-border">
                                  <td className="px-3 py-1.5">{item.nombre}</td>
                                  <td className="px-3 py-1.5">
                                    {permiteDecimal
                                      ? `${formatCantidadReventa(item.nombre, item.cantidadOriginal)} ${unidadLabel}`.trim()
                                      : `${formatNumber(item.cantidadOriginal)} ${unidadLabel}`.trim()}
                                  </td>
                                  <td className="px-3 py-1.5">
                                    <input
                                      type="text"
                                      min={0}
                                      max={item.cantidadOriginal}
                                      step={permiteDecimal ? '0.01' : '1'}
                                      inputMode={permiteDecimal ? 'decimal' : 'numeric'}
                                      pattern={permiteDecimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
                                      className="input-field w-24"
                                  value={
                                    item.cantidadDevolver === ''
                                      ? ''
                                      : permiteDecimal
                                        ? String(item.cantidadDevolver)
                                        : formatNumberInput(item.cantidadDevolver)
                                  }
                                      onChange={(e) =>
                                        updateDevolucionItem(
                                          index,
                                          permiteDecimal
                                            ? stripNonDigitsAllowDecimal(e.target.value)
                                            : stripNonDigits(e.target.value)
                                        )
                                      }
                                    />
                                  </td>
                                  {mostrarPreciosDevolucion && (
                                    <>
                                      <td className="px-3 py-1.5 text-zinc-900 dark:text-white">
                                        {formatCurrency(item.precio ?? 0)}
                                      </td>
                                      <td className="px-3 py-1.5 text-zinc-900 dark:text-white">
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
                  </>
                )}

                {mostrarPreciosDevolucion && (
                  <div className="mt-3 flex items-center justify-between text-xs font-semibold text-zinc-900 dark:text-white">
                    <span>Total a devolver:</span>
                    <span>{formatCurrency(devolucionTotal)}</span>
                  </div>
                )}

                <div className="mt-3">
                  <label className="label-field">Observaciones</label>
                  <textarea
                    className="input-field min-h-[96px]"
                    value={devolucionObservaciones}
                    onChange={(e) => setDevolucionObservaciones(e.target.value)}
                    placeholder="Observaciones para la devolución..."
                  />
                </div>

                <div className="mt-3 flex justify-end gap-2">
                  <button type="button" className="btn-secondary h-10 px-4 text-sm" onClick={closeDevolucionModal} disabled={devolucionSaving}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn-primary h-10 px-5 text-sm"
                    onClick={() => void handleConfirmarDevolucion()}
                    disabled={devolucionSaving || (mostrarPreciosDevolucion ? devolucionTotal <= 0 : (isFanzolato(devolucionCliente.nombre) ? !devolucionTieneItemsSeleccion : !devolucionTieneItems))}
                  >
                    {devolucionSaving ? 'Guardando...' : 'Confirmar devolución'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body,
      )}

      {confirmEliminarPrearmadoOpen && prearmCliente && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                  Pedido
                </p>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                  Confirmar eliminacion
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmEliminarPrearmadoOpen(false)}
                className="rounded-md p-1 text-zinc-900 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-600 dark:text-dark-text-secondary">
              Se eliminara el pedido prearmado de {prearmCliente.nombre}.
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
                className="btn-danger btn-sm"
                onClick={async () => {
                  setConfirmEliminarPrearmadoOpen(false);
                  await confirmEliminarPrearmado();
                }}
                disabled={prearmSaving}
              >
                Eliminar pedido
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteClienteTarget && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                  Clientes
                </p>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                  Confirmar eliminación
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteClienteTarget(null)}
                className="rounded-md p-1 text-zinc-900 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-600 dark:text-dark-text-secondary">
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
                className="btn-danger btn-sm"
                onClick={() => void handleEliminarCliente()}
              >
                Eliminar cliente
              </button>
            </div>
          </div>
        </div>
      )}

      {historialCliente && portalReady && createPortal(
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="flex w-full max-w-6xl max-h-[90vh] flex-col rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                    Historial de pedidos creados
                  </p>
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                    {historialCliente.nombre}
                  </h3>
                </div>
                {!historialLoading && (
                  <div className="grid max-w-xl grid-cols-2 overflow-hidden rounded-lg border border-primary/15 bg-primary/5 text-sm dark:border-dark-border dark:bg-dark-bg">
                    <div className="px-3 py-2">
                      <p className="text-[10px] font-semibold text-zinc-500 dark:text-dark-text-secondary">Total filtrado</p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-bold text-zinc-900 dark:text-white">{formatCurrency(historialTotalFiltrado)}</span>
                        <span className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                          {historialPedidosFiltrados.length} pedido{historialPedidosFiltrados.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>
                    <div className="border-l border-primary/15 px-3 py-2 dark:border-dark-border">
                      <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">Entregado</p>
                      <div className="mt-1 text-base font-bold text-emerald-700 dark:text-emerald-300">
                        {formatCurrency(historialTotalEntregadoFiltrado)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-start justify-end gap-2">
                {isDeveloper && (
                  <button
                    type="button"
                    className="btn-action-sky mt-7"
                    onClick={() => openEditarSaldo(historialCliente)}
                  >
                    Editar saldo
                  </button>
                )}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-900 dark:text-white">Desde</label>
                  <input
                    type="date"
                    className="input-field text-sm"
                    value={historialFechaDesdeFiltro}
                    onChange={(e) => setHistorialFechaDesdeFiltro(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-900 dark:text-white">Hasta</label>
                  <input
                    type="date"
                    className="input-field text-sm"
                    value={historialFechaHastaFiltro}
                    onChange={(e) => setHistorialFechaHastaFiltro(e.target.value)}
                  />
                  <button
                    type="button"
                    className="mt-1 text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                    onClick={() => {
                      setHistorialFechaDesdeFiltro('');
                      setHistorialFechaHastaFiltro('');
                    }}
                  >
                    Ver todas
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHistorialCliente(null);
                    setHistorialPedidos([]);
                    setHistorialDevoluciones([]);
                    setHistorialAjustesManuales([]);
                    setHistorialAjustesSaldoObjetivoMap({});
                    setHistorialDevolucionDeleteTarget(null);
                    setHistorialFechaDesdeFiltro('');
                    setHistorialFechaHastaFiltro('');
                  }}
                  className="mt-8 rounded-md p-1 text-zinc-500 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  X
                </button>
              </div>
            </div>

            {historialLoading ? (
              <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">Cargando historial...</p>
            ) : (
              <div className="flex-1 overflow-y-auto pr-1">
                <div className="space-y-2">
                  {historialTimeline.length === 0 ? (
                    <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                      No hay movimientos registrados.
                    </p>
                  ) : (
                    historialTimeline.map((entry) => {
                      const pedido = entry.pedido;
                      const totalItems = (pedido.items ?? []).reduce(
                        (acc, item) => acc + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
                        0
                      );
                      const totalPromos = (pedido.promos ?? []).reduce((acc, promo) => {
                        const cantidad = Number(promo.cantidad ?? 0);
                        const precioPromo = Number(promo.promocion?.precio ?? 0);
                        return acc + cantidad * precioPromo;
                      }, 0);
                      const totalPedido = totalItems + totalPromos;
                      const entregado = Boolean(pedido.entregado);
                      const saldoPrevio = Number(pedido.saldo_previo ?? 0);
                      const totalEsperado = totalPedido - saldoPrevio;
                      const montoPagado = pedido.monto_pagado;
                      const horaMovimiento = pedido.created_at
                        ? new Date(pedido.created_at).toLocaleTimeString('es-AR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                        : '--';
                      const cadeteNombre = pedido.cadete_id
                        ? cadetes.find((cadete) => cadete.id === pedido.cadete_id)?.nombre ?? 'Cadete'
                        : 'En local';
                      const modoEntregaLabel = entregado ? cadeteNombre : 'Sin definir';

                      return (
                        <div key={entry.key} className="rounded-xl border border-primary/15 bg-primary/5 p-2 dark:border-dark-border dark:bg-dark-bg">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <div className="space-y-1">
                              <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                                {pedido.pedido_reventa ? `R${pedido.pedido_reventa}` : 'Pedido'}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Fecha: {formatDateDisplay(pedido.fecha_entrega)}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Hora: {horaMovimiento}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Estado: {entregado ? 'Entregado' : 'Pendiente'}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                Modo: {modoEntregaLabel}
                              </div>
                            </div>
                            <div className="text-right text-xs">
                              <div className="text-zinc-500 dark:text-dark-text-secondary">
                                Total pedido: {formatCurrency(totalPedido)}
                              </div>
                              <div className="text-zinc-500 dark:text-dark-text-secondary">
                                Saldo previo: {formatCurrency(saldoPrevio)}
                              </div>
                              <div className="font-semibold text-zinc-900 dark:text-white">
                                Total esperado: {formatCurrency(totalEsperado)}
                              </div>
                            </div>
                            <div className="text-right text-xs">
                              <div className="text-zinc-500 dark:text-dark-text-secondary">
                                Pagado: {montoPagado !== null && montoPagado !== undefined ? formatCurrency(montoPagado) : '--'}
                              </div>
                            </div>
                            <div className="text-right space-y-2">
                              <button
                                type="button"
                                className="btn-secondary h-10 px-4 text-sm"
                                onClick={() => handleImprimirHistorialPedido(pedido, historialCliente.nombre)}
                              >
                                Imprimir
                              </button>
                              <button
                                type="button"
                                className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:border-red-400 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:bg-dark-bg dark:text-red-300 dark:hover:bg-red-900/30"
                                onClick={() => setHistorialDeleteTarget(pedido)}
                              >
                                Eliminar
                              </button>
                            </div>
                          </div>

                          {pedido.items?.length || pedido.promos?.length ? (
                            <div className="mt-2 rounded-lg border border-primary/10 bg-white p-2 text-xs text-zinc-700 dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
                              <p className="mb-1 text-[10px] font-semibold text-zinc-500 dark:text-dark-text-secondary">
                                Detalle
                              </p>
                              <div className="space-y-1">
                                {pedido.items.map((item, index) => {
                                  const unidadLabel = item.unidad === 'paq' ? 'Paquetes' : item.unidad ?? 'un';
                                  return (
                                    <div key={`${pedido.id}-item-${index}`} className="flex items-center justify-between">
                                      <span>{item.reventa_productos?.nombre ?? 'Producto'}</span>
                                      <span className="font-semibold">
                                        {formatCurrency(item.reventa_productos?.precio ?? 0)} x
                                        {formatCantidadReventa(
                                          item.reventa_productos?.nombre ?? '',
                                          Number(item.cantidad),
                                          item.unidad
                                        )}{' '}
                                        {unidadLabel}
                                      </span>
                                    </div>
                                  );
                                })}
                                {(pedido.promos ?? []).map((promo, index) => {
                                  const promoData = promo.promocion;
                                  const cantidad = Number(promo.cantidad ?? 0);
                                  const precio = Number(promoData?.precio ?? 0);
                                  const unidades = Number(promoData?.cantidad ?? 0) * cantidad;
                                  const unidadesLabel = formatPromoTotalLabel(unidades, promoData?.unidad ?? 'un');
                                  const unidadLabel =
                                    promoData?.unidad === 'paq'
                                      ? 'paquetes'
                                      : promoData?.unidad === 'gr'
                                        ? 'gr'
                                        : promoData?.unidad === 'kg'
                                          ? 'kg'
                                          : 'un';
                                  const detalle = formatPromocionDetalle(promoData?.detalle);

                                  return (
                                    <div key={`${pedido.id}-promo-${index}`} className="flex items-center justify-between">
                                      <div>
                                        <span className="font-semibold">Promo:</span>{' '}
                                        <span>{promoData?.producto ?? 'Promocion'}</span>
                                        {detalle && detalle !== 'Surtidas' ? ` (${detalle})` : ''}
                                      </div>
                                      <span className="font-semibold">
                                        {formatCurrency(precio)} x {formatPromoTotalLabel(cantidad, 'un')}
                                        {unidades > 0 ? ` (${unidadesLabel} ${unidadLabel})` : ''}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>

                {historialCliente && isFanzolato(historialCliente.nombre) && (
                  <div className="mt-4 rounded-xl border border-purple-200 bg-purple-50 p-3 text-sm text-purple-900 dark:border-purple-900/40 dark:bg-purple-950/30 dark:text-purple-100">
                    <p className="mb-2 text-xs font-semibold text-purple-700/70 dark:text-purple-200/70">
                      Devoluciones registradas
                    </p>
                    {historialDevolucionesFiltradas.length === 0 ? (
                      <p className="text-xs text-purple-800/70 dark:text-purple-200/70">
                        No hay devoluciones registradas.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {historialDevolucionesFiltradas.map((mov) => {
                          const nombreProducto = mov.producto?.nombre ?? 'Producto';
                          return (
                            <div key={mov.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-purple-200/60 bg-white/70 p-2 text-xs dark:border-purple-900/40 dark:bg-dark-card">
                              <div>
                                <div className="font-semibold">{nombreProducto}</div>
                                <div className="text-[11px] text-purple-800/70 dark:text-purple-200/70">
                                  Fecha: {formatDateDisplay(mov.fecha_entrega)}
                                </div>
                              </div>
                              <div className="flex items-center gap-3 text-right">
                                <div>
                                  <div>
                                    Cantidad: {formatCantidadReventa(nombreProducto, Number(mov.cantidad ?? 0))}
                                  </div>
                                  <div className="font-semibold">
                                    {formatCurrency(Number(mov.subtotal ?? (Number(mov.precio_unitario ?? 0) * Number(mov.cantidad ?? 0))))}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 transition hover:border-red-400 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:bg-dark-bg dark:text-red-300 dark:hover:bg-red-900/30"
                                  onClick={() => setHistorialDevolucionDeleteTarget(mov)}
                                >
                                  Eliminar
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

      {historialDeleteTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Eliminar pedido
              </h3>
              <button
                type="button"
                onClick={() => setHistorialDeleteTarget(null)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-500 dark:text-dark-text-secondary">
              Se eliminara el pedido {historialDeleteTarget.pedido_reventa ? `R${historialDeleteTarget.pedido_reventa}` : ''}
              {' '}del {formatDateDisplay(historialDeleteTarget.fecha_entrega)}.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setHistorialDeleteTarget(null)}
                disabled={historialDeleting}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-danger btn-sm"
                onClick={() => void handleEliminarHistorialPedido()}
                disabled={historialDeleting}
              >
                {historialDeleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {historialDevolucionDeleteTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Eliminar devolución
              </h3>
              <button
                type="button"
                onClick={() => setHistorialDevolucionDeleteTarget(null)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <p className="mt-3 text-sm text-zinc-500 dark:text-dark-text-secondary">
              Se eliminara la devolución del {formatDateDisplay(historialDevolucionDeleteTarget.fecha_entrega)}.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setHistorialDevolucionDeleteTarget(null)}
                disabled={historialDevolucionDeleting}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-danger btn-sm"
                onClick={() => void handleEliminarHistorialDevolucion()}
                disabled={historialDevolucionDeleting}
              >
                {historialDevolucionDeleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {isDeveloper && saldoEditTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Editar saldo
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSaldoEditTarget(null);
                  setSaldoEditValue('');
                }}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <p className="mt-2 text-xs text-zinc-500 dark:text-dark-text-secondary">
              Cliente: {saldoEditTarget.nombre}
            </p>
            <div className="mt-4 space-y-1">
              <label className="text-sm font-semibold text-zinc-700 dark:text-white">
                Saldo final (usar negativo para deuda)
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="-?[0-9]*"
                className="input-field"
                value={saldoEditValue}
                onChange={(e) => setSaldoEditValue(normalizeSignedNumberInput(e.target.value))}
                placeholder="0"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => {
                  setSaldoEditTarget(null);
                  setSaldoEditValue('');
                }}
                disabled={saldoEditSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm"
                onClick={() => void handleGuardarSaldo()}
                disabled={saldoEditSaving}
              >
                {saldoEditSaving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {prearmModalOpen && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div
            ref={prearmModalRef}
            className="w-full max-w-[min(1280px,96vw)] max-h-[92vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-dark-text">
                Pedido prearmado - {prearmCliente?.nombre ?? 'Cliente'}
              </h3>
              <button
                type="button"
                onClick={closePrearmModal}
                className="rounded p-1 text-zinc-500 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            {prearmLoading ? (
              <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">Cargando...</p>
            ) : (
              <>
                <p className="mb-2 text-[11px] text-zinc-500 dark:text-dark-text-secondary">
                  Se guardara el mismo pedido para los dias seleccionados.
                </p>
                <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-zinc-700 dark:text-white">
                        <th className="px-3 py-1.5 font-semibold w-[38%]">Producto</th>
                        <th className="px-3 py-1.5 font-semibold w-[12%]">Cantidad</th>
                        <th className="px-3 py-1.5 font-semibold w-[14%]">Unidad</th>
                        <th className="px-3 py-1.5 font-semibold w-[10%]">Precio</th>
                        <th className="px-3 py-1.5 font-semibold w-[12%]">Subtotal</th>
                        <th className="px-3 py-1.5 font-semibold text-right w-[12%]">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prearmItems.length === 0 ? (
                        <tr>
                          <td className="px-3 py-2 text-zinc-500 dark:text-dark-text-secondary" colSpan={6}>
                            Sin productos cargados.
                          </td>
                        </tr>
                      ) : (
                        prearmItems.map((item, index) => {
                          const producto = productosOrdenados.find((p) => p.id === item.producto_id);
                          const unidades = getUnidadesPermitidas(producto);
                          const permiteDecimal = item.unidad === 'kg';
                          const subtotal =
                            (producto ? Number(producto.precio ?? 0) : 0) *
                            (item.cantidad === '' ? 0 : Number(item.cantidad));
                          return (
                            <tr key={`${item.producto_id}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                              <td className="px-3 py-1.5 w-[38%]">
                                <ProductCombobox
                                  className="input-field"
                                  value={item.producto_id}
                                  options={productosOrdenados}
                                  onChange={(nextId) => updatePrearmItem(index, 'producto_id', nextId)}
                                  onSelected={() => scheduleFocusPrearmField(index, 'cantidad')}
                                  data-prearm-row={index}
                                  data-prearm-field="producto"
                                  onKeyDown={(event) => handlePrearmItemKeyDown(event, index, 'producto')}
                                  placeholder="Selecciona producto"
                                />
                              </td>
                              <td className="px-3 py-1.5 w-[12%]">
                                <input
                                  type="text"
                                  min={0}
                                  step={permiteDecimal ? '0.01' : '1'}
                                  inputMode={permiteDecimal ? 'decimal' : 'numeric'}
                                  pattern={permiteDecimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
                                  className="input-field"
                                  value={
                                    item.cantidad === ''
                                      ? ''
                                      : permiteDecimal
                                        ? String(item.cantidad)
                                        : formatNumberInput(item.cantidad)
                                  }
                                  onChange={(e) =>
                                    updatePrearmItem(
                                      index,
                                      'cantidad',
                                      permiteDecimal
                                        ? stripNonDigitsAllowDecimal(e.target.value)
                                        : stripNonDigits(e.target.value)
                                    )
                                  }
                                  data-prearm-row={index}
                                  data-prearm-field="cantidad"
                                  onKeyDown={(event) => handlePrearmItemKeyDown(event, index, 'cantidad')}
                                />
                              </td>
                              <td className="px-3 py-1.5 w-[14%]">
                                <select
                                  className="input-field"
                                  value={item.unidad}
                                  onChange={(e) => updatePrearmItem(index, 'unidad', e.target.value)}
                                  data-prearm-row={index}
                                  data-prearm-field="unidad"
                                  onKeyDown={(event) => handlePrearmItemKeyDown(event, index, 'unidad')}
                                >
                                  {unidades.map((unidad) => (
                                    <option key={unidad} value={unidad}>
                                      {unidad === 'paq' ? 'Paquetes' : unidad}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-1.5 text-zinc-700 dark:text-white w-[10%]">
                                {formatCurrency(producto?.precio ?? 0)}
                              </td>
                              <td className="px-3 py-1.5 text-zinc-700 dark:text-white w-[12%]">
                                {formatCurrency(subtotal)}
                              </td>
                              <td className="px-3 py-1.5 text-right w-[12%]">
                                <button
                                  type="button"
                                  className="rounded-lg border border-red-300 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:bg-dark-bg dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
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
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-primary inline-flex h-10 items-center gap-2 px-4 text-sm"
                    onClick={addPrearmItem}
                  >
                    <Plus className="h-4 w-4" />
                    Agregar producto
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-xs inline-flex items-center gap-2"
                    onClick={addPrearmPromo}
                  >
                    <Star className="h-4 w-4" />
                    Agregar promoción
                  </button>
                </div>
                <div className="mt-3 overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-zinc-700 dark:text-white">
                        <th className="px-3 py-1.5 font-semibold w-[45%]">Promoción</th>
                        <th className="px-3 py-1.5 font-semibold w-[15%]">Cantidad</th>
                        <th className="px-3 py-1.5 font-semibold w-[15%]">Precio</th>
                        <th className="px-3 py-1.5 font-semibold w-[15%]">Subtotal</th>
                        <th className="px-3 py-1.5 font-semibold text-right w-[10%]">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prearmPromos.length === 0 ? (
                        <tr>
                          <td className="px-3 py-2 text-zinc-500 dark:text-dark-text-secondary" colSpan={5}>
                            Sin promociones cargadas.
                          </td>
                        </tr>
                      ) : (
                        prearmPromos.map((item, index) => {
                          const promo = promocionesReventa.find((p) => p.id === item.promocion_id);
                          const cantidad = item.cantidad === '' ? 0 : Number(item.cantidad);
                          const subtotal = Number(promo?.precio ?? 0) * cantidad;
                          const promoUnidades = promo ? Number(promo.cantidad ?? 0) * cantidad : 0;
                          return (
                            <tr key={`${item.promocion_id || 'promo'}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                              <td className="px-3 py-1.5 w-[45%] align-top">
                                <ProductCombobox
                                  className="input-field"
                                  value={item.promocion_id}
                                  options={promocionesReventa.map((promoItem) => ({ id: promoItem.id, nombre: promoItem.producto }))}
                                  onChange={(nextId) => updatePrearmPromo(index, 'promocion_id', nextId)}
                                  placeholder="Selecciona promoción"
                                />
                                {promo && formatPromocionDetalle(promo.detalle) && formatPromocionDetalle(promo.detalle) !== 'Surtidas' && (
                                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-dark-text-secondary">
                                    {formatPromocionDetalle(promo.detalle)}
                                  </p>
                                )}
                              </td>
                              <td className="px-3 py-1.5 w-[15%] align-top">
                                <div className="space-y-1">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    className="input-field"
                                    value={item.cantidad === '' ? '' : formatNumberInput(String(item.cantidad))}
                                    onChange={(e) => updatePrearmPromo(index, 'cantidad', stripNonDigits(e.target.value))}
                                  />
                                  {promo && promoUnidades > 0 && (
                                    <p className="text-[11px] font-semibold text-zinc-500 dark:text-dark-text-secondary">
                                      {formatNumberInput(String(promoUnidades))} {promo.producto}
                                    </p>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-1.5 text-zinc-700 dark:text-white w-[15%] align-top">
                                {formatCurrency(promo?.precio ?? 0)}
                              </td>
                              <td className="px-3 py-1.5 text-zinc-700 dark:text-white w-[15%] align-top">
                                {formatCurrency(subtotal)}
                              </td>
                              <td className="px-3 py-1.5 text-right w-[10%] align-top">
                                <button
                                  type="button"
                                  className="rounded-lg border border-red-300 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:bg-dark-bg dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                                  onClick={() => removePrearmPromo(index)}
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
                <div className="mt-2">
                  <label className="label-field">Observaciones</label>
                  <textarea
                    className="input-field min-h-[96px]"
                    value={prearmObservaciones}
                    onChange={(e) => setPrearmObservaciones(e.target.value)}
                    placeholder="Observaciones generales para este pedido..."
                  />
                </div>

                <div className="mt-3 flex justify-end gap-2">
                  <div className="mr-auto flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-white">
                    <span>Total:</span>
                    <span>{formatCurrency(prearmTotal)}</span>
                    {prearmCliente && prearmadoMap[prearmCliente.id] && (
                      <button
                        type="button"
                        className="btn-secondary h-10 px-4 text-sm border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:text-red-200 dark:hover:bg-red-900/30"
                        onClick={() => void handleEliminarPrearmado()}
                        disabled={prearmSaving}
                      >
                        Eliminar pedido
                      </button>
                    )}
                  </div>
                  <button type="button" className="btn-secondary h-10 px-4 text-sm" onClick={handleImprimirPrearmado} disabled={prearmSaving}>
                    Imprimir pedido
                  </button>
                  <button type="button" className="btn-secondary h-10 px-4 text-sm" onClick={closePrearmModal} disabled={prearmSaving}>
                    Cancelar
                  </button>
                  <button type="button" className="btn-primary h-10 px-5 text-sm" onClick={() => void handleGuardarPrearmado()} disabled={prearmSaving}>
                    {prearmSaving ? 'Guardando...' : 'Guardar pedido'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body,
      )}

      {prearmDiasModalOpen && prearmCliente && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-zinc-500 dark:text-dark-text-secondary">
                  {prearmadoMap[prearmCliente.id] ? 'Editar pedido para' : 'Pedido para'}
                </p>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                  {prearmCliente.nombre}
                </h3>
              </div>
              <button
                type="button"
                onClick={closePrearmDiasModal}
                className="rounded-md p-1 text-zinc-500 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>
            {
              prearmLoading ? (
                <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">Cargando...</p>
              ) : (
                <>
                  <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                    Selecciona los dias para los que se guardara el pedido.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {WEEK_DAYS.map((dia) => {
                      const activo = prearmDiasSeleccionados.includes(dia.value);
                      return (
                        <button
                          key={dia.value}
                          type="button"
                          className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${activo
                            ? 'border-primary bg-primary/10 text-zinc-700'
                            : 'border-primary/20 text-zinc-500 hover:border-primary/40'
                            }`}
                          onClick={() => togglePrearmDia(dia.value)}
                        >
                          {dia.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-5 flex justify-end gap-2">
                    <button type="button" className="btn-secondary" onClick={closePrearmDiasModal}>
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        setPrearmDiasModalOpen(false);
                        setPrearmModalOpen(true);
                      }}
                      disabled={!prearmDiasSeleccionados.length}
                    >
                      Continuar
                    </button>
                  </div>
                </>
              )
            }
          </div>
        </div>,
        document.body,
      )}

      {salonAgregarOpen && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Agregar cliente salón
              </h3>
              <button
                type="button"
                onClick={() => setSalonAgregarOpen(false)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <div className="space-y-3">
              <label className="label-field">Cliente</label>
              <input
                type="text"
                className="input-field w-full"
                value={salonClienteNombre}
                onChange={(e) => setSalonClienteNombre(e.target.value)}
                placeholder="Nombre del cliente"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSalonAgregarOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleAgregarSalonCliente()}
                disabled={!salonClienteNombre.trim()}
              >
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}

      {salonPedidoOpen && salonPedidoCliente && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div
            ref={salonModalRef}
            className="w-full max-w-[min(1280px,96vw)] max-h-[92vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-dark-text">
                Pedido del día - {salonPedidoCliente.nombre}
              </h3>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  className="input-field h-10 w-[170px] text-sm"
                  value={salonPedidoFecha}
                  onChange={(e) => setSalonPedidoFecha(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setSalonPedidoOpen(false)}
                  className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
                >
                  X
                </button>
              </div>
            </div>

            <p className="mb-2 text-[11px] text-zinc-500 dark:text-dark-text-secondary">
              Se guardara el pedido para el dia seleccionado.
            </p>

            <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
              <table className="min-w-full text-sm">
                <thead className="bg-primary/5 dark:bg-dark-hover">
                  <tr className="text-left text-zinc-700 dark:text-white">
                    <th className="px-3 py-1.5 font-semibold w-[38%]">Producto</th>
                    <th className="px-3 py-1.5 font-semibold w-[12%]">Cantidad</th>
                    <th className="px-3 py-1.5 font-semibold w-[14%]">Unidad</th>
                    <th className="px-3 py-1.5 font-semibold w-[10%]">Precio</th>
                    <th className="px-3 py-1.5 font-semibold w-[12%]">Subtotal</th>
                    <th className="px-3 py-1.5 text-right font-semibold w-[12%]">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {salonPedidoItems.length === 0 ? (
                    <tr>
                      <td className="px-3 py-2 text-zinc-500 dark:text-dark-text-secondary" colSpan={6}>
                        Sin productos cargados.
                      </td>
                    </tr>
                  ) : (
                    salonPedidoItems.map((item, index) => {
                      const subtotal =
                        Number(item.precio ?? 0) * (item.cantidad === '' ? 0 : Number(item.cantidad));
                      const producto = salonProductos.find((prod) => prod.nombre === item.variedad);
                      const unidades = getUnidadesPermitidasSalon(producto);
                      const permiteDecimal =
                        item.unidad === 'kg' ||
                        item.unidad === 'gr' ||
                        (producto?.nombre && KILO_PATTERN.test(producto.nombre));
                      return (
                        <tr key={`${item.variedad}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-3 py-1.5 w-[38%]">
                            <ProductCombobox
                              className="input-field"
                              value={item.variedad}
                              options={salonProductos.map((prod) => ({ id: prod.nombre, nombre: prod.nombre }))}
                              onChange={(nextValue) => updateSalonPedidoItem(index, 'variedad', nextValue)}
                              onSelected={() => scheduleFocusSalonField(index, 'cantidad')}
                              placeholder="Selecciona producto"
                              data-salon-row={index}
                              data-salon-field="producto"
                              onKeyDown={(event) => handleSalonItemKeyDown(event, index, 'producto')}
                            />
                          </td>
                          <td className="px-3 py-1.5 w-[12%]">
                            <input
                              type="text"
                              inputMode={permiteDecimal ? 'decimal' : 'numeric'}
                              pattern={permiteDecimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
                              className="input-field"
                              value={
                                item.cantidad === ''
                                  ? ''
                                  : permiteDecimal
                                    ? String(item.cantidad)
                                    : formatNumberInput(String(item.cantidad))
                              }
                              onChange={(e) =>
                                updateSalonPedidoItem(
                                  index,
                                  'cantidad',
                                  permiteDecimal
                                    ? stripNonDigitsAllowDecimal(e.target.value)
                                    : stripNonDigits(e.target.value)
                                )
                              }
                              data-salon-row={index}
                              data-salon-field="cantidad"
                              onKeyDown={(event) => handleSalonItemKeyDown(event, index, 'cantidad')}
                            />
                          </td>
                          <td className="px-3 py-1.5 w-[14%]">
                            <select
                              className="input-field"
                              value={item.unidad}
                              onChange={(e) => updateSalonPedidoItem(index, 'unidad', e.target.value)}
                              data-salon-row={index}
                              data-salon-field="unidad"
                              onKeyDown={(event) => handleSalonItemKeyDown(event, index, 'unidad')}
                            >
                              {unidades.map((unidad) => (
                                <option key={unidad} value={unidad}>
                                  {unidad === 'paq' ? 'Paquetes' : unidad}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-1.5 text-zinc-700 dark:text-white w-[10%]">
                            {formatCurrency(item.precio ?? 0)}
                          </td>
                          <td className="px-3 py-1.5 text-zinc-700 dark:text-white w-[12%]">
                            {formatCurrency(subtotal)}
                          </td>
                          <td className="px-3 py-1.5 text-right w-[12%]">
                            <button
                              type="button"
                              className="rounded-lg border border-red-300 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:bg-dark-bg dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
                              onClick={() => removeSalonPedidoItem(index)}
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

            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className="btn-primary inline-flex h-10 items-center gap-2 px-4 text-sm" onClick={addSalonPedidoItem}>
                <Plus className="h-4 w-4" />
                Agregar producto
              </button>
              <button
                type="button"
                className="btn-secondary inline-flex h-10 items-center gap-2 px-4 text-sm"
                disabled
                title="Las promociones no estan habilitadas para clientes mensuales"
              >
                <Star className="h-4 w-4" />
                Agregar promoción
              </button>
            </div>

            <div className="mt-3 overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
              <table className="min-w-full text-sm">
                <thead className="bg-primary/5 dark:bg-dark-hover">
                  <tr className="text-left text-zinc-700 dark:text-white">
                    <th className="px-3 py-1.5 font-semibold w-[45%]">Promoción</th>
                    <th className="px-3 py-1.5 font-semibold w-[15%]">Cantidad</th>
                    <th className="px-3 py-1.5 font-semibold w-[15%]">Precio</th>
                    <th className="px-3 py-1.5 font-semibold w-[15%]">Subtotal</th>
                    <th className="px-3 py-1.5 font-semibold text-right w-[10%]">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-3 py-2 text-zinc-500 dark:text-dark-text-secondary" colSpan={5}>
                      Sin promociones cargadas.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-2">
              <label className="label-field">Observaciones</label>
              <textarea
                className="input-field min-h-[96px]"
                value={salonPedidoObservaciones}
                onChange={(e) => setSalonPedidoObservaciones(e.target.value)}
                placeholder="Observaciones generales para este pedido..."
              />
            </div>

            <div className="mt-3 flex justify-end gap-2">
              <div className="mr-auto flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-white">
                <span>Total:</span>
                <span>{formatCurrency(totalSalonPedido)}</span>
                {salonPedidoActual?.id && (
                  <button
                    type="button"
                    className="btn-secondary h-10 px-4 text-sm border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:text-red-200 dark:hover:bg-red-900/30"
                    onClick={() => void handleEliminarSalonPedido(salonPedidoCliente.id, salonPedidoFecha)}
                  >
                    Eliminar pedido
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn-secondary h-10 px-4 text-sm"
                onClick={() =>
                  handleImprimirSalonPedido(
                    {
                      id: salonPedidoActual?.id ?? `${salonPedidoCliente.id}-${salonPedidoFecha}`,
                      salonClienteId: salonPedidoCliente.id,
                      fecha: salonPedidoFecha,
                      items: salonPedidoItems.map((item) => ({
                        variedad: item.variedad,
                        cantidad: item.cantidad,
                        unidad: item.unidad,
                        precio: Number(item.precio ?? 0),
                      })),
                      observaciones: salonPedidoObservaciones || null,
                    },
                    salonPedidoCliente.nombre,
                  )
                }
                disabled={!salonPedidoItems.some((item) => item.variedad && Number(item.cantidad || 0) > 0)}
              >
                Imprimir pedido
              </button>
              <button
                type="button"
                className="btn-secondary h-10 px-4 text-sm"
                onClick={() => setSalonPedidoOpen(false)}
                disabled={salonPedidoSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary h-10 px-5 text-sm"
                onClick={() => void handleGuardarSalonPedido()}
                disabled={salonPedidoSaving}
              >
                {salonPedidoSaving ? 'Guardando...' : 'Guardar pedido'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {cobroSinMercaderiaTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Pagar sin llevar mercaderia
              </h3>
              <button
                type="button"
                onClick={closeCobroSinMercaderia}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
                disabled={cobroSinMercaderiaSaving}
              >
                X
              </button>
            </div>

            <div className="space-y-2 text-sm text-zinc-500 dark:text-dark-text-secondary">
              <div>
                <span className="font-semibold text-zinc-700 dark:text-white">Cliente:</span>{' '}
                {cobroSinMercaderiaTarget.nombre}
              </div>
              {(() => {
                const badge = computeSaldoBadgeFromSaldo(
                  Number(saldosMap[cobroSinMercaderiaTarget.id] ?? 0)
                );
                return (
                  <div>
                    <span className="font-semibold text-zinc-700 dark:text-white">Saldo actual:</span>{' '}
                    {badge.estado === 'al_dia'
                      ? 'Al dia'
                      : `${badge.estado === 'a_favor' ? 'A favor: ' : 'Deuda: '}${formatCurrency(badge.monto)}`}
                  </div>
                );
              })()}
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-white">
                Monto cobrado
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-dark-text-secondary">
                  $
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className="input-field w-full pl-7"
                  value={formatNumberInput(cobroSinMercaderiaMonto)}
                  onChange={(e) => setCobroSinMercaderiaMonto(stripNonDigits(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !cobroSinMercaderiaSaving) {
                      void handleConfirmarCobroSinMercaderia();
                    }
                  }}
                  placeholder="0"
                  autoFocus
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-white">
                Nota (opcional)
              </label>
              <input
                type="text"
                className="input-field w-full"
                value={cobroSinMercaderiaNota}
                onChange={(e) => setCobroSinMercaderiaNota(e.target.value)}
                placeholder="Ej: pago parcial de deuda"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={closeCobroSinMercaderia}
                disabled={cobroSinMercaderiaSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleConfirmarCobroSinMercaderia()}
                disabled={cobroSinMercaderiaSaving}
              >
                {cobroSinMercaderiaSaving ? 'Registrando...' : 'Registrar cobro'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {salonPagoOpen && salonPagoCliente && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Registrar pago mensual
              </h3>
              <button
                type="button"
                onClick={() => setSalonPagoOpen(false)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-2 text-sm text-zinc-500 dark:text-dark-text-secondary">
              <div>
                <span className="font-semibold text-zinc-700 dark:text-white">Cliente:</span>{' '}
                {salonPagoCliente.nombre}
              </div>
              <div>
                <span className="font-semibold text-zinc-700 dark:text-white">Mes:</span>{' '}
                {formatMonthLabel(salonMonth)}
              </div>
              <div>
                <span className="font-semibold text-zinc-700 dark:text-white">Total pedido:</span>{' '}
                {formatCurrency(
                  salonPedidosTotales[salonPagoCliente.id] ?? 0
                )}
              </div>
              <div>
                <span className="font-semibold text-zinc-700 dark:text-white">Restante:</span>{' '}
                {formatCurrency(
                  Math.max(
                    0,
                    Number(salonPedidosTotales[salonPagoCliente.id] ?? 0) -
                      Number(salonPagosMap[salonPagoCliente.id] ?? 0)
                  )
                )}
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium text-zinc-700 dark:text-white">
                Monto recibido
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field w-full"
                value={formatNumberInput(salonPagoMonto)}
                onChange={(e) => setSalonPagoMonto(stripNonDigits(e.target.value))}
                placeholder="0"
                autoFocus
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSalonPagoOpen(false)}
                disabled={salonPagoSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleGuardarSalonPago()}
                disabled={salonPagoSaving}
              >
                {salonPagoSaving ? 'Registrando...' : 'Registrar pago'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {salonHistorialCliente && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-[min(1360px,96vw)] max-h-[92vh] overflow-y-auto rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                  Historial de pedidos
                </p>
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                  {salonHistorialCliente.nombre}
                </h3>
                <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2 text-sm dark:border-dark-border dark:bg-dark-bg">
                  <span className="font-semibold text-zinc-500 dark:text-dark-text-secondary">Total filtrado</span>
                  <span className="font-bold text-zinc-900 dark:text-white">{formatCurrency(salonHistorialTotalFiltrado)}</span>
                  <span className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                    {salonHistorialPedidos.length} pedido{salonHistorialPedidos.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-900 dark:text-white">Desde</label>
                  <input
                    type="date"
                    className="input-field text-sm"
                    value={salonHistorialFechaDesdeFiltro}
                    onChange={(e) => setSalonHistorialFechaDesdeFiltro(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-zinc-900 dark:text-white">Hasta</label>
                  <input
                    type="date"
                    className="input-field text-sm"
                    value={salonHistorialFechaHastaFiltro}
                    onChange={(e) => setSalonHistorialFechaHastaFiltro(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="mb-2 text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                  onClick={() => {
                    setSalonHistorialFechaDesdeFiltro('');
                    setSalonHistorialFechaHastaFiltro('');
                  }}
                >
                  Ver todas
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSalonHistorialCliente(null);
                  setSalonHistorialFechaDesdeFiltro('');
                  setSalonHistorialFechaHastaFiltro('');
                }}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            {(() => {
              const resumenProductos = salonClienteProductosSummary[salonHistorialCliente.id] ?? [];
              if (resumenProductos.length === 0) return null;
              return (
                <div className="mb-3 rounded-xl border border-primary/15 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                      Total por producto - {formatMonthLabel(salonMonth)}
                    </p>
                    <button
                      type="button"
                      className="btn-secondary h-9 px-3 text-xs"
                      onClick={() =>
                        handleImprimirSalonResumenProductos(
                          resumenProductos,
                          salonHistorialCliente.nombre,
                          salonMonth
                        )
                      }
                    >
                      Imprimir resumen
                    </button>
                  </div>
                  <div className="overflow-hidden rounded-lg border border-primary/10 dark:border-dark-border">
                    <table className="min-w-full text-sm">
                      <thead className="bg-primary/5 dark:bg-dark-hover">
                        <tr className="text-left text-zinc-700 dark:text-white">
                          <th className="px-3 py-1.5 font-semibold">Producto</th>
                          <th className="px-3 py-1.5 font-semibold text-right">Cantidad</th>
                          <th className="px-3 py-1.5 font-semibold text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resumenProductos.map((row) => (
                          <tr key={row.variedad} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-3 py-1.5 text-zinc-700 dark:text-white">{row.variedad}</td>
                            <td className="px-3 py-1.5 text-right text-zinc-700 dark:text-white">{row.cantidadTotal}</td>
                            <td className="px-3 py-1.5 text-right font-semibold text-zinc-700 dark:text-white">{formatCurrency(row.montoTotal)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-primary/20 dark:border-dark-border bg-primary/5 dark:bg-dark-hover">
                          <td className="px-3 py-1.5 font-bold text-zinc-900 dark:text-white">Total</td>
                          <td className="px-3 py-1.5 text-right font-bold text-zinc-900 dark:text-white"></td>
                          <td className="px-3 py-1.5 text-right font-bold text-zinc-900 dark:text-white">
                            {formatCurrency(resumenProductos.reduce((acc, r) => acc + r.montoTotal, 0))}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              );
            })()}

            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <div>
                {salonHistorialPedidos.length === 0 ? (
                  <p className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                    No hay pedidos registrados para este mes.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {salonHistorialPedidos.map((pedido) => (
                      <div
                        key={`${pedido.salonClienteId}-${pedido.fecha}`}
                        className="rounded-xl border border-primary/15 bg-white p-4 dark:border-dark-border dark:bg-dark-card"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                            {formatDateDisplay(pedido.fecha)}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-600 dark:text-dark-text-secondary">
                              Total: {formatCurrency(
                                pedido.items.reduce(
                                  (acc, item) => acc + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
                                  0
                                )
                              )}
                            </span>
                            <button
                              type="button"
                              className="btn-secondary h-10 px-4 text-sm"
                              onClick={() => handleImprimirSalonPedido(pedido, salonHistorialCliente.nombre)}
                            >
                              Imprimir
                            </button>
                            <button
                              type="button"
                              className="btn-secondary h-10 px-4 text-sm border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:text-red-200 dark:hover:bg-red-900/30"
                              onClick={() => void handleEliminarSalonPedido(salonHistorialCliente.id, pedido.fecha)}
                            >
                              Eliminar
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 overflow-hidden rounded-lg border border-primary/10 dark:border-dark-border">
                      <table className="min-w-full text-sm">
                        <thead className="bg-primary/5 dark:bg-dark-hover">
                          <tr className="text-left text-zinc-700 dark:text-white">
                            <th className="px-3 py-1.5 font-semibold">Producto</th>
                            <th className="px-3 py-1.5 font-semibold">Cantidad</th>
                            <th className="px-3 py-1.5 font-semibold">Unidad</th>
                            <th className="px-3 py-1.5 font-semibold text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pedido.items.map((item, index) => {
                            const subtotal = Number(item.cantidad ?? 0) * Number(item.precio ?? 0);
                            return (
                              <tr key={`${item.variedad}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                                <td className="px-3 py-1.5 text-zinc-700 dark:text-white">{item.variedad}</td>
                                <td className="px-3 py-1.5 text-zinc-700 dark:text-white">
                                  {item.cantidad}
                                </td>
                                <td className="px-3 py-1.5 text-zinc-700 dark:text-white">
                                  {item.unidad === 'paq' ? 'Paquetes' : item.unidad}
                                </td>
                                <td className="px-3 py-1.5 text-right font-semibold text-zinc-700 dark:text-white">
                                  {formatCurrency(subtotal)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                        </div>
                        {pedido.observaciones && (
                          <div className="mt-2 text-xs text-zinc-500 dark:text-dark-text-secondary">
                            Observaciones: {pedido.observaciones}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-primary/15 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
                <p className="text-xs font-semibold text-zinc-500 dark:text-dark-text-secondary">
                  Pagos del mes
                </p>
                {salonHistorialPagos.length === 0 ? (
                  <p className="mt-2 text-sm text-zinc-500 dark:text-dark-text-secondary">
                    No hay pagos registrados para este mes.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2 text-sm">
                    {salonHistorialPagos.map((pago) => (
                      <div
                        key={pago.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/10 bg-primary/5 px-3 py-2 text-zinc-700 dark:border-dark-border dark:bg-dark-bg dark:text-white"
                      >
                        <div className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                          {pago.createdAt
                            ? new Date(pago.createdAt).toLocaleString('es-AR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                            : ''}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                            {formatCurrency(pago.monto)}
                          </div>
                          <button
                            type="button"
                            className="btn-secondary h-10 px-4 text-sm"
                            onClick={() => {
                              setSalonPagoEditTarget(pago);
                              setSalonPagoEditMonto(String(pago.monto ?? ''));
                            }}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn-secondary h-10 px-4 text-sm border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:text-red-200 dark:hover:bg-red-900/30"
                            onClick={() => setSalonPagoDeleteTarget(pago)}
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {salonPagoEditTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Editar pago mensual
              </h3>
              <button
                type="button"
                onClick={() => setSalonPagoEditTarget(null)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-2 text-sm text-zinc-600 dark:text-dark-text-secondary">
              <div className="flex justify-between">
                <span className="font-semibold text-zinc-900 dark:text-white">Fecha:</span>
                <span>
                  {salonPagoEditTarget.createdAt
                    ? new Date(salonPagoEditTarget.createdAt).toLocaleString('es-AR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                    : ''}
                </span>
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium text-zinc-900 dark:text-white">
                Monto recibido
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field w-full"
                value={formatNumberInput(salonPagoEditMonto)}
                onChange={(e) => setSalonPagoEditMonto(stripNonDigits(e.target.value))}
                placeholder="0"
                autoFocus
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setSalonPagoEditTarget(null)}
                disabled={salonPagoEditSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary text-sm"
                onClick={() => void handleGuardarEdicionPagoSalon()}
                disabled={salonPagoEditSaving}
              >
                {salonPagoEditSaving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {salonPagoDeleteTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                Eliminar pago
              </h3>
              <button
                type="button"
                onClick={() => setSalonPagoDeleteTarget(null)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <p className="text-sm text-zinc-600 dark:text-dark-text-secondary">
              Se eliminara este pago del mes.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setSalonPagoDeleteTarget(null)}
                disabled={salonPagoEditSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-danger btn-sm"
                onClick={() => void handleEliminarPagoSalon()}
                disabled={salonPagoEditSaving}
              >
                {salonPagoEditSaving ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
});
