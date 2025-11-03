'use client';

import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import {
  Box,
  Calendar,
  CheckCircle,
  Clock,
  ClipboardCheck,
  Edit,
  Filter,
  MessageCircle,
  Phone,
  Printer,
  Search,
  Tag,
  Timer,
  Trash2,
  X,
  DollarSign,
  ChefHat,
  PackageCheck,
  CheckCheck,
  XCircle,
} from 'lucide-react';
import { normalizeEstado } from '@/lib/pedidos/utils';
import { buildPedidosPdfHtml } from '@/lib/pedidos/pdf';
import { useToast } from '@/hooks/useToast';
import PedidoForm from '@/components/PedidoForm';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { formatCurrency } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import SkeletonLoader from '@/components/SkeletonLoader';
import ListaEsperaGlobal from '@/components/ListaEsperaGlobal';

const MEDIOS_PAGO = ['Tarjeta de débito', 'Tarjeta de crédito', 'Transferencia', 'QR', 'Efectivo'];

const ESTADO_ORDER = ['senado', 'en preparacion', 'listo para entregar', 'entregado', 'cancelado'];
const ESTADO_LABELS: Record<string, string> = {
  senado: 'Señado',
  'en preparacion': 'En preparación',
  'listo para entregar': 'Listo para entregar',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
const SIN_ESTADO_KEY = 'sin-estado';
const FALLBACK_ESTADO_LABEL = 'Sin estado';

const ModalPortal = ({ children }: { children: ReactNode }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!mounted) return null;
  return createPortal(children, document.body);
};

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
      return 'bg-yellow-100 text-yellow-800';
    case 'en preparacion':
      return 'bg-blue-100 text-blue-800';
    case 'listo para entregar':
      return 'bg-purple-100 text-purple-800';
    case 'entregado':
      return 'bg-green-100 text-green-800';
    case 'cancelado':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-gray-100 text-gray-800';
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
  if (!timeString) return 'Sin horario';
  return timeString.substring(0, 5);
};

const ordenarPedidosCronologicamente = (items: Pedido[]) =>
  [...items].sort((a, b) => {
    const fechaA = a.fecha_retiro ?? '9999-12-31';
    const fechaB = b.fecha_retiro ?? '9999-12-31';
    if (fechaA !== fechaB) {
      return fechaA.localeCompare(fechaB);
    }
    const horaA = a.hora_retiro ?? '99:99';
    const horaB = b.hora_retiro ?? '99:99';
    return horaA.localeCompare(horaB);
  });

const generarMensajeWhatsApp = (pedido: Pedido) => {
  const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
  const fechaRetiro = pedido.fecha_retiro
    ? new Date(`${pedido.fecha_retiro}T00:00:00`).toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'fecha a confirmar';
  const horaRetiro = pedido.hora_retiro ? pedido.hora_retiro.substring(0, 5) : 'horario a confirmar';
  const sena = Number(pedido.sena ?? 0);
  const total = Number(pedido.precio_total ?? 0);
  const saldo = Math.max(0, total - sena);
  
  let mensajePago = '';
  if (saldo === 0) {
    mensajePago = 'Tu pedido ya se encuentra pagado.';
  } else {
    mensajePago = `Te recordamos que ya pagaste ${formatCurrency(sena)}, y te queda por pagar ${formatCurrency(saldo)}.`;
  }
  
  const mensaje = `Hola ${nombreCliente}, te escribimos de Las Delicias! Tu pedido estará listo el ${fechaRetiro}, a las ${horaRetiro}. ${mensajePago} Te esperamos!`;
  
  return encodeURIComponent(mensaje);
};

interface EstadoChip {
  value: string;
  label: string;
  count: number;
}

