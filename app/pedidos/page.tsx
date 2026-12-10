'use client';

import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import {
  Calendar,
  CheckCircle,
  Clock,
  ClipboardCheck,
  Edit,
  FileText,
  Filter,
  Phone,
  Printer,
  Search,
  Tag,
  Timer,
  Trash2,
  X,
  PlusCircle,
  DollarSign,
  ChefHat,
  Sandwich,
  Store,
  PackageCheck,
  CheckCheck,
  XCircle,
  ArrowUpDown,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { normalizeEstado, formatCodigoDisplay } from '@/lib/pedidos/utils';
import { formatHoraRetiroDisplay, normalizeHoraRetiro } from '@/lib/pedidos/turnos';
import { buildPedidosPdfHtml } from '@/lib/pedidos/pdf';
import { useToast } from '@/hooks/useToast';
import PedidoForm from '@/components/PedidoForm';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import SkeletonLoader from '@/components/SkeletonLoader';
import { emitListaEsperaRefresh } from '@/lib/listaEsperaEvents';
import PedidosSubnav from './components/PedidosSubnav';
import SanguchitosCobros from './components/SanguchitosCobros';
import CupoProduccionPanel from './components/CupoProduccionPanel';
import { useCobrosOnline } from './components/useCobrosOnline';
import { WhatsappButton } from '@/components/WhatsappButton';

const MEDIOS_PAGO = ['Tarjeta de débito', 'Tarjeta de crédito', 'Transferencia', 'QR', 'Efectivo'];

const ESTADO_ORDER = [
  'pendiente de cocina',
  'senado',
  'en preparacion',
  'listo para entregar',
  'entregado',
  'cancelado',
];
const ESTADO_LABELS: Record<string, string> = {
  senado: 'Señado',
  'en preparacion': 'En preparación',
  'listo para entregar': 'Listo para entregar',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
const SIN_ESTADO_KEY = 'sin-estado';
const FALLBACK_ESTADO_LABEL = 'Sin estado';

import ModalPortal from '@/components/ModalPortal';

const formatEstadoLabel = (normalized: string, raw?: string | null) => {
  if (ESTADO_LABELS[normalized]) {
    return ESTADO_LABELS[normalized];
  }

  if (normalized === SIN_ESTADO_KEY) {
    return FALLBACK_ESTADO_LABEL;
  }

  if (raw && raw.trim().length > 0) {
    return raw;
  }

  if (!normalized) {
    return FALLBACK_ESTADO_LABEL;
  }

  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

const getEstadoIcon = (estado?: string | null) => {
  const current = normalizeEstado(estado ?? '');
  const iconClass = "w-4 h-4 inline-block mr-1";

  switch (current) {
    case 'senado':
      return <DollarSign className={iconClass} />;
    case 'en preparacion':
      return <ChefHat className={iconClass} />;
    case 'listo para entregar':
      return <PackageCheck className={iconClass} />;
    case 'entregado':
      return <CheckCheck className={iconClass} />;
    case 'cancelado':
      return <XCircle className={iconClass} />;
    default:
      return <Tag className={iconClass} />;
  }
};

const getEstadoBadgeClass = (estado?: string | null) => {
  const current = normalizeEstado(estado ?? '');
  switch (current) {
    case 'senado':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
    case 'en preparacion':
      return 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300';
    case 'listo para entregar':
      return 'bg-brand/10 text-brand-darker dark:bg-brand/15 dark:text-brand-tint';
    case 'entregado':
      return 'bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300';
    case 'cancelado':
      return 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300';
    default:
      return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300';
  }
};

const formatDate = (dateString?: string | null) => {
  if (!dateString) return 'Sin fecha';
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return date.toLocaleDateString('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });
};

const formatTime = (timeString?: string | null) => {
  const label = formatHoraRetiroDisplay(timeString);
  return label || 'Sin turno';
};

const ordenarPedidosCronologicamente = (items: Pedido[]) =>
  [...items].sort((a, b) => {
    const fechaA = a.fecha_retiro ?? '9999-12-31';
    const fechaB = b.fecha_retiro ?? '9999-12-31';
    if (fechaA !== fechaB) {
      return fechaA.localeCompare(fechaB);
    }
    const horaA = normalizeHoraRetiro(a.hora_retiro) || '99:99:99';
    const horaB = normalizeHoraRetiro(b.hora_retiro) || '99:99:99';
    return horaA.localeCompare(horaB);
  });

const ordenarPorFechaPagoSena = (items: Pedido[]) =>
  [...items].sort((a, b) => {
    const fechaA = a.fecha_pago_sena || '9999-12-31';
    const fechaB = b.fecha_pago_sena || '9999-12-31';
    if (fechaA !== fechaB) {
      return fechaA.localeCompare(fechaB);
    }
    return (a.created_at || '').localeCompare(b.created_at || '');
  });
const codigoFallback = (pedido: Pedido) => `#${pedido.id.slice(0, 4).toUpperCase()}`;

const getCodigoDisplay = (pedido: Pedido, fallback?: string) =>
  formatCodigoDisplay(pedido.codigo, fallback ?? codigoFallback(pedido));

const formatFechaFiltro = (fecha?: string | null) => {
  if (!fecha) return '';
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return fecha ?? '';
  }
};

const generarMensajeWhatsApp = (pedido: Pedido) => {
  const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
  const fechaRetiro = pedido.fecha_retiro
    ? new Date(`${pedido.fecha_retiro}T00:00:00`).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    : 'fecha a confirmar';
  const horaRetiroDisplay = formatHoraRetiroDisplay(pedido.hora_retiro);
  const horaRetiroMensaje = pedido.hora_retiro
    ? horaRetiroDisplay && (horaRetiroDisplay === 'Mañana' || horaRetiroDisplay === 'Tarde')
      ? `en el turno ${horaRetiroDisplay.toLowerCase()}`
      : `a las ${horaRetiroDisplay}`
    : 'en un horario a confirmar';
  const sena = Number(pedido.sena ?? 0);
  const total = Number(pedido.precio_total ?? 0);
  const saldo = Math.max(0, total - sena);
  const isNavidad2025 =
    pedido.fecha_retiro === '2025-12-23' || pedido.fecha_retiro === '2025-12-24';

  let mensajePago = '';
  if (saldo === 0) {
    mensajePago = 'Tu pedido ya se encuentra pagado.';
  } else {
    mensajePago = `Te recordamos que ya pagaste ${formatCurrency(sena)}, y te queda por pagar ${formatCurrency(saldo)}.`;
  }

  const navidadAviso = isNavidad2025
    ? '*Importante: para retiros del 23 y 24/12 el pedido debe estar completamente pagado hasta el 20/12.*'
    : '';

  const mensaje = `Hola ${nombreCliente}, te escribimos de Las Delicias! Tu pedido estará listo el ${fechaRetiro}, ${horaRetiroMensaje}. ${mensajePago} ${navidadAviso} Te esperamos!`;

  // Se devuelve CRUDO: la codificación la hace `WhatsappButton`.
  return mensaje;
};

interface EstadoChip {
  value: string;
  label: string;
  count: number;
}

interface AppliedFilterChip {
  key: string;
  label: string;
  value: string;
  icon: LucideIcon;
  onClear: () => void;
}

export default function PedidosPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [filteredPedidos, setFilteredPedidos] = useState<Pedido[]>([]);
  const [activeEstado, setActiveEstado] = useState<string>('todos');
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [medioPagoFiltro, setMedioPagoFiltro] = useState('');
  const [estadoPagoFiltro, setEstadoPagoFiltro] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedPedidos, setSelectedPedidos] = useState<string[]>([]);
  const [imprimiendoComandas, setImprimiendoComandas] = useState(false);
  const [agregandoSalon, setAgregandoSalon] = useState(false);
  const [editingPedido, setEditingPedido] = useState<Pedido | null>(null);
  const [pedidoEntregadoEnProgreso, setPedidoEntregadoEnProgreso] = useState<string | null>(null);
  const [pedidoReversionEnProgreso, setPedidoReversionEnProgreso] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingPedidoId, setDeletingPedidoId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [paymentOnlyMode, setPaymentOnlyMode] = useState(false);
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [pedidoParaPagar, setPedidoParaPagar] = useState<Pedido | null>(null);
  const [showRevertConfirm, setShowRevertConfirm] = useState(false);
  const [pedidoParaRevertir, setPedidoParaRevertir] = useState<Pedido | null>(null);
  const [ordenamiento, setOrdenamiento] = useState<'reciente' | 'fecha' | 'hora' | 'monto' | 'apellido' | 'sena'>('reciente');
  const [showNewPedidoModal, setShowNewPedidoModal] = useState(false);
  const { showToast, ToastContainer } = useToast();
  const { isAdmin, isDeveloper, isTiendaVirtual, employeeId, userName } = useAuth();
  const readOnlyPedidos = false;
  // Vista "Cobros": recordatorio de pago de los Sanguchitos pedidos por la tienda.
  const [vista, setVista] = useState<'pedidos' | 'cobros'>(() =>
    searchParams?.get('vista') === 'cobros' ? 'cobros' : 'pedidos'
  );
  const cobrosOnline = useCobrosOnline(vista === 'cobros');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pedidosSeleccionados = useMemo(
    () => pedidos.filter((pedido) => selectedPedidos.includes(pedido.id)),
    [pedidos, selectedPedidos]
  );
  const pedidosElegiblesSalon = useMemo(
    () =>
      pedidosSeleccionados.filter((pedido) => {
        if (pedido.en_salon) return false;
        const estado = normalizeEstado(pedido.estado_pedido);
        return estado !== 'entregado' && estado !== 'cancelado';
      }),
    [pedidosSeleccionados]
  );
  const pedidosYaEnSalon = useMemo(
    () => pedidosSeleccionados.filter((pedido) => Boolean(pedido.en_salon)),
    [pedidosSeleccionados]
  );
  const hoyStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const pedidosHoy = useMemo(
    () => pedidos.filter((pedido) => pedido.fecha_retiro === hoyStr),
    [pedidos, hoyStr]
  );
  const pedidosHoyCount = pedidosHoy.length;
  const pedidosPendientesPrep = useMemo(
    () =>
      pedidosHoy.filter((pedido) => {
        const estado = normalizeEstado(pedido.estado_pedido);
        return estado === 'pendiente de cocina' || estado === 'en preparacion';
      }).length,
    [pedidosHoy]
  );
  const ingresosHoy = useMemo(
    () => pedidosHoy.reduce((sum, pedido) => sum + Number(pedido.precio_total ?? 0), 0),
    [pedidosHoy]
  );

  const pedidosElegiblesComanda = useMemo(
    () =>
      pedidosSeleccionados.filter(
        (pedido) => normalizeEstado(pedido.estado_pedido) === 'pendiente de cocina'
      ),
    [pedidosSeleccionados]
  );

  const setDateRange = useCallback((desde: string, hasta: string) => {
    setFechaDesde(desde);
    setFechaHasta(hasta);
  }, []);

  const applyTodayFilter = useCallback(() => {
    const hoy = new Date().toISOString().split('T')[0];
    setDateRange(hoy, hoy);
  }, [setDateRange]);

  const applyTomorrowFilter = useCallback(() => {
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    const mananaStr = manana.toISOString().split('T')[0];
    setDateRange(mananaStr, mananaStr);
  }, [setDateRange]);

  const applyWeekFilter = useCallback(() => {
    const hoy = new Date();
    const finSemana = new Date();
    finSemana.setDate(hoy.getDate() + 7);
    setDateRange(hoy.toISOString().split('T')[0], finSemana.toISOString().split('T')[0]);
  }, [setDateRange]);

  const clearDateFilters = useCallback(() => {
    setFechaDesde('');
    setFechaHasta('');
  }, []);

  const handleResetFilterFields = useCallback(() => {
    clearDateFilters();
    setMedioPagoFiltro('');
    setEstadoPagoFiltro('');
  }, [clearDateFilters]);

  const handleClearToolbarFilters = useCallback(() => {
    handleResetFilterFields();
    setSearchTerm('');
  }, [handleResetFilterFields]);

  const quickDatePresets = useMemo(
    () => [
      {
        key: 'hoy',
        label: 'Hoy',
        action: applyTodayFilter,
        className: 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800',
      },
      {
        key: 'manana',
        label: 'Mañana',
        action: applyTomorrowFilter,
        className: 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800',
      },
      {
        key: 'semana',
        label: 'Semana',
        action: applyWeekFilter,
        className: 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800',
      },
    ],
    [applyTodayFilter, applyTomorrowFilter, applyWeekFilter, clearDateFilters]
  );

  useLockBodyScroll(Boolean(editingPedido));

  const fetchPedidos = useCallback(async (options?: { silent?: boolean }) => {
    try {
      if (!options?.silent) {
        setLoading(true);
      }
      const { data: pedidosData, error } = await supabase
        .from('pedidos')
        .select(`
          *,
          cliente:clientes(id, apellido_nombre, telefono),
          sandwiches(id, cantidad, variedad, tipo_pan),
          empleado_toma_pedido:empleados!empleado_toma_pedido_id(id, nombre, usuario),
          empleado_entrega_pedido:empleados!empleado_entrega_pedido_id(id, nombre, usuario)
        `)
        .order('created_at', { ascending: false })
        .order('fecha_pago_sena', { ascending: true, nullsFirst: false });

      if (error) throw error;

      const pedidosOrdenados = [...((pedidosData || []) as Pedido[])].sort((a, b) => {
        const timeA = new Date(a.created_at || '').getTime();
        const timeB = new Date(b.created_at || '').getTime();
        if (Number.isFinite(timeA) && Number.isFinite(timeB)) {
          return timeB - timeA;
        }
        if (!Number.isFinite(timeA) && !Number.isFinite(timeB)) return 0;
        return Number.isFinite(timeB) ? 1 : -1;
      });

      setPedidos(pedidosOrdenados);
      setSelectedPedidos((prev) =>
        prev.filter((id) => {
          const pedidoActualizado = pedidosOrdenados.find((p: Pedido) => p.id === id);
          if (!pedidoActualizado) return false;
          const estado = normalizeEstado(pedidoActualizado.estado_pedido);
          return (
            estado === 'pendiente de cocina' ||
            estado === 'en preparacion' ||
            estado === 'listo para entregar'
          );
        })
      );
    } catch (err) {
      console.error('Error fetching pedidos:', err);
      showToast('No pudimos cargar los pedidos.', 'error');
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, [showToast]);

  useEffect(() => {
    void fetchPedidos();
  }, [fetchPedidos]);

  useEffect(() => {
    const channel = supabase
      .channel('pedidos-estado-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          const nuevoEstado = normalizeEstado((payload as any).new?.estado_pedido);
          const estadoAnterior = normalizeEstado((payload as any).old?.estado_pedido);
          const estadoRelevante = new Set(['en preparacion', 'listo para entregar']);

          // Solo reconsultar cuando el pedido pasa a "Listo para entregar" o se mueve desde/hacia estados relevantes.
          if (
            nuevoEstado === 'listo para entregar' ||
            estadoAnterior === 'listo para entregar' ||
            (estadoRelevante.has(nuevoEstado) && estadoRelevante.has(estadoAnterior)) ||
            // Si llega uno nuevo en preparación, refrescar para verlo al instante
            (payload as any).eventType === 'INSERT'
          ) {
            void fetchPedidos({ silent: true });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPedidos]);

  useEffect(() => {
    const fallback = setInterval(() => {
      void fetchPedidos({ silent: true });
    }, 7000);
    return () => clearInterval(fallback);
  }, [fetchPedidos]);

  // Atajo de teclado para búsqueda (Ctrl+F o /)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+F o Cmd+F
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      // Tecla /
      if (e.key === '/' && !editingPedido && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingPedido]);


  const applyFilters = useCallback(() => {
    let filtered = [...pedidos];

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter((pedido) => {
        const nombre = pedido.cliente?.apellido_nombre?.toLowerCase() ?? '';
        const telefono = pedido.cliente?.telefono ?? '';
        const codigo = pedido.codigo?.toLowerCase() ?? '';
        const codigoNormalizado = getCodigoDisplay(pedido).toLowerCase();
        return (
          nombre.includes(term) ||
          telefono.includes(term) ||
          codigo.includes(term) ||
          codigoNormalizado.includes(term)
        );
      });
    }

    if (medioPagoFiltro) {
      filtered = filtered.filter(
        (pedido) =>
          pedido.medio_pago_sena === medioPagoFiltro ||
          pedido.medio_pago_saldo === medioPagoFiltro
      );
    }

    if (estadoPagoFiltro) {
      filtered = filtered.filter((pedido) => pedido.estado_pago === estadoPagoFiltro);
    }

    if (estadoPagoFiltro) {
      filtered = filtered.filter((pedido) => pedido.estado_pago === estadoPagoFiltro);
    }

    if (fechaDesde) {
      filtered = filtered.filter((pedido) => pedido.fecha_retiro >= fechaDesde);
    }
    if (fechaHasta) {
      filtered = filtered.filter((pedido) => pedido.fecha_retiro <= fechaHasta);
    }

    filtered.sort((a, b) => {
      const timeA = new Date(a.created_at || '').getTime();
      const timeB = new Date(b.created_at || '').getTime();
      if (Number.isFinite(timeA) && Number.isFinite(timeB)) return timeB - timeA;
      if (!Number.isFinite(timeA) && !Number.isFinite(timeB)) return 0;
      return Number.isFinite(timeB) ? 1 : -1;
    });

    setFilteredPedidos(filtered);
  }, [fechaDesde, fechaHasta, medioPagoFiltro, estadoPagoFiltro, pedidos, searchTerm]);

  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  const pedidosSegunEstado = useMemo(() => {
    if (activeEstado === 'todos') {
      return filteredPedidos;
    }
    return filteredPedidos.filter(
      (pedido) => (normalizeEstado(pedido.estado_pedido) || SIN_ESTADO_KEY) === activeEstado
    );
  }, [activeEstado, filteredPedidos]);

  const estadoChips: EstadoChip[] = useMemo(() => {
    const counts = new Map<string, number>();
    filteredPedidos.forEach((pedido) => {
      const key = normalizeEstado(pedido.estado_pedido) || SIN_ESTADO_KEY;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });

    const ordered = ESTADO_ORDER.filter((key) => counts.has(key)).map((key) => ({
      value: key,
      label: formatEstadoLabel(key),
      count: counts.get(key)!,
    }));

    const extras = Array.from(counts.entries())
      .filter(([key]) => !ESTADO_ORDER.includes(key))
      .map(([key, count]) => ({
        value: key,
        label: formatEstadoLabel(key),
        count,
      }));

    return [
      { value: 'todos', label: 'Todos', count: filteredPedidos.length },
      ...ordered,
      ...extras,
    ];
  }, [filteredPedidos]);

  const estadoSections = useMemo(() => {
    const grouped = new Map<
      string,
      {
        label: string;
        pedidos: Pedido[];
      }
    >();

    pedidosSegunEstado.forEach((pedido) => {
      const key = normalizeEstado(pedido.estado_pedido) || SIN_ESTADO_KEY;
      if (!grouped.has(key)) {
        grouped.set(key, {
          label: formatEstadoLabel(key, pedido.estado_pedido),
          pedidos: [],
        });
      }
      grouped.get(key)!.pedidos.push(pedido);
    });

    const orderedKeys = [
      ...ESTADO_ORDER.filter((key) => grouped.has(key)),
      ...Array.from(grouped.keys()).filter((key) => !ESTADO_ORDER.includes(key)),
    ];

    return orderedKeys.map((key) => {
      const entry = grouped.get(key)!;
      const pedidosOrdenados = [...entry.pedidos];

      // Aplicar ordenamiento según selección
      switch (ordenamiento) {
        case 'reciente':
          pedidosOrdenados.sort((a, b) => {
            const createdA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const createdB = b.created_at ? new Date(b.created_at).getTime() : 0;
            return createdB - createdA;
          });
          break;
        case 'fecha':
          pedidosOrdenados.sort((a, b) => {
            const fechaA = a.fecha_retiro ?? '0000-00-00';
            const fechaB = b.fecha_retiro ?? '0000-00-00';
            const horaA = normalizeHoraRetiro(a.hora_retiro) || '00:00';
            const horaB = normalizeHoraRetiro(b.hora_retiro) || '00:00';
            return `${fechaB}T${horaB}`.localeCompare(`${fechaA}T${horaA}`);
          });
          break;
        case 'hora':
          pedidosOrdenados.sort((a, b) => {
            const timeA = normalizeHoraRetiro(a.hora_retiro) || '00:00';
            const timeB = normalizeHoraRetiro(b.hora_retiro) || '00:00';
            return timeA.localeCompare(timeB);
          });
          break;
        case 'monto':
          pedidosOrdenados.sort((a, b) => {
            return Number(b.precio_total ?? 0) - Number(a.precio_total ?? 0);
          });
          break;
        case 'apellido':
          pedidosOrdenados.sort((a, b) => {
            const nombreA = a.cliente?.apellido_nombre?.toLowerCase() ?? '';
            const nombreB = b.cliente?.apellido_nombre?.toLowerCase() ?? '';
            return nombreA.localeCompare(nombreB);
          });
          break;
      }

      return {
        key,
        label: entry.label,
        pedidos: pedidosOrdenados,
      };
    });
  }, [pedidosSegunEstado, ordenamiento]);

  const totales = useMemo(() => {
    const valorTotalPedidos = filteredPedidos.reduce((sum, p) => sum + Number(p.precio_total ?? 0), 0);
    const senas = filteredPedidos.reduce((sum, p) => sum + Number(p.sena ?? 0), 0);
    const saldosPagados = filteredPedidos.reduce(
      (sum, p) =>
        sum + (p.saldo_restante_pagado ? Number(p.precio_total ?? 0) - Number(p.sena ?? 0) : 0),
      0
    );
    const saldosPendientes = filteredPedidos.reduce(
      (sum, p) =>
        sum + (!p.saldo_restante_pagado ? Number(p.precio_total ?? 0) - Number(p.sena ?? 0) : 0),
      0
    );
    const cobradoTotal = senas + saldosPagados;
    const totalSandwiches = filteredPedidos.reduce(
      (sum, p) =>
        sum +
        (p.sandwiches?.reduce((s, sandwich) => s + Number(sandwich.cantidad ?? 0), 0) ?? 0),
      0
    );

    return { valorTotalPedidos, senas, saldosPagados, saldosPendientes, cobradoTotal, totalSandwiches };
  }, [filteredPedidos]);

  const appliedFilters = useMemo<AppliedFilterChip[]>(() => {
    const filters: AppliedFilterChip[] = [];
    const trimmedSearch = searchTerm.trim();

    if (trimmedSearch) {
      filters.push({
        key: 'search',
        label: 'Busqueda',
        value: `“${trimmedSearch}”`,
        icon: Search,
        onClear: () => setSearchTerm(''),
      });
    }

    if (medioPagoFiltro) {
      filters.push({
        key: 'medio',
        label: 'Medio de pago',
        value: medioPagoFiltro,
        icon: DollarSign,
        onClear: () => setMedioPagoFiltro(''),
      });
    }

    if (estadoPagoFiltro) {
      filters.push({
        key: 'estado_pago',
        label: 'Estado de pago',
        value: estadoPagoFiltro === 'Señado' ? 'Señados' : 'Pagados completamente',
        icon: CheckCircle,
        onClear: () => setEstadoPagoFiltro(''),
      });
    }

    if (fechaDesde || fechaHasta) {
      const desde = fechaDesde ? formatFechaFiltro(fechaDesde) : 'Cualquiera';
      const hasta = fechaHasta ? formatFechaFiltro(fechaHasta) : 'Cualquiera';
      const value =
        fechaDesde && fechaHasta && fechaDesde === fechaHasta ? desde : `${desde} → ${hasta}`;
      filters.push({
        key: 'fechas',
        label: 'Fechas',
        value,
        icon: Calendar,
        onClear: () => clearDateFilters(),
      });
    }

    return filters;
  }, [searchTerm, medioPagoFiltro, estadoPagoFiltro, fechaDesde, fechaHasta, clearDateFilters]);

  const appliedFiltersCount = appliedFilters.length;

  const notifyReadOnly = useCallback(() => {
    showToast('Tu perfil lector es solo lectura en Sanguchitos.', 'info');
  }, [showToast]);

  const handleMarcarEntregado = useCallback(
    async (pedido: Pedido) => {
      if (readOnlyPedidos) {
        notifyReadOnly();
        return;
      }
      const estadoActual = normalizeEstado(pedido.estado_pedido);
      const estabaEnEspera = Boolean(pedido.en_espera);

      if (pedido.estado_pago !== 'Pagado totalmente') {
        showToast(
          'Primero tenés que completar el pago del pedido. Usá el botón "Completar pago".',
          'info'
        );
        return;
      }

      if (estadoActual === 'entregado') {
        showToast('Este pedido ya fue entregado.', 'info');
        return;
      }

      if (estadoActual !== 'listo para entregar') {
        showToast('Marcá el pedido como listo antes de entregarlo.', 'info');
        return;
      }

      try {
        setPedidoEntregadoEnProgreso(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({
            estado_pedido: 'Entregado',
            empleado_entrega_pedido_id: employeeId,
            en_espera: false,
            en_salon: false,
          })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = getCodigoDisplay(pedido, 'Sin código');
        const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
        showToast(`Pedido ${codigoPedido} (${nombreCliente}) entregado por ${userName || 'empleado'}.`, 'success');
        await fetchPedidos();
        if (estabaEnEspera) {
          emitListaEsperaRefresh();
        }
      } catch (err) {
        console.error('Error actualizando pedido:', err);
        showToast('No pudimos marcar el pedido como entregado.', 'error');
      } finally {
        setPedidoEntregadoEnProgreso(null);
      }
    },
    [fetchPedidos, showToast, employeeId, userName, readOnlyPedidos, notifyReadOnly]
  );

  const handleRevertirEntrega = useCallback(
    async (pedido: Pedido) => {
      if (readOnlyPedidos) {
        notifyReadOnly();
        return;
      }
      if (!isAdmin && !isDeveloper) {
        showToast('Solo administradores o desarrolladores pueden revertir entregas.', 'error');
        return;
      }

      const estadoActual = normalizeEstado(pedido.estado_pedido);
      if (estadoActual !== 'entregado') {
        showToast('Este pedido no esta marcado como entregado.', 'info');
        return;
      }

      setPedidoParaRevertir(pedido);
      setShowRevertConfirm(true);
    },
    [isAdmin, isDeveloper, showToast, readOnlyPedidos, notifyReadOnly]
  );

  const confirmRevertirEntrega = useCallback(async () => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    if (!pedidoParaRevertir) return;

    try {
      setPedidoReversionEnProgreso(pedidoParaRevertir.id);
      const { error } = await (supabase as any)
        .from('pedidos')
        .update({
          estado_pedido: 'Listo para entregar',
          empleado_entrega_pedido_id: null,
          en_espera: false,
          en_salon: false,
        })
        .eq('id', pedidoParaRevertir.id);

      if (error) throw error;

      const codigoPedido = getCodigoDisplay(pedidoParaRevertir, 'Sin codigo');
      showToast(`Entrega revertida para el pedido ${codigoPedido}.`, 'success');
      await fetchPedidos();
    } catch (err) {
      console.error('Error revirtiendo entrega:', err);
      showToast('No pudimos revertir la entrega.', 'error');
    } finally {
      setPedidoReversionEnProgreso(null);
      setShowRevertConfirm(false);
      setPedidoParaRevertir(null);
    }
  }, [fetchPedidos, pedidoParaRevertir, showToast, readOnlyPedidos, notifyReadOnly]);

  const handleToggleEspera = useCallback(
    async (pedido: Pedido) => {
      if (readOnlyPedidos) {
        notifyReadOnly();
        return;
      }
      // Solo validar que esté pagado totalmente
      if (pedido.estado_pago !== 'Pagado totalmente') {
        showToast('El pedido debe estar pagado totalmente para agregarlo a la lista de espera.', 'info');
        return;
      }

      const nuevoEstadoEspera = !pedido.en_espera;

      try {
        // Simplemente actualizar el campo en_espera, sin cambiar el estado del pedido
        const updateData: any = { en_espera: nuevoEstadoEspera };

        const { error } = await (supabase as any)
          .from('pedidos')
          .update(updateData)
          .eq('id', pedido.id)
          .select();

        if (error) {
          console.error('Error de Supabase:', error);
          const errorMsg = error?.message || '';

          if (errorMsg.includes('pedidos_en_espera_check')) {
            // El constraint en la BD está mal configurado - necesita ser eliminado o modificado
            showToast(
              'Error: El constraint de la base de datos está mal configurado. Contactá a soporte para eliminar el constraint "pedidos_en_espera_check".',
              'error'
            );
            return;
          }
          throw error;
        }

        const codigoPedido = getCodigoDisplay(pedido, 'Sin código');
        showToast(
          nuevoEstadoEspera
            ? `Pedido ${codigoPedido} agregado a lista de espera.`
            : `Pedido ${codigoPedido} quitado de lista de espera.`,
          'success'
        );
        await fetchPedidos();
        emitListaEsperaRefresh();
      } catch (err: any) {
        console.error('Error actualizando estado de espera:', err);
        const mensaje = err?.message || 'No pudimos actualizar el estado de espera.';
        showToast(mensaje, 'error');
      }
    },
    [fetchPedidos, showToast, readOnlyPedidos, notifyReadOnly]
  );

  const handleDelete = (id: string) => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    if (!isAdmin) {
      showToast('Sólo un administrador puede eliminar pedidos.', 'error');
      return;
    }
    setDeletingPedidoId(id);
    setShowDeleteConfirm(true);
  };

  const togglePedidoSeleccion = (pedidoId: string, checked: boolean) => {
    setSelectedPedidos((prev) => {
      if (checked) {
        if (prev.includes(pedidoId)) return prev;
        return [...prev, pedidoId];
      }
      return prev.filter((id) => id !== pedidoId);
    });
  };

  const handleImprimirComanda = async () => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    if (pedidosElegiblesComanda.length === 0) {
      showToast('Seleccioná al menos un pedido pendiente para imprimir la comanda.', 'error');
      return;
    }

    try {
      setImprimiendoComandas(true);
      const ids = pedidosElegiblesComanda.map((pedido) => pedido.id);
      const existingPrepVariants = pedidos
        .map((pedido) => pedido.estado_pedido)
        .filter((estado) => Boolean(estado) && normalizeEstado(estado) === 'en preparacion')
        .map((estado) => String(estado));

      const enPreparacionCandidates = Array.from(
        new Set([...existingPrepVariants, 'En preparación', 'En preparacion', 'En Preparación'])
      );

      if (enPreparacionCandidates.length === 0) {
        throw new Error('No se pudo determinar un estado válido para "En preparación".');
      }

      const setEstado = (estado: string) =>
        (supabase as any)
          .from('pedidos')
          .update({ estado_pedido: estado })
          .in('id', ids);

      let lastConstraintError: any = null;
      let estadoActualizado = false;

      for (const estadoObjetivo of enPreparacionCandidates) {
        const { error } = await setEstado(estadoObjetivo);
        if (!error) {
          lastConstraintError = null;
          estadoActualizado = true;
          break;
        }

        const violatesEstadoConstraint =
          error.code === '23514' || error.message?.includes('pedido_estado_check');

        if (!violatesEstadoConstraint) {
          throw error;
        }

        lastConstraintError = error;
        console.warn(
          `Estado "${estadoObjetivo}" rechazado por pedido_estado_check; probando siguiente variante.`,
          error
        );
      }

      if (lastConstraintError && !estadoActualizado) {
        console.warn(
          'No pudimos marcar los pedidos como "En preparación". Se generará la comanda igual.',
          lastConstraintError
        );
        showToast(
          'No se pudo marcar los pedidos como "En preparación". Verificá los estados en Supabase. La comanda se generó igual.',
          'info'
        );
      }

      // Ordenar pedidos por código de menor a mayor
      const pedidosOrdenados = [...pedidosElegiblesComanda].sort((a, b) => {
        const codigoA = a.codigo || '';
        const codigoB = b.codigo || '';
        return codigoA.localeCompare(codigoB, undefined, { numeric: true });
      });

      const htmlComandas = buildPedidosPdfHtml(pedidosOrdenados);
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
        showToast('No se pudo abrir la impresiÃ³n de la comanda.', 'error');
      } else {
        const iframeDoc = iframeWindow.document;
        iframeDoc.open();
        iframeDoc.write(htmlComandas);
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
      }

      showToast(`Comanda generada para ${formatNumber(ids.length)} pedido(s).`, 'success');
      setSelectedPedidos([]);
      await fetchPedidos();
    } catch (err) {
      console.error('Error generando comanda:', err);
      showToast('Tuvimos un problema al generar la comanda.', 'error');
    } finally {
      setImprimiendoComandas(false);
    }
  };

  const handleAgregarSalon = async () => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    if (selectedPedidos.length === 0) {
      showToast('Seleccioná al menos un pedido para agregarlo a salón.', 'error');
      return;
    }

    if (pedidosElegiblesSalon.length === 0) {
      showToast('No hay pedidos disponibles para agregar a salón.', 'info');
      return;
    }

    try {
      setAgregandoSalon(true);
      const ids = pedidosElegiblesSalon.map((pedido) => pedido.id);
      const { error } = await (supabase as any)
        .from('pedidos')
        .update({ en_salon: true })
        .in('id', ids);

      if (error) throw error;

      showToast(`Pedidos agregados a salón: ${formatNumber(ids.length)}.`, 'success');
      if (pedidosYaEnSalon.length > 0) {
        showToast('Algunos pedidos ya estaban en salón.', 'info');
      }

      setSelectedPedidos([]);
      await fetchPedidos();
    } catch (err) {
      console.error('Error agregando pedidos a salón:', err);
      showToast('No pudimos agregar los pedidos a salón.', 'error');
    } finally {
      setAgregandoSalon(false);
    }
  };

  const confirmDelete = async () => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    if (!deletingPedidoId) return;

    try {
      const { error } = await supabase.from('pedidos').delete().eq('id', deletingPedidoId);

      if (error) throw error;

      await fetchPedidos();
      showToast('Pedido eliminado exitosamente.', 'success');
    } catch (err) {
      console.error('Error deleting pedido:', err);
      showToast('No pudimos eliminar el pedido.', 'error');
    } finally {
      setShowDeleteConfirm(false);
      setDeletingPedidoId(null);
    }
  };

  const handleCloseModal = () => {
    setEditingPedido(null);
    setPaymentOnlyMode(false);
  };

  const handleVerPdf = (pedido: Pedido) => {
    const htmlComanda = buildPedidosPdfHtml([pedido]);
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
      showToast('No se pudo abrir la impresiÃ³n del pedido.', 'error');
      return;
    }
    const iframeDoc = iframeWindow.document;
    iframeDoc.open();
    iframeDoc.write(htmlComanda);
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
  };

  const handleEditarPedido = useCallback(
    (pedido: Pedido) => {
      if (readOnlyPedidos) {
        notifyReadOnly();
        return;
      }
      if (normalizeEstado(pedido.estado_pedido) === 'entregado') {
        showToast('No se puede editar un pedido entregado.', 'info');
        return;
      }
      setPaymentOnlyMode(false);
      setEditingPedido(pedido);
    },
    [showToast, readOnlyPedidos, notifyReadOnly]
  );

  const handleSolicitarPagoSaldo = (pedido: Pedido) => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    setPedidoParaPagar(pedido);
    setShowPaymentConfirm(true);
  };

  const handleConfirmarPago = () => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    if (pedidoParaPagar) {
      if (normalizeEstado(pedidoParaPagar.estado_pedido) === 'entregado') {
        showToast('No se puede editar un pedido entregado.', 'info');
        setShowPaymentConfirm(false);
        setPedidoParaPagar(null);
        return;
      }
      setPaymentOnlyMode(true);
      setEditingPedido(pedidoParaPagar);
      setShowPaymentConfirm(false);
      setPedidoParaPagar(null);
    }
  };

  const handleCancelarPago = () => {
    setShowPaymentConfirm(false);
    setPedidoParaPagar(null);
  };

  const handlePedidoActualizado = (esNuevo?: boolean) => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    setEditingPedido(null);
    setPaymentOnlyMode(false);
    if (esNuevo) {
      showToast('Pedido guardado con éxito', 'success');
    }
    void fetchPedidos();
  };

  const pedidosVisibles = pedidosSegunEstado.length;

  const limpiarFlagNuevo = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (!params.has('nuevo')) return;
    params.delete('nuevo');
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const handleCloseNewPedidoModal = useCallback(() => {
    setShowNewPedidoModal(false);
    limpiarFlagNuevo();
  }, [limpiarFlagNuevo]);

  const handleNewPedidoCreado = useCallback(
    (esNuevo?: boolean) => {
      if (readOnlyPedidos) {
        notifyReadOnly();
        return;
      }
      if (esNuevo) {
        showToast('Pedido guardado con exito', 'success');
      }
      setShowNewPedidoModal(false);
      limpiarFlagNuevo();
      void fetchPedidos();
    },
    [fetchPedidos, limpiarFlagNuevo, showToast, readOnlyPedidos, notifyReadOnly]
  );

  useEffect(() => {
    if (!readOnlyPedidos && searchParams.get('nuevo') === '1') {
      setShowNewPedidoModal(true);
    }
  }, [searchParams, readOnlyPedidos]);

  return (
    <>
      <div className="app-module module-pedidos max-w-screen-2xl mx-auto space-y-6">
        <header className="module-hero flex flex-wrap items-center justify-between gap-3">
          <div>
            {isTiendaVirtual && (
              <Link
                href="/tienda-virtual-config"
                className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <Store className="h-3.5 w-3.5" />
                Volver a Tienda virtual
              </Link>
            )}
            <div className="flex items-center gap-2">
              <Sandwich className="h-5 w-5 text-brand dark:text-dark-accent" />
              <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 sm:text-xl">Sanguchitos</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-dark-text-secondary w-4 h-4" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Buscar ID o cliente..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field pl-10 pr-10 !h-10"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(true)}
              className="btn-secondary btn-sm inline-flex h-10 items-center gap-2"
            >
              <Filter className="h-4 w-4" />
              Filtros
              {appliedFiltersCount > 0 && (
                <span className="rounded-full bg-brand/10 px-2 text-xs font-semibold text-brand-dark dark:text-white">
                  {appliedFiltersCount}
                </span>
              )}
            </button>
            {!readOnlyPedidos && (
              <button
                type="button"
                onClick={() => setShowNewPedidoModal(true)}
                className="btn-primary btn-sm inline-flex h-10 items-center gap-2"
              >
                <PlusCircle className="h-4 w-4" />
                Nuevo Pedido
              </button>
            )}
          </div>
        </header>

        <PedidosSubnav />

        {(cobrosOnline.visible || vista === 'cobros') && (
          <div className="module-subnav flex flex-wrap" role="tablist" aria-label="Vista de Sanguchitos">
            {[
              { id: 'pedidos' as const, label: 'Pedidos', badge: 0 },
              { id: 'cobros' as const, label: 'Cobros', badge: cobrosOnline.pendientes },
            ].map((t) => {
              const activa = vista === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  onClick={() => {
                    setVista(t.id);
                    if (t.id === 'cobros') cobrosOnline.recargar();
                  }}
                  className={`module-tab inline-flex items-center gap-1.5 ${activa ? 'module-tab-active' : ''}`}
                >
                  {t.label}
                  {t.badge > 0 && (
                    <span
                      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                        activa ? 'bg-white text-brand' : 'bg-brand text-white'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {vista === 'cobros' ? (
          <SanguchitosCobros
            ordenes={cobrosOnline.ordenes}
            pagos={cobrosOnline.pagos}
            cargandoPagos={cobrosOnline.cargando}
            errorPagos={cobrosOnline.error}
            onRecargar={cobrosOnline.recargar}
            aliasTransferencia={cobrosOnline.aliasTransferencia}
            onCopiado={(mensaje, tipo) => showToast(mensaje, tipo)}
          />
        ) : (
        <>
        <CupoProduccionPanel />
        <div className="grid gap-3 md:grid-cols-3">
          <div className="module-kpi">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pedidos hoy</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatNumber(pedidosHoyCount)}</p>
          </div>
          <div className="module-kpi">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">En cocina</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatNumber(pedidosPendientesPrep)}</p>
          </div>
          <div className="module-kpi">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Ingresos hoy</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCurrency(ingresosHoy)}</p>
          </div>
        </div>

        <div className="card">


          {/* Contador de resultados */}
          {searchTerm.trim() && (
            <div className="mb-4 text-sm text-zinc-500 dark:text-dark-text-secondary">
              <span className="font-semibold">{formatNumber(filteredPedidos.length)}</span> resultado{filteredPedidos.length !== 1 ? 's' : ''} encontrado{filteredPedidos.length !== 1 ? 's' : ''}
            </div>
          )}
          <div className="mt-4 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/50 p-3 dark:border-zinc-700 dark:bg-zinc-800/50">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium text-zinc-500 dark:text-dark-text-secondary">
                  Agenda
                </span>
                {quickDatePresets.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={preset.action}
                    className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${preset.className}`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-900">
                  <ArrowUpDown className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
                  <select
                    value={ordenamiento}
                    onChange={(e) =>
                      setOrdenamiento(e.target.value as 'reciente' | 'fecha' | 'hora' | 'monto' | 'apellido')
                    }
                    className="bg-transparent text-sm font-medium text-zinc-700 focus:outline-none dark:text-zinc-200"
                  >
                    <option value="reciente">Pedidos recientes</option>
                    <option value="fecha">Fecha de retiro</option>
                    <option value="hora">Hora de retiro</option>
                    <option value="monto">Monto (mayor a menor)</option>
                    <option value="apellido">Apellido cliente</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters(true)}
                  className="btn-secondary btn-sm flex items-center gap-2"
                >
                  <Filter className="h-4 w-4" />
                  <span className="hidden sm:inline">Panel</span>
                  {appliedFiltersCount > 0 && (
                    <span className="rounded-full bg-white/60 px-2 text-xs text-brand-dark dark:bg-white/20 dark:text-white">
                      {appliedFiltersCount}
                    </span>
                  )}
                </button>
                {appliedFiltersCount > 0 && (
                  <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-semibold text-brand-dark dark:bg-brand/20 dark:text-white">
                    {appliedFiltersCount} filtro{appliedFiltersCount !== 1 ? 's' : ''} aplicados
                  </span>
                )}
              </div>
            </div>
            {appliedFiltersCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {appliedFilters.map((chip) => {
                  const Icon = chip.icon;
                  return (
                    <span
                      key={chip.key}
                      className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-1 text-sm font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <Icon className="h-3.5 w-3.5 text-brand" />
                      <span>
                        <span className="font-semibold">{chip.label}:</span> {chip.value}
                      </span>
                      <button
                        type="button"
                        onClick={chip.onClear}
                        className="btn-icon btn-icon-sm btn-icon-ghost text-brand-dark dark:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={handleClearToolbarFilters}
                  className="text-sm font-semibold text-brand underline-offset-4 transition hover:text-brand-dark hover:underline dark:text-white"
                >
                  Limpiar todo
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 mb-3 flex flex-wrap gap-2">
            {estadoChips.map((chip) => {
              const isActive = chip.value === activeEstado;
              return (
                <button
                  type="button"
                  key={chip.value}
                  onClick={() => setActiveEstado(chip.value)}
                  className={`module-tab flex items-center gap-2 ${isActive ? 'module-tab-active' : ''}`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-medium tabular-nums ${isActive ? 'bg-white/25 text-white dark:bg-zinc-950/20 dark:text-zinc-950' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                  >
                    {formatNumber(chip.count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="card mb-6">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 mb-3">Resumen</h2>
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
              {[...Array(7)].map((_, index) => (
                <SkeletonLoader key={`resumen-pedidos-${index}`} type="metric" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
              <div className="text-center">
                <p className="text-xl font-bold text-zinc-900 dark:text-white">{formatNumber(filteredPedidos.length)}</p>
                <p className="text-zinc-500 text-xs mt-0.5">Pedidos</p>
              </div>
              <div className="text-center">
                <p className="text-xl font-bold text-zinc-900 dark:text-white">{totales.totalSandwiches}</p>
                <p className="text-zinc-500 text-xs mt-0.5">Sandwiches</p>
              </div>
              <div className="text-center" title="Suma de precio_total de todos los pedidos">
                <p className="text-xl font-bold text-zinc-900 dark:text-white">{formatCurrency(totales.valorTotalPedidos)}</p>
                <p className="text-zinc-500 text-xs mt-0.5">Valor total</p>
              </div>
              <div className="text-center" title="Señas + saldos pagados">
                <p className="text-xl font-bold text-emerald-600">
                  {formatCurrency(totales.cobradoTotal)}
                </p>
                <p className="text-zinc-500 text-xs mt-0.5">Cobrado</p>
              </div>
              <div className="text-center" title="Total de señas recibidas">
                <p className="text-xl font-bold text-zinc-900 dark:text-white">{formatCurrency(totales.senas)}</p>
                <p className="text-zinc-500 text-xs mt-0.5">Señas</p>
              </div>
              <div className="text-center" title="Saldo cobrado (total - seña) en pedidos con saldo pagado">
                <p className="text-xl font-bold text-green-600">
                  {formatCurrency(totales.saldosPagados)}
                </p>
                <p className="text-zinc-500 text-xs mt-0.5">Saldos pagados</p>
              </div>
              <div className="text-center" title="Saldo pendiente (total - seña) en pedidos sin saldo pagado">
                <p className="text-xl font-bold text-red-600">
                  {formatCurrency(totales.saldosPendientes)}
                </p>
                <p className="text-zinc-500 text-xs mt-0.5">Saldos pend.</p>
              </div>
            </div>
          )}
        </div>

        <div className="min-h-[420px]">
          {loading ? (
            <div className="space-y-4">
              <SkeletonLoader type="list" />
            </div>
          ) : pedidosVisibles === 0 ? (
            <div className="card text-center py-12">
              <p className="text-xl text-brand-dark dark:text-brand-tint">
                {activeEstado === 'todos'
                  ? 'No se encontraron pedidos con los filtros actuales.'
                  : `No hay pedidos en el estado "${formatEstadoLabel(activeEstado)}".`}
              </p>
            </div>
          ) : (
            <div className="space-y-10">
              {estadoSections.map((section) => (
                <section key={section.key} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-zinc-900 dark:text-dark-text">
                    <div className="flex items-center gap-2">
                      <Tag className="w-5 h-5 text-brand" />
                      <h2 className="text-2xl font-semibold">{section.label}</h2>
                    </div>
                    <span className="text-sm text-zinc-500 dark:text-dark-text-secondary">
                      {formatNumber(section.pedidos.length)}{' '}
                      {section.pedidos.length === 1 ? 'pedido' : 'pedidos'}
                    </span>
                  </div>

                  <div className="space-y-4">
                    {section.pedidos.map((pedido) => {
                      const telefonoLimpio = pedido.cliente?.telefono
                        ? pedido.cliente.telefono.replace(/\D/g, '')
                        : '';
                      // La URL de wa.me la arma `WhatsappButton`; acá sólo
                      // interesa saber si hay teléfono para mostrarlo o no.
                      const tieneTelefono = Boolean(telefonoLimpio);
                      const estadoNormalizado = normalizeEstado(pedido.estado_pedido);
                      const estaPendienteCocina = estadoNormalizado === 'pendiente de cocina';
                      const estaEnPreparacion = estadoNormalizado === 'en preparacion';
                      const estaListo = estadoNormalizado === 'listo para entregar';
                      const estaEntregado = estadoNormalizado === 'entregado';
                      const estaCancelado = estadoNormalizado === 'cancelado';
                      const estaPagadoTotalmente = pedido.estado_pago === 'Pagado totalmente';
                      const estaSeleccionable = estaPendienteCocina || estaEnPreparacion || estaListo;
                      // Solo puede estar en espera si está pagado totalmente y NO está entregado ni cancelado
                      const puedeEstarEnEspera = estaPagadoTotalmente && !estaEntregado && !estaCancelado;
                      const entregadoEnProgreso = pedidoEntregadoEnProgreso === pedido.id;
                      const reversionEnProgreso = pedidoReversionEnProgreso === pedido.id;
                      const puedeRevertirEntrega = (isAdmin || isDeveloper) && estaEntregado;
                      const dynamicAction = (() => {
                        if (estaListo) {
                          const enProgreso = entregadoEnProgreso;
                          return {
                            label: enProgreso ? 'Entregando...' : 'Entregar pedido',
                            icon: CheckCircle,
                            action: () => handleMarcarEntregado(pedido),
                            disabled: enProgreso,
                            className: enProgreso
                              ? 'bg-green-300 text-white cursor-wait'
                              : 'bg-green-600 text-white hover:bg-green-700',
                          };
                        }

                        if (estaEntregado) {
                          return {
                            label: 'Ver comanda',
                            icon: FileText,
                            action: () => handleVerPdf(pedido),
                            disabled: false,
                            className: 'bg-zinc-500 text-white hover:bg-zinc-600',
                          };
                        }

                        // Si no está pendiente de cocina, significa que ya fue impreso → mostrar Ver PDF
                        if (!estaPendienteCocina) {
                          return {
                            label: 'Ver comanda',
                            icon: FileText,
                            action: () => handleVerPdf(pedido),
                            disabled: false,
                            className: 'bg-zinc-500 text-white hover:bg-zinc-600',
                          };
                        }

                        // Si está pendiente de cocina, no mostrar ningún botón de acción
                        return {
                          label: '',
                          icon: ClipboardCheck,
                          action: undefined,
                          disabled: true,
                          className: 'hidden',
                        };
                      })();

                      const isSelected = estaSeleccionable && selectedPedidos.includes(pedido.id);
                      const tieneSaldoPendiente =
                        !pedido.saldo_restante_pagado &&
                        (Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0)) > 0;
                      const saldoPendiente = Math.max(
                        0,
                        Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0)
                      );
                      const saldoPagado = Boolean(pedido.saldo_restante_pagado) || saldoPendiente <= 0;
                      const totalSandwiches =
                        pedido.sandwiches?.reduce(
                          (acc, sandwich) => acc + Number(sandwich.cantidad ?? 0),
                          0
                        ) ?? 0;
                      return (
                        <div
                          key={pedido.id}
                          className={`card-raise rounded-md border bg-white p-4 sm:p-5 dark:bg-zinc-900 ${isSelected ? 'border-brand/50 ring-1 ring-brand/30' : 'border-zinc-200 dark:border-zinc-800'
                            }`}
                        >
                          <div className="flex flex-col gap-3">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                              <div className="flex flex-1 items-start gap-3">
                                {estaSeleccionable ? (
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={(e) => togglePedidoSeleccion(pedido.id, e.target.checked)}
                                    className="mt-1 h-5 w-5 rounded-full border-2 border-brand/40 text-brand accent-brand focus:ring-brand"
                                  />
                                ) : !readOnlyPedidos ? (
                                  <span className="mt-1 h-5 w-5" aria-hidden="true" />
                                ) : null}
                                <div className="space-y-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50 sm:text-2xl">
                                      {pedido.cliente?.apellido_nombre || 'Cliente desconocido'}
                                    </h3>
                                    <span className="rounded-md bg-zinc-100 px-2.5 py-1 font-mono text-sm font-medium tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                                      {getCodigoDisplay(pedido, 'Sin código')}
                                    </span>
                                    {pedido.cliente?.telefono && (
                                      <span className="text-sm tabular-nums text-zinc-500 dark:text-zinc-400">
                                        {pedido.cliente.telefono}
                                      </span>
                                    )}
                                    {pedido.observaciones && (
                                      <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2.5 py-1 text-sm font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                                        <FileText className="h-3.5 w-3.5" />
                                        {pedido.observaciones}
                                      </span>
                                    )}
                                    {pedido.en_espera && (
                                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                        En espera
                                      </span>
                                    )}
                                    {pedido.en_salon && !estaEntregado && (
                                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                                        <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                                        En salón
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500 dark:text-dark-text-secondary">
                                    <span className="inline-flex items-center gap-1 font-semibold">
                                      <Tag className="h-4 w-4 text-brand" />
                                      Tomó: {pedido.empleado_toma_pedido?.nombre ?? 'Sin registrar'}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="h-4 w-4 text-brand" />
                                      Entrega {formatDate(pedido.fecha_retiro)} | {formatTime(pedido.hora_retiro)}
                                    </span >
                                    {
                                      pedido.empleado_entrega_pedido && (
                                        <span className="inline-flex items-center gap-1">
                                          <CheckCircle className="h-4 w-4 text-emerald-500" />
                                          Entregó: {pedido.empleado_entrega_pedido.nombre}
                                        </span>
                                      )
                                    }
                                  </div >
                                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${getEstadoBadgeClass(
                                        pedido.estado_pedido
                                      )}`}
                                    >
                                      {getEstadoIcon(pedido.estado_pedido)}
                                      {formatEstadoLabel(estadoNormalizado, pedido.estado_pedido)}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${pedido.estado_pago === 'Pagado totalmente'
                                        ? 'bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300'
                                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                        }`}
                                    >
                                      <DollarSign className="h-3.5 w-3.5" />
                                      {pedido.estado_pago}
                                    </span>
                                  </div>
                                </div >
                              </div >
                              <div className="flex flex-col items-end gap-3">
                                <div className="flex items-center gap-2">
                                  {!readOnlyPedidos && (
                                    <button
                                      type="button"
                                      onClick={() => handleEditarPedido(pedido)}
                                      disabled={estaEntregado}
                                      className={`btn-icon btn-icon-sm btn-icon-ghost ${estaEntregado
                                        ? 'cursor-not-allowed opacity-40'
                                        : ''
                                        }`}
                                      title="Editar pedido"
                                      aria-label="Editar pedido"
                                    >
                                      <Edit className="h-4 w-4" />
                                    </button>
                                  )}
                                  {!readOnlyPedidos && isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(pedido.id)}
                                      className="btn-icon btn-icon-sm btn-icon-danger"
                                      title="Eliminar pedido"
                                      aria-label="Eliminar pedido"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                                {!readOnlyPedidos && tieneTelefono ? (
                                  <WhatsappButton
                                    telefono={pedido.cliente?.telefono}
                                    mensaje={generarMensajeWhatsApp(pedido)}
                                  />
                                ) : (
                                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-red-500">
                                    <Phone className="h-4 w-4" />
                                    Sin teléfono
                                  </span>
                                )}
                              </div>
                            </div >

                            <div className="grid gap-3 lg:grid-cols-[1.2fr_0.8fr]">
                              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/30">
                                <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                  <span>Detalle</span>
                                  <span className="tabular-nums">{totalSandwiches} {totalSandwiches === 1 ? 'unidad' : 'unidades'}</span>
                                </div>
                                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                                  {pedido.sandwiches?.length ? (
                                    pedido.sandwiches.map((sandwich) => (
                                      <div
                                        key={sandwich.id}
                                        className="flex items-center justify-between py-1.5 text-sm"
                                      >
                                        <span className="font-medium text-zinc-700 dark:text-zinc-200">
                                          <span className="tabular-nums">{sandwich.cantidad}x</span> {sandwich.variedad ?? 'Sandwich'}
                                        </span>
                                        {sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' && (
                                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                                            Pan {sandwich.tipo_pan}
                                          </span>
                                        )}
                                      </div>
                                    ))
                                  ) : (
                                    <p className="text-sm text-zinc-500 dark:text-zinc-400">Sin ítems cargados.</p>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-col">
                                <div className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
                                  <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                                    Pagos
                                  </h4>
                                  <div className="mt-3 space-y-2 text-sm text-zinc-700 dark:text-zinc-200">
                                    <div className="flex items-center justify-between">
                                      <span>Total</span>
                                      <span className="font-semibold">
                                        {formatCurrency(Number(pedido.precio_total ?? 0))}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span>
                                        Seña {pedido.medio_pago_sena ? `(${pedido.medio_pago_sena})` : ''}
                                      </span>
                                      <span className="font-semibold text-brand">
                                        {formatCurrency(Number(pedido.sena ?? 0))}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span>Saldo</span>
                                      <span
                                        className={`font-semibold ${saldoPagado ? 'text-emerald-600' : 'text-red-600'
                                          }`}
                                      >
                                        {formatCurrency(saldoPendiente)}
                                      </span>
                                    </div>
                                    {pedido.medio_pago_saldo && (
                                      <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                                        Medio saldo: {pedido.medio_pago_saldo}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2 border-t border-brand/10 pt-3">
                              {!readOnlyPedidos && pedido.estado_pago !== 'Pagado totalmente' && (
                                <button
                                  type="button"
                                  onClick={() => handleSolicitarPagoSaldo(pedido)}
                                  className="btn-warning btn-sm inline-flex items-center gap-2"
                                  title="Completar pago del saldo pendiente"
                                >
                                  <DollarSign className="h-4 w-4" />
                                  Completar pago
                                </button>
                              )}
                              {!readOnlyPedidos && puedeEstarEnEspera && !pedido.en_espera && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleEspera(pedido)}
                                  className="btn-warning btn-sm inline-flex items-center gap-2 border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-200 dark:hover:bg-amber-900/40"
                                  title="Cliente llegó antes - Marcar en espera"
                                >
                                  <Timer className="h-4 w-4" />
                                  Poner en espera
                                </button>
                              )}
                              {!readOnlyPedidos && dynamicAction.action && dynamicAction.label && dynamicAction.label !== 'Ver comanda' && (
                                <button
                                  type="button"
                                  onClick={() => dynamicAction.action?.()}
                                  disabled={dynamicAction.disabled}
                                  className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${dynamicAction.disabled ? 'cursor-not-allowed opacity-60' : ''
                                    } ${dynamicAction.className}`}
                                >
                                  <dynamicAction.icon className="h-4 w-4" />
                                  {dynamicAction.label}
                                </button>
                              )}
                              {!readOnlyPedidos && puedeRevertirEntrega && (
                                <button
                                  type="button"
                                  onClick={() => handleRevertirEntrega(pedido)}
                                  disabled={reversionEnProgreso}
                                  className={`btn-warning btn-sm inline-flex items-center gap-2 ${reversionEnProgreso ? 'cursor-not-allowed opacity-60' : ''
                                    }`}
                                >
                                  <ArrowUpDown className="h-4 w-4" />
                                  {reversionEnProgreso ? 'Revirtiendo...' : 'Revertir entrega'}
                                </button>
                              )}
                              {!estaPendienteCocina && (
                                <button
                                  type="button"
                                  onClick={() => handleVerPdf(pedido)}
                                  className="btn-secondary btn-sm inline-flex items-center gap-2"
                                >
                                  <FileText className="h-4 w-4" />
                                  Ver comanda
                                </button>
                              )}
                            </div>
                          </div >
                        </div >
                      );

                    })}
                  </div >
                </section >
              ))}
            </div >
          )}
        </div >
        </>
        )}

        {!readOnlyPedidos && editingPedido && (
          <ModalPortal>
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 px-4 py-6 overflow-y-auto">
              <div className="w-full max-w-4xl max-h-[95vh] my-auto overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-lg border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                    {paymentOnlyMode ? 'Completar pago del pedido' : 'Editar pedido'}
                  </h2>
                  <button onClick={handleCloseModal} className="btn-icon btn-icon-sm btn-icon-ghost">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-4 sm:p-6">
                  <PedidoForm
                    key={editingPedido.id}
                    pedido={editingPedido}
                    onSuccess={handlePedidoActualizado}
                    onCancel={handleCloseModal}
                    paymentOnly={paymentOnlyMode}
                  />
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {!readOnlyPedidos && showNewPedidoModal && (
          <ModalPortal>
            <div className="fixed inset-0 z-[100000] overflow-y-auto bg-black/55 p-2 backdrop-blur-[2px] sm:p-4">
              <div className="mx-auto my-2 flex w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900 sm:my-4">
                <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-900 sm:px-4 sm:py-3">
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Formulario de nuevo pedido</h2>
                  <button
                    type="button"
                    onClick={handleCloseNewPedidoModal}
                    className="btn-icon btn-icon-sm btn-icon-ghost"
                    aria-label="Cerrar formulario"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="max-h-[calc(100vh-7rem)] overflow-y-auto px-3 py-3 sm:max-h-[calc(100vh-8rem)] sm:px-4 sm:py-4">
                  <PedidoForm
                    key={`nuevo-pedido-${showNewPedidoModal ? 'open' : 'closed'}`}
                    pedido={null}
                    onSuccess={handleNewPedidoCreado}
                    onCancel={handleCloseNewPedidoModal}
                  />
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {
          !readOnlyPedidos && showPaymentConfirm && pedidoParaPagar && (
            <ModalPortal>
              <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 px-4 overflow-y-auto">
                <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card my-auto">
                  <h3 className="mb-3 text-xl font-bold text-amber-600 dark:text-amber-500">
                    Confirmar pago de saldo
                  </h3>
                  <div className="mb-6 space-y-3">
                    <p className="text-sm text-zinc-600 dark:text-dark-text-secondary">
                      <span className="font-semibold">Cliente:</span>{' '}
                      {pedidoParaPagar.cliente?.apellido_nombre || 'Desconocido'}
                    </p>
                    <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800">
                      <div className="mb-2 flex justify-between text-sm">
                        <span className="text-zinc-600 dark:text-zinc-400">Total del pedido:</span>
                        <span className="font-semibold">{formatCurrency(Number(pedidoParaPagar.precio_total ?? 0))}</span>
                      </div>
                      <div className="mb-2 flex justify-between text-sm">
                        <span className="text-zinc-600 dark:text-zinc-400">Seña pagada:</span>
                        <span className="font-semibold text-green-600">
                          -{formatCurrency(Number(pedidoParaPagar.sena ?? 0))}
                        </span>
                      </div>
                      <div className="border-t border-zinc-300 pt-2 dark:border-zinc-600">
                        <div className="flex justify-between">
                          <span className="font-bold text-amber-700 dark:text-amber-500">Saldo a pagar:</span>
                          <span className="text-xl font-bold text-amber-700 dark:text-amber-500">
                            {formatCurrency(
                              Math.max(0, Number(pedidoParaPagar.precio_total ?? 0) - Number(pedidoParaPagar.sena ?? 0))
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                    <p className="text-sm text-zinc-600 dark:text-dark-text-secondary">
                      ¿Deseas registrar el pago de este saldo?
                    </p>
                  </div>
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={handleCancelarPago}
                      className="btn-secondary"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmarPago}
                      className="btn-warning"
                    >
                      Registrar pago
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )
        }

        {
          !readOnlyPedidos && showDeleteConfirm && (
            <ModalPortal>
              <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 px-4 overflow-y-auto">
                <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card my-auto">
                  <h3 className="mb-3 text-xl font-bold text-zinc-900 dark:text-white">Eliminar pedido</h3>
                  <p className="mb-6 text-sm text-zinc-600 dark:text-dark-text-secondary">
                    ¿Estás seguro de que querés eliminar este pedido? Esta acción no se puede deshacer.
                  </p>
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeletingPedidoId(null);
                      }}
                      className="btn-secondary"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={confirmDelete}
                      className="btn-danger"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )
        }

        {
          !readOnlyPedidos && showRevertConfirm && pedidoParaRevertir && (
            <ModalPortal>
              <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 px-4 overflow-y-auto">
                <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-dark-card my-auto">
                  <h3 className="mb-3 text-xl font-bold text-zinc-900 dark:text-white">
                    Revertir entrega
                  </h3>
                  <p className="mb-6 text-sm text-zinc-600 dark:text-dark-text-secondary">
                    Estas por revertir la entrega del pedido{' '}
                    <span className="font-semibold">
                      {getCodigoDisplay(pedidoParaRevertir, 'Sin codigo')}
                    </span>
                    . El estado volvera a "Listo para entregar".
                  </p>
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowRevertConfirm(false);
                        setPedidoParaRevertir(null);
                      }}
                      className="btn-secondary"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={confirmRevertirEntrega}
                      className="btn-warning"
                    >
                      Revertir
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )
        }

        {
          showFilters && (
            <ModalPortal>
              <div
                className="fixed inset-0 z-[10000] flex justify-end bg-black/30 backdrop-blur-sm"
                onClick={() => setShowFilters(false)}
              >
                <div
                  className="flex h-full w-full max-w-md flex-col bg-white shadow-xl dark:bg-dark-card"
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-brand/10 px-5 py-4 dark:border-dark-border">
                    <div>
                      <h3 className="text-xl font-semibold text-zinc-900 dark:text-white">
                        Filtros
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFilters(false)}
                      className="btn-icon btn-icon-ghost"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                    <div>
                      <label className="label-field">Medio de pago</label>
                      <select
                        value={medioPagoFiltro}
                        onChange={(e) => setMedioPagoFiltro(e.target.value)}
                        className="input-field"
                      >
                        <option value="">Todos</option>
                        {MEDIOS_PAGO.map((medio) => (
                          <option key={medio} value={medio}>
                            {medio}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label-field">Estado de pago</label>
                      <select
                        value={estadoPagoFiltro}
                        onChange={(e) => setEstadoPagoFiltro(e.target.value)}
                        className="input-field"
                      >
                        <option value="">Todos</option>
                        <option value="Señado">Señados</option>
                        <option value="Pagado totalmente">Pagados completamente</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="label-field">Fecha desde</label>
                        <input
                          type="date"
                          value={fechaDesde}
                          onChange={(e) => setFechaDesde(e.target.value)}
                          className="input-field"
                        />
                      </div>
                      <div>
                        <label className="label-field">Fecha hasta</label>
                        <input
                          type="date"
                          value={fechaHasta}
                          onChange={(e) => setFechaHasta(e.target.value)}
                          className="input-field"
                        />
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-zinc-800 dark:text-white">Atajos rapidos</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {quickDatePresets.map((preset) => (
                          <button
                            key={`drawer-${preset.key}`}
                            type="button"
                            onClick={preset.action}
                            className={`rounded-lg px-5 py-3 text-base font-semibold transition-colors duration-150 ${preset.className}`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 border-t border-brand/10 px-5 py-4 dark:border-dark-border">
                    <button
                      type="button"
                      onClick={handleResetFilterFields}
                      className="btn-secondary btn-sm"
                    >
                      Limpiar filtros
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFilters(false)}
                      className="btn-primary btn-sm"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )
        }

        <ToastContainer />
      </div >

      {/* Botón flotante de imprimir comanda */}
      {
        !readOnlyPedidos && !loading && selectedPedidos.length > 0 && (
          <ModalPortal>
            <div className="fixed left-4 sm:left-6 bottom-24 sm:bottom-14 lg:bottom-10 z-[10000] flex flex-col gap-2">
              <button
                type="button"
                onClick={handleAgregarSalon}
                disabled={agregandoSalon || pedidosElegiblesSalon.length === 0}
                className="flex items-center gap-2 rounded-md bg-zinc-900 px-5 py-3 font-medium text-white shadow-lg transition-colors duration-150 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                title="Agregar pedidos seleccionados a salón"
              >
                <Timer className="h-5 w-5" />
                <span className="whitespace-nowrap">
                  {agregandoSalon
                    ? 'Agregando...'
                    : `Agregar a salón (${formatNumber(selectedPedidos.length)})`}
                </span>
              </button>
              {pedidosElegiblesComanda.length > 0 && (
                <button
                  type="button"
                  onClick={handleImprimirComanda}
                  disabled={imprimiendoComandas}
                  className="flex items-center gap-2 rounded-md bg-brand px-5 py-3 font-medium text-white shadow-lg transition-colors duration-150 hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60 dark:text-zinc-950"
                  title="Imprimir comanda de pedidos seleccionados"
                >
                  <Printer className="w-5 h-5" />
                  <span className="whitespace-nowrap">
                    {imprimiendoComandas
                      ? 'Procesando...'
                      : `Imprimir comanda (${formatNumber(pedidosElegiblesComanda.length)})`}
                  </span>
                </button>
              )}
            </div>
          </ModalPortal>
        )
      }
    </>
  );
}



