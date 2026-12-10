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
  Filter,
  Printer,
  Search,
  Timer,
  X,
  PlusCircle,
  DollarSign,
  Sandwich,
  Store,
  ArrowUpDown,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { normalizeHoraRetiro } from '@/lib/pedidos/turnos';
import { filtrarPedidos, podarSeleccion } from '@/lib/pedidos/listaPedidos';
import { formatearFechaAR } from '@/lib/fechas';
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
import { usePedidosLista } from './components/usePedidosLista';
import PedidoCard, { PedidoCardSkeleton } from './components/PedidoCard';
import {
  SIN_ESTADO_KEY,
  formatEstadoLabel,
  getCodigoDisplay,
} from './components/pedidoPresentacion';
import ModalPortal from '@/components/ModalPortal';

/** Pedidos que se pintan de entrada y que se suman al llegar al final de la lista. */
const PEDIDOS_POR_TANDA_VISIBLE = 50;

const MEDIOS_PAGO = ['Tarjeta de débito', 'Tarjeta de crédito', 'Transferencia', 'QR', 'Efectivo'];

const ESTADO_ORDER = [
  'pendiente de cocina',
  'senado',
  'en preparacion',
  'listo para entregar',
  'entregado',
  'cancelado',
];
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
  const [activeEstado, setActiveEstado] = useState<string>('todos');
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
  const mostrarErrorLista = useCallback((mensaje: string) => showToast(mensaje, 'error'), [showToast]);
  const lista = usePedidosLista({ onError: mostrarErrorLista });
  const {
    pedidos,
    loading,
    recargar,
    refrescarPedidos,
    quitarPedido,
    aplicarCambioOptimista,
    verAnteriores,
    asegurarDesde,
    buscarEnHistorial,
  } = lista;
  const [limiteVisible, setLimiteVisible] = useState(PEDIDOS_POR_TANDA_VISIBLE);
  const [historialBuscado, setHistorialBuscado] = useState('');
  const sentinelaRef = useRef<HTMLDivElement>(null);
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
        className: 'module-tab',
      },
      {
        key: 'manana',
        label: 'Mañana',
        action: applyTomorrowFilter,
        className: 'module-tab',
      },
      {
        key: 'semana',
        label: 'Semana',
        action: applyWeekFilter,
        className: 'module-tab',
      },
    ],
    [applyTodayFilter, applyTomorrowFilter, applyWeekFilter, clearDateFilters]
  );

  useLockBodyScroll(Boolean(editingPedido));

  // La carga, el tiempo real y el respaldo de 60 s viven en `usePedidosLista`.
  // Acá solo se poda la selección cuando la lista cambia (antes corría tras cada fetch).
  useEffect(() => {
    setSelectedPedidos((prev) => podarSeleccion(prev, pedidos));
  }, [pedidos]);

  // Si el filtro "desde" pide días anteriores a lo cargado, se traen del servidor.
  // Con una pausa corta para no consultar mientras se tipea la fecha.
  useEffect(() => {
    if (!fechaDesde) return;
    const espera = setTimeout(() => {
      void asegurarDesde(fechaDesde);
    }, 500);
    return () => clearTimeout(espera);
  }, [fechaDesde, asegurarDesde]);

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


  const filteredPedidos = useMemo(
    () =>
      filtrarPedidos(
        pedidos,
        {
          termino: searchTerm,
          medioPago: medioPagoFiltro,
          estadoPago: estadoPagoFiltro,
          fechaDesde,
          fechaHasta,
        },
        (pedido) => getCodigoDisplay(pedido)
      ),
    [fechaDesde, fechaHasta, medioPagoFiltro, estadoPagoFiltro, pedidos, searchTerm]
  );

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

      const cambios = {
        estado_pedido: 'Entregado',
        empleado_entrega_pedido_id: employeeId,
        en_espera: false,
        en_salon: false,
      } as const;
      // Optimista: la tarjeta pasa a "Entregado" en el acto; si el guardado
      // falla, vuelve a como estaba y se avisa.
      const deshacer = aplicarCambioOptimista(pedido, {
        ...cambios,
        empleado_entrega_pedido: employeeId
          ? { id: employeeId, nombre: userName || 'Empleado', usuario: '' }
          : pedido.empleado_entrega_pedido ?? null,
      });

      try {
        setPedidoEntregadoEnProgreso(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update(cambios)
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = getCodigoDisplay(pedido, 'Sin código');
        const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
        showToast(`Pedido ${codigoPedido} (${nombreCliente}) entregado por ${userName || 'empleado'}.`, 'success');
        await refrescarPedidos([pedido.id]);
        if (estabaEnEspera) {
          emitListaEsperaRefresh();
        }
      } catch (err) {
        console.error('Error actualizando pedido:', err);
        deshacer();
        showToast('No pudimos marcar el pedido como entregado. Volvió a "Listo para entregar".', 'error');
      } finally {
        setPedidoEntregadoEnProgreso(null);
      }
    },
    [refrescarPedidos, aplicarCambioOptimista, showToast, employeeId, userName, readOnlyPedidos, notifyReadOnly]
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
    const pedido = pedidoParaRevertir;
    const cambios = {
      estado_pedido: 'Listo para entregar',
      empleado_entrega_pedido_id: null,
      en_espera: false,
      en_salon: false,
    } as const;
    // Optimista: se cierra la confirmación y la tarjeta vuelve a "Listo para
    // entregar" en el acto; si el guardado falla, se deshace y se avisa.
    setShowRevertConfirm(false);
    setPedidoParaRevertir(null);
    const deshacer = aplicarCambioOptimista(pedido, { ...cambios, empleado_entrega_pedido: null });

    try {
      setPedidoReversionEnProgreso(pedido.id);
      const { error } = await (supabase as any)
        .from('pedidos')
        .update(cambios)
        .eq('id', pedido.id);

      if (error) throw error;

      const codigoPedido = getCodigoDisplay(pedido, 'Sin codigo');
      showToast(`Entrega revertida para el pedido ${codigoPedido}.`, 'success');
      await refrescarPedidos([pedido.id]);
    } catch (err) {
      console.error('Error revirtiendo entrega:', err);
      deshacer();
      showToast('No pudimos revertir la entrega. El pedido sigue como entregado.', 'error');
    } finally {
      setPedidoReversionEnProgreso(null);
    }
  }, [refrescarPedidos, aplicarCambioOptimista, pedidoParaRevertir, showToast, readOnlyPedidos, notifyReadOnly]);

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
        await refrescarPedidos([pedido.id]);
        emitListaEsperaRefresh();
      } catch (err: any) {
        console.error('Error actualizando estado de espera:', err);
        const mensaje = err?.message || 'No pudimos actualizar el estado de espera.';
        showToast(mensaje, 'error');
      }
    },
    [refrescarPedidos, showToast, readOnlyPedidos, notifyReadOnly]
  );

  const handleDelete = useCallback((id: string) => {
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
  }, [readOnlyPedidos, notifyReadOnly, isAdmin, showToast]);

  const togglePedidoSeleccion = useCallback((pedidoId: string, checked: boolean) => {
    setSelectedPedidos((prev) => {
      if (checked) {
        if (prev.includes(pedidoId)) return prev;
        return [...prev, pedidoId];
      }
      return prev.filter((id) => id !== pedidoId);
    });
  }, []);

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
      await refrescarPedidos(ids);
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
      await refrescarPedidos(ids);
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

      quitarPedido(deletingPedidoId);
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

  const handleVerPdf = useCallback((pedido: Pedido) => {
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
  }, [showToast]);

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

  const handleSolicitarPagoSaldo = useCallback((pedido: Pedido) => {
    if (readOnlyPedidos) {
      notifyReadOnly();
      return;
    }
    setPedidoParaPagar(pedido);
    setShowPaymentConfirm(true);
  }, [readOnlyPedidos, notifyReadOnly]);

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
    const pedidoEditadoId = editingPedido?.id;
    setEditingPedido(null);
    setPaymentOnlyMode(false);
    if (esNuevo) {
      showToast('Pedido guardado con éxito', 'success');
    }
    if (pedidoEditadoId) {
      void refrescarPedidos([pedidoEditadoId]);
    } else {
      void recargar({ silent: true });
    }
  };

  const pedidosVisibles = pedidosSegunEstado.length;

  const selectedPedidosSet = useMemo(() => new Set(selectedPedidos), [selectedPedidos]);

  // Se pintan de a tandas: las primeras 50 (contando todas las secciones) y
  // otras 50 cada vez que el final de la lista entra en pantalla.
  const seccionesVisibles = useMemo(() => {
    let restantes = limiteVisible;
    const visibles: Array<(typeof estadoSections)[number] & { visibles: Pedido[] }> = [];
    for (const section of estadoSections) {
      if (restantes <= 0) break;
      visibles.push({ ...section, visibles: section.pedidos.slice(0, restantes) });
      restantes -= section.pedidos.length;
    }
    return visibles;
  }, [estadoSections, limiteVisible]);
  const hayMasParaMostrar = pedidosVisibles > limiteVisible;

  useEffect(() => {
    setLimiteVisible(PEDIDOS_POR_TANDA_VISIBLE);
  }, [searchTerm, medioPagoFiltro, estadoPagoFiltro, fechaDesde, fechaHasta, activeEstado, ordenamiento]);

  useEffect(() => {
    const sentinela = sentinelaRef.current;
    if (!sentinela || !hayMasParaMostrar) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setLimiteVisible((prev) => prev + PEDIDOS_POR_TANDA_VISIBLE);
        }
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(sentinela);
    return () => observer.disconnect();
  }, [hayMasParaMostrar, limiteVisible, loading, vista]);

  // Búsqueda: primero en lo cargado; sin resultados, se ofrece ir al historial.
  const terminoBusqueda = searchTerm.trim();
  const puedeBuscarEnHistorial =
    terminoBusqueda.length >= 2 && filteredPedidos.length === 0 && historialBuscado !== terminoBusqueda;
  const historialSinResultados =
    terminoBusqueda.length >= 2 && filteredPedidos.length === 0 && historialBuscado === terminoBusqueda;

  const handleBuscarEnHistorial = useCallback(async () => {
    const termino = searchTerm.trim();
    if (termino.length < 2) return;
    const encontrados = await buscarEnHistorial(termino);
    if (encontrados !== null) setHistorialBuscado(termino);
  }, [searchTerm, buscarEnHistorial]);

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
      void recargar({ silent: true });
    },
    [recargar, limpiarFlagNuevo, showToast, readOnlyPedidos, notifyReadOnly]
  );

  useEffect(() => {
    if (!readOnlyPedidos && searchParams.get('nuevo') === '1') {
      setShowNewPedidoModal(true);
    }
  }, [searchParams, readOnlyPedidos]);

  return (
    <>
      <div className="app-module module-pedidos max-w-screen-2xl mx-auto space-y-5">
        <header className="module-hero flex flex-wrap items-center justify-between gap-3">
          <div>
            {isTiendaVirtual && (
              <Link
                href="/tienda-virtual-config"
                className="btn-ghost btn-xs mb-2 inline-flex items-center gap-1.5"
              >
                <Store className="h-3.5 w-3.5" />
                Volver a Tienda virtual
              </Link>
            )}
            <div className="flex items-center gap-2">
              <Sandwich className="h-5 w-5 text-brand" aria-hidden="true" />
              <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">Sanguchitos</h1>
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

        {/* Secciones y vista (Pedidos / Cobros) en una sola fila para no apilar espacio. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
        <PedidosSubnav />

        {(cobrosOnline.visible || vista === 'cobros') && (
          <div className="module-subnav flex flex-wrap rounded-full bg-zinc-100/70 p-1 dark:bg-zinc-800/60" role="tablist" aria-label="Vista de Sanguchitos">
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
                      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums ${
                        activa ? 'bg-card text-(--selected-tab-fg)' : 'bg-(--badge-orange-bg) text-(--badge-orange-fg)'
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
        </div>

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
        {/* Resumen del día: tres tarjetas bajas, separadas. */}
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { etiqueta: 'Pedidos hoy', valor: formatNumber(pedidosHoyCount) },
            { etiqueta: 'En cocina', valor: formatNumber(pedidosPendientesPrep) },
            { etiqueta: 'Ingresos hoy', valor: formatCurrency(ingresosHoy) },
          ].map((kpi) => (
            <div
              key={kpi.etiqueta}
              className="card-raise flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl border border-card-border bg-card px-4 py-2.5 shadow-card"
            >
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{kpi.etiqueta}</p>
              <p className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{kpi.valor}</p>
            </div>
          ))}
        </div>

        <div className="card py-3!">
          {/* Contador de resultados */}
          {searchTerm.trim() && (
            <div className="mb-4 text-sm text-zinc-500 dark:text-dark-text-secondary">
              <span className="font-semibold">{formatNumber(filteredPedidos.length)}</span> resultado{filteredPedidos.length !== 1 ? 's' : ''} encontrado{filteredPedidos.length !== 1 ? 's' : ''}
            </div>
          )}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Agenda
                </span>
                {quickDatePresets.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={preset.action}
                    className={preset.className}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex h-9 items-center gap-2 rounded-full px-3 transition-colors hover:bg-(--hover-tab)">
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
                  className="btn-ghost btn-sm flex items-center gap-2"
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
                      className="flex items-center gap-2 rounded-full bg-zinc-100 py-1 pl-3 pr-1 text-sm font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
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

          <div className="mt-3 flex flex-wrap gap-1 border-t border-zinc-100 pt-3 dark:border-zinc-800">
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
                    className={`rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums ${isActive ? 'bg-card text-(--selected-tab-fg)' : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                  >
                    {formatNumber(chip.count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="card py-4!">
          <h2 className="mb-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50">Resumen</h2>
          {loading ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
              {[...Array(7)].map((_, index) => (
                <SkeletonLoader key={`resumen-pedidos-${index}`} type="metric" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
              <div className="text-center">
                <p className="text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatNumber(filteredPedidos.length)}</p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Pedidos</p>
              </div>
              <div className="text-center">
                <p className="text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{totales.totalSandwiches}</p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Sandwiches</p>
              </div>
              <div className="text-center" title="Suma de precio_total de todos los pedidos">
                <p className="text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCurrency(totales.valorTotalPedidos)}</p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Valor total</p>
              </div>
              <div className="text-center" title="Señas + saldos pagados">
                <p className="text-xl font-semibold tabular-nums text-green-700 dark:text-green-400">
                  {formatCurrency(totales.cobradoTotal)}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Cobrado</p>
              </div>
              <div className="text-center" title="Total de señas recibidas">
                <p className="text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{formatCurrency(totales.senas)}</p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Señas</p>
              </div>
              <div className="text-center" title="Saldo cobrado (total - seña) en pedidos con saldo pagado">
                <p className="text-xl font-semibold tabular-nums text-green-700 dark:text-green-400">
                  {formatCurrency(totales.saldosPagados)}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Saldos pagados</p>
              </div>
              <div className="text-center" title="Saldo pendiente (total - seña) en pedidos sin saldo pagado">
                <p className="text-xl font-semibold tabular-nums text-red-700 dark:text-red-300">
                  {formatCurrency(totales.saldosPendientes)}
                </p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Saldos pend.</p>
              </div>
            </div>
          )}
        </div>

        <div className="min-h-[420px]">
          {loading ? (
            <div className="space-y-4" aria-busy="true" aria-label="Cargando pedidos">
              {[0, 1, 2].map((indice) => (
                <PedidoCardSkeleton key={indice} />
              ))}
            </div>
          ) : pedidosVisibles === 0 ? (
            <div className="card text-center py-12">
              <p className="text-base text-zinc-600 dark:text-zinc-300">
                {activeEstado === 'todos'
                  ? 'No se encontraron pedidos con los filtros actuales.'
                  : `No hay pedidos en el estado "${formatEstadoLabel(activeEstado)}".`}
              </p>
              {puedeBuscarEnHistorial && (
                <button
                  type="button"
                  onClick={handleBuscarEnHistorial}
                  disabled={lista.buscandoHistorial}
                  className="btn-secondary btn-sm mt-4 inline-flex items-center gap-2 disabled:cursor-wait disabled:opacity-60"
                >
                  <Search className="h-4 w-4" />
                  {lista.buscandoHistorial ? 'Buscando...' : 'Buscar en todo el historial'}
                </button>
              )}
              {historialSinResultados && (
                <p className="mt-4 text-sm text-zinc-500 dark:text-dark-text-secondary">
                  Tampoco hay pedidos con ese dato en el historial.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-10">
              {seccionesVisibles.map((section) => (
                <section key={section.key} className="space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-3 text-zinc-900 dark:text-zinc-50">
                    <h2 className="text-lg font-semibold">{section.label}</h2>
                    <span className="text-sm tabular-nums text-zinc-500 dark:text-zinc-400">
                      {formatNumber(section.pedidos.length)}{' '}
                      {section.pedidos.length === 1 ? 'pedido' : 'pedidos'}
                    </span>
                  </div>

                  <div className="space-y-4">
                    {section.visibles.map((pedido) => (
                      <PedidoCard
                        key={pedido.id}
                        pedido={pedido}
                        seleccionado={selectedPedidosSet.has(pedido.id)}
                        entregadoEnProgreso={pedidoEntregadoEnProgreso === pedido.id}
                        reversionEnProgreso={pedidoReversionEnProgreso === pedido.id}
                        readOnlyPedidos={readOnlyPedidos}
                        isAdmin={isAdmin}
                        isDeveloper={isDeveloper}
                        togglePedidoSeleccion={togglePedidoSeleccion}
                        handleEditarPedido={handleEditarPedido}
                        handleDelete={handleDelete}
                        handleSolicitarPagoSaldo={handleSolicitarPagoSaldo}
                        handleToggleEspera={handleToggleEspera}
                        handleMarcarEntregado={handleMarcarEntregado}
                        handleRevertirEntrega={handleRevertirEntrega}
                        handleVerPdf={handleVerPdf}
                      />
                    ))}
                  </div >
                </section >
              ))}
              {hayMasParaMostrar && <div ref={sentinelaRef} aria-hidden="true" className="h-px" />}
            </div >
          )}
          {!loading && !hayMasParaMostrar && (
            <div className="mt-6 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => void verAnteriores()}
                disabled={lista.cargandoAnteriores}
                className="btn-secondary btn-sm inline-flex items-center gap-2 disabled:cursor-wait disabled:opacity-60"
              >
                <Clock className="h-4 w-4" />
                {lista.cargandoAnteriores ? 'Cargando...' : 'Ver anteriores'}
              </button>
              <p className="text-xs text-zinc-500 dark:text-dark-text-secondary">
                {lista.cargandoRango
                  ? 'Cargando pedidos de esas fechas...'
                  : `Pedidos con retiro desde el ${formatearFechaAR(lista.desdeCargado)}, más los que siguen abiertos.`}
              </p>
            </div>
          )}
        </div >
        </>
        )}

        {!readOnlyPedidos && editingPedido && (
          <ModalPortal>
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 px-4 py-6 overflow-y-auto">
              <div className="w-full max-w-4xl max-h-[95vh] my-auto overflow-y-auto rounded-modal border border-card-border bg-popover shadow-popover">
                <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-modal border-b border-zinc-100 bg-popover px-5 py-4 dark:border-zinc-800">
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
              <div className="mx-auto my-2 flex w-full max-w-5xl flex-col overflow-hidden rounded-modal border border-card-border bg-popover shadow-popover sm:my-4">
                <div className="flex items-center justify-between border-b border-zinc-100 bg-popover px-4 py-3 dark:border-zinc-800 sm:px-6 sm:py-4">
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
                <div className="max-h-[calc(100vh-7rem)] overflow-y-auto px-4 py-4 sm:max-h-[calc(100vh-8rem)] sm:px-6 sm:py-5">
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
                className="flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-3 font-medium text-zinc-50 shadow-popover transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-50"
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
                  className="btn-primary flex items-center gap-2 px-5 py-3 shadow-popover"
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