export default function PedidosPage() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [filteredPedidos, setFilteredPedidos] = useState<Pedido[]>([]);
  const [activeEstado, setActiveEstado] = useState<string>('todos');
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [medioPagoFiltro, setMedioPagoFiltro] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedPedidos, setSelectedPedidos] = useState<string[]>([]);
  const [imprimiendoComandas, setImprimiendoComandas] = useState(false);
  const [editingPedido, setEditingPedido] = useState<Pedido | null>(null);
  const [pedidoListoEnProgreso, setPedidoListoEnProgreso] = useState<string | null>(null);
  const [pedidoEntregadoEnProgreso, setPedidoEntregadoEnProgreso] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingPedidoId, setDeletingPedidoId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [showReadyModal, setShowReadyModal] = useState<Pedido | null>(null);
  const [paymentOnlyMode, setPaymentOnlyMode] = useState(false);
  const { showToast, ToastContainer } = useToast();
  const { isAdmin, employeeId, userName } = useAuth();
  const searchInputRef = useRef<HTMLInputElement>(null);

  useLockBodyScroll(Boolean(editingPedido));

  const fetchPedidos = useCallback(async () => {
    try {
      setLoading(true);
      const { data: pedidosData, error } = await supabase
        .from('pedidos')
        .select(`
          *,
          empleado_toma_pedido:empleados!empleado_toma_pedido_id(id, nombre, usuario),
          empleado_entrega_pedido:empleados!empleado_entrega_pedido_id(id, nombre, usuario)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const pedidosConDatos = await Promise.all(
        (pedidosData || []).map(async (pedido: any) => {
          const { data: clienteData } = await supabase
            .from('clientes')
            .select('*')
            .eq('id', pedido.cliente_id)
            .single();

          const { data: sandwichesData } = await supabase
            .from('sandwiches')
            .select('*')
            .eq('pedido_id', pedido.id);

          return {
            ...pedido,
            cliente: clienteData,
            sandwiches: sandwichesData || [],
          };
        })
      );

      setPedidos(pedidosConDatos as Pedido[]);
      setSelectedPedidos([]);
    } catch (err) {
      console.error('Error fetching pedidos:', err);
      showToast('No pudimos cargar los pedidos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchPedidos();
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
        return nombre.includes(term) || telefono.includes(term) || codigo.includes(term);
      });
    }

    if (medioPagoFiltro) {
      filtered = filtered.filter(
        (pedido) =>
          pedido.medio_pago_sena === medioPagoFiltro ||
          pedido.medio_pago_saldo === medioPagoFiltro
      );
    }

    if (fechaDesde) {
      filtered = filtered.filter((pedido) => pedido.fecha_retiro >= fechaDesde);
    }
    if (fechaHasta) {
      filtered = filtered.filter((pedido) => pedido.fecha_retiro <= fechaHasta);
    }

    setFilteredPedidos(filtered);
  }, [fechaDesde, fechaHasta, medioPagoFiltro, pedidos, searchTerm]);

  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  const pedidosSegunEstado = useMemo(() => {
    if (activeEstado === 'todos') {
      return filteredPedidos;
    }
    return filteredPedidos.filter(
      (pedido) => (normalizeEstado(pedido.estado) || SIN_ESTADO_KEY) === activeEstado
    );
  }, [activeEstado, filteredPedidos]);

  const estadoChips: EstadoChip[] = useMemo(() => {
    const counts = new Map<string, number>();
    filteredPedidos.forEach((pedido) => {
      const key = normalizeEstado(pedido.estado) || SIN_ESTADO_KEY;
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
      const key = normalizeEstado(pedido.estado) || SIN_ESTADO_KEY;
      if (!grouped.has(key)) {
        grouped.set(key, {
          label: formatEstadoLabel(key, pedido.estado),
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
      return {
        key,
        label: entry.label,
        pedidos: ordenarPedidosCronologicamente(entry.pedidos),
      };
    });
  }, [pedidosSegunEstado]);

  const totales = useMemo(() => {
    const total = filteredPedidos.reduce((sum, p) => sum + Number(p.precio_total ?? 0), 0);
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
    const totalSandwiches = filteredPedidos.reduce(
      (sum, p) => sum + (p.sandwiches?.reduce((s, sandwich) => s + Number(sandwich.cantidad ?? 0), 0) ?? 0),
      0
    );

    return { total, senas, saldosPagados, saldosPendientes, totalSandwiches };
  }, [filteredPedidos]);

  const handleMarcarListo = useCallback(
    async (pedido: Pedido) => {
      const estadoActual = normalizeEstado(pedido.estado);

      if (estadoActual === 'listo para entregar') {
        showToast('Este pedido ya está listo para entregar.', 'info');
        return;
      }

      if (estadoActual !== 'en preparacion') {
        showToast('Solo podés marcar como listo un pedido que está en preparación.', 'info');
        return;
      }

      // Si está completamente pagado, mostrar modal con opciones
      if (pedido.saldo_restante_pagado) {
        setShowReadyModal(pedido);
        return;
      }

      // Si no está pagado, solo actualizar estado a listo
      try {
        setPedidoListoEnProgreso(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ estado: 'Listo para entregar' })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = pedido.codigo || 'Sin código';
        showToast(`Pedido ${codigoPedido} marcado como listo para entregar.`, 'success');
        await fetchPedidos();
      } catch (err) {
        console.error('Error actualizando pedido:', err);
        showToast('No pudimos actualizar el pedido.', 'error');
      } finally {
        setPedidoListoEnProgreso(null);
      }
    },
    [fetchPedidos, showToast]
  );

  const handleMarcarEntregado = useCallback(
    async (pedido: Pedido) => {
      const estadoActual = normalizeEstado(pedido.estado);

      if (!pedido.saldo_restante_pagado) {
        showToast(
          'Registrá el pago del saldo antes de marcarlo como entregado. Abrimos el formulario.',
          'info'
        );
        setPaymentOnlyMode(true);
        setEditingPedido(pedido);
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
            estado: 'Entregado',
            empleado_entrega_pedido_id: employeeId,
          })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = pedido.codigo || 'Sin código';
        const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
        showToast(`Pedido ${codigoPedido} (${nombreCliente}) entregado por ${userName || 'empleado'}.`, 'success');
        await fetchPedidos();
      } catch (err) {
        console.error('Error actualizando pedido:', err);
        showToast('No pudimos marcar el pedido como entregado.', 'error');
      } finally {
        setPedidoEntregadoEnProgreso(null);
      }
    },
    [fetchPedidos, showToast, employeeId, userName]
  );

  const handleToggleEspera = useCallback(
    async (pedido: Pedido) => {
      const estadoActual = normalizeEstado(pedido.estado);
      
      if (estadoActual !== 'listo para entregar') {
        showToast('Solo podés poner en espera pedidos listos para entregar.', 'info');
        return;
      }

      const nuevoEstadoEspera = !pedido.en_espera;
      
      try {
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ en_espera: nuevoEstadoEspera })
          .eq('id', pedido.id);

        if (error) throw error;

        showToast(
          nuevoEstadoEspera 
            ? 'Cliente agregado a lista de espera.' 
            : 'Cliente quitado de lista de espera.',
          'success'
        );
        await fetchPedidos();
      } catch (err) {
        console.error('Error actualizando estado de espera:', err);
        showToast('No pudimos actualizar el estado de espera.', 'error');
      }
    },
    [fetchPedidos, showToast]
  );

  const handleEntregarAhora = useCallback(
    async () => {
      if (!showReadyModal) return;
      
      setShowReadyModal(null);
      await handleMarcarEntregado(showReadyModal);
    },
    [showReadyModal, handleMarcarEntregado]
  );

  const handlePonerEnEspera = useCallback(
    async () => {
      if (!showReadyModal) return;
      
      const pedido = showReadyModal;
      setShowReadyModal(null);
      
      try {
        setPedidoListoEnProgreso(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ 
            estado: 'Listo para entregar',
            en_espera: true
          })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = pedido.codigo || 'Sin código';
        showToast(`Pedido ${codigoPedido} listo y en lista de espera.`, 'success');
        await fetchPedidos();
      } catch (err) {
        console.error('Error actualizando pedido:', err);
        showToast('No pudimos actualizar el pedido.', 'error');
      } finally {
        setPedidoListoEnProgreso(null);
      }
    },
    [showReadyModal, fetchPedidos, showToast]
  );

  const handleDelete = (id: string) => {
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
    if (selectedPedidos.length === 0) {
      showToast('Seleccioná al menos un pedido para imprimir la comanda.', 'error');
      return;
    }

    const pedidosSeleccionados = pedidos.filter((pedido) => selectedPedidos.includes(pedido.id));

    try {
      setImprimiendoComandas(true);
      const ids = pedidosSeleccionados.map((pedido) => pedido.id);
      const existingPrepVariants = pedidos
        .map((pedido) => pedido.estado)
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
          .update({ estado })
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

      const htmlComandas = buildPedidosPdfHtml(pedidosSeleccionados);
      const ventanaImpresion = window.open('', '_blank');
      if (ventanaImpresion) {
        ventanaImpresion.document.write(htmlComandas);
        ventanaImpresion.document.close();
      } else {
        showToast('No se pudo abrir la ventana para imprimir la comanda.', 'error');
      }

      showToast(`Comanda generada para ${ids.length} pedido(s).`, 'success');
      setSelectedPedidos([]);
      await fetchPedidos();
    } catch (err) {
      console.error('Error generando comanda:', err);
      showToast('Tuvimos un problema al generar la comanda.', 'error');
    } finally {
      setImprimiendoComandas(false);
    }
  };

  const confirmDelete = async () => {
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

  const handlePedidoActualizado = () => {
    setEditingPedido(null);
    setPaymentOnlyMode(false);
    void fetchPedidos();
  };

  const pedidosVisibles = pedidosSegunEstado.length;

  return (
    <>
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-8">
        <div>
          <h1 className="text-4xl font-bold text-primary-dark dark:text-dark-text">Pedidos</h1>
          <p className="text-primary-dark/70 dark:text-dark-text-secondary">
            Consultá y gestioná todos los pedidos distinguiendo sus estados.
          </p>
        </div>
      </div>

      <div className="card mb-6">
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-primary-dark dark:text-dark-text-secondary w-5 h-5" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Buscar por cliente o teléfono..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-12 pr-16"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-semibold text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded">
            Ctrl+F
          </kbd>
        </div>

        <div className="flex flex-wrap gap-3 mb-4">
          {estadoChips.map((chip) => {
            const isActive = chip.value === activeEstado;
            return (
              <button
                type="button"
                key={chip.value}
                onClick={() => setActiveEstado(chip.value)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-primary text-white border-primary shadow-md'
                    : 'bg-white border-primary/40 text-primary-dark hover:bg-primary-light/40'
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-primary-light text-primary-dark'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((prev) => !prev)}
          className="btn-secondary flex items-center gap-2"
        >
          <Filter className="w-5 h-5" />
          {showFilters ? 'Ocultar filtros' : 'Más filtros'}
        </button>

        {showFilters && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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

            <div className="md:col-span-2 lg:col-span-4">
              <button
                type="button"
                onClick={() => {
                  setMedioPagoFiltro('');
                  setFechaDesde('');
                  setFechaHasta('');
                }}
                className="btn-secondary"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card mb-8">
        <h2 className="text-2xl font-bold text-primary-dark mb-4">Resumen</h2>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          <div className="text-center">
            <p className="text-3xl font-bold text-primary">{filteredPedidos.length}</p>
            <p className="text-primary-dark text-sm mt-1">Pedidos</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary">{totales.totalSandwiches}</p>
            <p className="text-primary-dark text-sm mt-1">Sandwiches</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary">{formatCurrency(totales.total)}</p>
            <p className="text-primary-dark text-sm mt-1">Total</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary">{formatCurrency(totales.senas)}</p>
            <p className="text-primary-dark text-sm mt-1">Señas</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-green-600">
              {formatCurrency(totales.saldosPagados)}
            </p>
            <p className="text-primary-dark text-sm mt-1">Saldos Pagados</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-red-600">
              {formatCurrency(totales.saldosPendientes)}
            </p>
            <p className="text-primary-dark text-sm mt-1">Saldos Pendientes</p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12">
          <p className="text-xl text-primary-dark dark:text-primary-dark-light">
            Cargando pedidos...
          </p>
        </div>
      ) : pedidosVisibles === 0 ? (
        <div className="card text-center py-12">
          <p className="text-xl text-primary-dark dark:text-primary-dark-light">
            {activeEstado === 'todos'
              ? 'No se encontraron pedidos con los filtros actuales.'
              : `No hay pedidos en el estado "${formatEstadoLabel(activeEstado)}".`}
          </p>
        </div>
      ) : (
        <div className="space-y-10">
          {estadoSections.map((section) => (
            <section key={section.key} className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-primary-dark dark:text-dark-text">
                <div className="flex items-center gap-2">
                  <Tag className="w-5 h-5 text-primary" />
                  <h2 className="text-2xl font-semibold">{section.label}</h2>
                </div>
                <span className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                  {section.pedidos.length}{' '}
                  {section.pedidos.length === 1 ? 'pedido' : 'pedidos'}
                </span>
              </div>

              <div className="space-y-4">
                {section.pedidos.map((pedido) => {
                  const telefonoLimpio = pedido.cliente?.telefono
                    ? pedido.cliente.telefono.replace(/\D/g, '')
                    : '';
                  const telefonoWa = telefonoLimpio ? `https://wa.me/${telefonoLimpio}` : null;
                  const estadoNormalizado = normalizeEstado(pedido.estado);
                  const estaEnPreparacion = estadoNormalizado === 'en preparacion';
                  const estaListo = estadoNormalizado === 'listo para entregar';
                  const estaEntregado = estadoNormalizado === 'entregado';
                  const listoEnProgreso = pedidoListoEnProgreso === pedido.id;
                  const entregadoEnProgreso = pedidoEntregadoEnProgreso === pedido.id;
                  const dynamicAction = (() => {
                    if (estaListo) {
                      const enProgreso = entregadoEnProgreso;
                      return {
                        label: enProgreso ? 'Entregando...' : 'Entregar',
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
                        label: 'Entregado',
                        icon: CheckCircle,
                        action: undefined,
                        disabled: true,
                        className: 'bg-green-500 text-white cursor-default',
                      };
                    }

                    if (estaEnPreparacion) {
                      const enProgreso = listoEnProgreso;
                      return {
                        label: enProgreso ? 'Marcando...' : 'Listo para entregar',
                        icon: ClipboardCheck,
                        action: () => handleMarcarListo(pedido),
                        disabled: enProgreso,
                        className: enProgreso
                          ? 'bg-blue-300 text-white cursor-not-allowed'
                          : 'bg-blue-600 text-white hover:bg-blue-700',
                      };
                    }

                    return {
                      label: 'Listo para entregar',
                      icon: ClipboardCheck,
                      action: undefined,
                      disabled: true,
                      className: 'bg-blue-300 text-white cursor-not-allowed',
                    };
                  })();

                  const isSelected = selectedPedidos.includes(pedido.id);
                  const tieneSaldoPendiente = !pedido.saldo_restante_pagado && 
                    (Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0)) > 0;

                  return (
                    <div 
                      key={pedido.id} 
                      className={`card hover:shadow-xl transition-shadow py-3 px-4 ${tieneSaldoPendiente && estadoNormalizado === 'listo para entregar' ? 'border-l-4 border-red-500' : ''}`}
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                          <div className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => togglePedidoSeleccion(pedido.id, e.target.checked)}
                              className="mt-0.5 h-4 w-4 accent-primary rounded border-primary/50"
                            />
                            <div>
                              <h3 className="text-lg font-bold text-primary-dark dark:text-primary-dark-light">
                                {pedido.cliente?.apellido_nombre || 'Cliente desconocido'}
                              </h3>
                              <p className="text-xs text-primary-dark/80 dark:text-dark-text-secondary">
                                Código:{' '}
                                <span className="font-semibold">
                                  {pedido.codigo || 'Sin código'}
                                </span>
                              </p>
                              <p className="text-xs text-primary-dark/80 dark:text-dark-text-secondary">
                                Tomó pedido:{' '}
                                <span className="font-semibold">
                                  {pedido.empleado_toma_pedido?.nombre ?? 'Sin registrar'}
                                </span>
                              </p>
                              {pedido.empleado_entrega_pedido && (
                                <p className="text-xs text-primary-dark/80 dark:text-dark-text-secondary">
                                  Entregó:{' '}
                                  <span className="font-semibold">
                                    {pedido.empleado_entrega_pedido.nombre}
                                  </span>
                                </p>
                              )}
                              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-primary-dark dark:text-dark-text-secondary">
                                {telefonoWa ? (
                                  <a
                                    href={`${telefonoWa}?text=${generarMensajeWhatsApp(pedido)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-1 px-3 py-1 rounded-full bg-green-500 text-white hover:bg-green-600 transition-all duration-300 hover:scale-105 font-medium"
                                    title="Enviar mensaje de WhatsApp"
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                    Enviar WhatsApp
                                  </a>
                                ) : (
                                  <span className="flex items-center gap-1 text-red-500">
                                    <Phone className="w-4 h-4" />
                                    Sin teléfono
                                  </span>
                                )}
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-4 h-4" />
                                  {formatDate(pedido.fecha_retiro)} - {formatTime(pedido.hora_retiro)}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1.5 min-w-[140px]">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingPedido(pedido)}
                                className="p-1.5 rounded-full border border-primary/40 text-primary-dark hover:bg-primary-light/60 transition-colors dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-hover"
                                title="Editar pedido"
                                aria-label="Editar pedido"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(pedido.id)}
                                  className="p-1.5 rounded-full border border-red-300 text-red-600 hover:bg-red-50 transition-colors dark:border-red-400/60 dark:text-red-400 dark:hover:bg-red-500/10"
                                  title="Eliminar pedido"
                                  aria-label="Eliminar pedido"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1 ${getEstadoBadgeClass(
                                pedido.estado
                              )}`}
                            >
                              {getEstadoIcon(pedido.estado)}
                              {formatEstadoLabel(estadoNormalizado, pedido.estado)}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <h4 className="text-sm font-semibold text-primary-dark dark:text-primary-dark-light">
                                Sandwiches
                              </h4>
                              {(() => {
                                const totalSandwiches = pedido.sandwiches?.reduce(
                                  (sum, s) => sum + Number(s.cantidad ?? 0),
                                  0
                                ) ?? 0;
                                const cajasNecesarias = Math.ceil(totalSandwiches / 50);
                                
                                if (totalSandwiches > 0) {
                                  return (
                                    <div className="flex items-center gap-1 text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full font-medium">
                                      <Box className="w-3 h-3" />
                                      <span>{cajasNecesarias} {cajasNecesarias === 1 ? 'caja' : 'cajas'}</span>
                                    </div>
                                  );
                                }
                                return null;
                              })()}
                            </div>
                            <div className="space-y-1.5">
                              {pedido.sandwiches?.map((sandwich) => (
                                <div
                                  key={sandwich.id}
                                  className="text-xs border-l-2 border-primary pl-2"
                                >
                                  <div className="font-semibold text-primary-dark dark:text-primary-dark-light">
                                    {sandwich.cantidad}x {sandwich.variedad ?? 'Sandwich'}
                                  </div>
                                  <div className="text-xs text-primary-dark/70 dark:text-primary-dark-light/70">
                                    <span className="font-medium">Pan:</span>{' '}
                                    {sandwich.tipo_pan || 'No especificado'}
                                  </div>
                                </div>
                              ))}
                              {(!pedido.sandwiches || pedido.sandwiches.length === 0) && (
                                <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                                  Sin ítems cargados.
                                </p>
                              )}
                            </div>
                          </div>

                          <div>
                            <h4 className="text-sm font-semibold text-primary-dark mb-1.5">Pagos</h4>
                            <div className="text-xs text-primary-dark dark:text-primary-dark-light space-y-0.5">
                              <p>Total: {formatCurrency(Number(pedido.precio_total ?? 0))}</p>
                              <p>
                                Seña: {formatCurrency(Number(pedido.sena ?? 0))}{' '}
                                {pedido.medio_pago_sena ? `(${pedido.medio_pago_sena})` : ''}
                              </p>
                              {pedido.saldo_restante_pagado ? (
                                <p className="text-green-600 font-semibold">
                                  Saldo pagado{' '}
                                  {formatCurrency(
                                    Math.max(
                                      0,
                                      Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0)
                                    )
                                  )}
                                  {pedido.medio_pago_saldo ? ` (${pedido.medio_pago_saldo})` : ''}
                                </p>
                              ) : (
                                <p className="text-red-600 font-semibold flex items-center gap-1">
                                  <span className="inline-block w-2 h-2 rounded-full bg-red-600 animate-pulse"></span>
                                  Saldo pendiente{' '}
                                  {formatCurrency(
                                    Math.max(
                                      0,
                                      Number(pedido.precio_total ?? 0) - Number(pedido.sena ?? 0)
                                    )
                                  )}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                          {estaListo && (
                            <button
                              type="button"
                              onClick={() => handleToggleEspera(pedido)}
                              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors ${
                                pedido.en_espera
                                  ? 'bg-orange-600 text-white hover:bg-orange-700'
                                  : 'bg-orange-100 text-orange-800 hover:bg-orange-200 border border-orange-300'
                              }`}
                              title={pedido.en_espera ? 'Quitar de lista de espera' : 'Poner en lista de espera'}
                            >
                              <Timer className="w-4 h-4" />
                              {pedido.en_espera ? 'En espera' : 'Lista de espera'}
                            </button>
                          )}
                          {!estaEntregado && dynamicAction.action && (
                            <button
                              type="button"
                              onClick={() => dynamicAction.action?.()}
                              disabled={dynamicAction.disabled}
                              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors ${dynamicAction.className}`}
                            >
                              <dynamicAction.icon className="w-4 h-4" />
                              {dynamicAction.label}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {editingPedido && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] flex min-h-screen items-center justify-center bg-black/60 px-4 py-6">
            <div className="w-full max-w-4xl max-h-[95vh] overflow-y-auto rounded-xl bg-white shadow-2xl dark:bg-dark-card">
              <div className="sticky top-0 flex items-center justify-between rounded-t-xl bg-primary px-4 py-3 text-white">
                <h2 className="text-lg font-semibold">
                  {paymentOnlyMode ? 'Registrar pago del saldo' : 'Editar pedido'}
                </h2>
                <button onClick={handleCloseModal} className="p-1 transition-colors hover:text-gray-200">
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

      {showReadyModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[110] flex min-h-screen items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl dark:bg-dark-card">
              <h3 className="mb-3 text-xl font-bold text-primary-dark dark:text-white">
                Pedido listo para entregar
              </h3>
              <p className="mb-2 text-sm font-semibold text-primary-dark dark:text-white">
                {showReadyModal.codigo || 'Sin código'} - {showReadyModal.cliente?.apellido_nombre || 'Cliente'}
              </p>
              <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                El pedido está completamente pagado. ¿El cliente lo retira ahora o está esperando?
              </p>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={handleEntregarAhora}
                  className="flex items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-3 text-white transition-colors hover:bg-green-700 font-semibold"
                >
                  <CheckCircle className="w-5 h-5" />
                  Entregar ahora
                </button>
                <button
                  type="button"
                  onClick={handlePonerEnEspera}
                  className="flex items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-3 text-white transition-colors hover:bg-orange-700 font-semibold"
                >
                  <Clock className="w-5 h-5" />
                  Cliente en espera
                </button>
                <button
                  type="button"
                  onClick={() => setShowReadyModal(null)}
                  className="btn-secondary"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {showDeleteConfirm && (
        <ModalPortal>
          <div className="fixed inset-0 z-[110] flex min-h-screen items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl dark:bg-dark-card">
              <h3 className="mb-3 text-xl font-bold text-primary-dark dark:text-white">Eliminar pedido</h3>
              <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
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
                  className="rounded-lg bg-red-500 px-4 py-2 text-white transition-colors hover:bg-red-600"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ToastContainer />
    </div>

    {/* Botón flotante de imprimir comanda */}
    {!loading && selectedPedidos.length > 0 && (
      <button
        type="button"
        onClick={handleImprimirComanda}
        disabled={imprimiendoComandas}
        className="fixed bottom-6 left-6 z-[99999] flex items-center gap-2 bg-purple-600 text-white px-6 py-3 rounded-full shadow-2xl hover:bg-purple-700 transition-all duration-300 hover:scale-105 font-semibold disabled:opacity-60 disabled:cursor-not-allowed dark:bg-purple-500 dark:hover:bg-purple-600"
        title="Imprimir comanda de pedidos seleccionados"
        style={{ position: 'fixed', bottom: '1.5rem', left: '1.5rem', zIndex: 99999 }}
      >
        <Printer className="w-5 h-5" />
        <span className="whitespace-nowrap">
          {imprimiendoComandas ? 'Procesando...' : `Imprimir comanda (${selectedPedidos.length})`}
        </span>
      </button>
    )}

    {/* Botón flotante de lista de espera */}
    <ListaEsperaGlobal />
    </>
  );
}
