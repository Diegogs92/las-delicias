'use client';



import { useEffect, useState, useCallback, FormEvent, useMemo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Pencil, Trash2, X } from 'lucide-react';

import { useAuth } from '@/contexts/AuthContext';

import { supabase } from '@/lib/supabase';

import { useToast } from '@/hooks/useToast';

import { formatCurrency } from '@/lib/format';

import type { ReventaCliente, ReventaProducto } from '@/types/database';



const ordenarClientes = (lista: ReventaCliente[]) =>

  [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));


const formatDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const parseDate = (dateStr: string) => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
};

const formatAlertDateDisplay = (dateString?: string | null) => {
  if (!dateString) return '-';
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;
  const fmt = new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });
  const parts = fmt.formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const weekdayClean = weekday.endsWith('.') ? weekday : `${weekday}.`;
  return `${weekdayClean} ${day}/${month}`;
};

const getNextMonthDates = () => {
  const today = new Date();
  const firstNext = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const firstNextYear = firstNext.getFullYear();
  const firstNextMonth = firstNext.getMonth();
  const lastDate = new Date(firstNextYear, firstNextMonth + 1, 0).getDate();
  const dates: string[] = [];
  for (let d = 1; d <= lastDate; d++) {
    const date = new Date(firstNextYear, firstNextMonth, d);
    dates.push(formatDate(date));
  }
  return dates;
};

const getNextMonthRange = () => {
  const dates = getNextMonthDates();
  if (!dates.length) return null;
  return {
    desde: dates[0],
    hasta: dates[dates.length - 1],
    startDate: parseDate(dates[0]),
  };
};


export default function ReventaPage() {

  const { isDeveloper } = useAuth();

  const { showToast, ToastContainer } = useToast();

  const [clientes, setClientes] = useState<ReventaCliente[]>([]);

  const [loading, setLoading] = useState(true);

  const [productos, setProductos] = useState<ReventaProducto[]>([]);

  const [loadingProductos, setLoadingProductos] = useState(true);

  const [activeTab, setActiveTab] = useState<
    'clientes' | 'egresos' | 'rendiciones' | 'agenda' | 'productos' | 'plantilla'
  >('clientes');

  const [plantillaClienteId, setPlantillaClienteId] = useState<string | null>(null);

  const [plantillaId, setPlantillaId] = useState<string | null>(null);

  const [plantillaItems, setPlantillaItems] = useState<Array<{ id?: string; producto_id: string; cantidad: number }>>([]);

  const [loadingPlantilla, setLoadingPlantilla] = useState(false);

  const [savingPlantilla, setSavingPlantilla] = useState(false);

  const [pedidoClienteId, setPedidoClienteId] = useState<string | null>(null);

  const [pedidoFecha, setPedidoFecha] = useState<string>(() => formatDate(new Date()));

  const [pedidoId, setPedidoId] = useState<string | null>(null);

  const [pedidoItems, setPedidoItems] = useState<Array<{ id?: string; producto_id: string; cantidad: number }>>([]);

  const [loadingPedido, setLoadingPedido] = useState(false);

  const [savingPedido, setSavingPedido] = useState(false);

  const [pedidosPorCliente, setPedidosPorCliente] = useState<Record<string, number>>({});

  const [prearmandoMes, setPrearmandoMes] = useState(false);
  const prearmMesLabel = useMemo(() => {
    const range = getNextMonthRange();
    if (!range) return 'mes siguiente';
    return new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(range.startDate);
  }, []);

  const [agenda, setAgenda] = useState<

    Array<{

      fecha: string;

      cliente_id: string;

      cliente: string;

      entregado?: boolean;

      items?: Array<{ cantidad: number; reventa_productos?: { precio: number } }>;

    }>

  >([]);

  const [agendaView, setAgendaView] = useState<'mes' | 'semana' | 'dia'>('mes');

  const [agendaCurrentDate, setAgendaCurrentDate] = useState<string>(() => formatDate(new Date()));

  const [showPrearmModal, setShowPrearmModal] = useState(false);

  const [prearmClienteId, setPrearmClienteId] = useState<string | null>(null);

  const [prearmClienteNombre, setPrearmClienteNombre] = useState<string>('');

  const [prearmItems, setPrearmItems] = useState<Array<{ producto_id: string; cantidad: number | '' }>>([]);

  const [agendaFechaSeleccionada, setAgendaFechaSeleccionada] = useState<string | null>(null);

  const [agendaClienteSeleccionado, setAgendaClienteSeleccionado] = useState<string | null>(null);

  const [agendaClientesDia, setAgendaClientesDia] = useState<Array<{ id: string; nombre: string; entregado?: boolean }>>([]);

  const [showAgendaDayModal, setShowAgendaDayModal] = useState(false);

  const [deletePedidoTarget, setDeletePedidoTarget] = useState<{ clienteId: string; fecha: string } | null>(null);

  const [confirmEntregaOpen, setConfirmEntregaOpen] = useState(false);

  const [pedidoEntregado, setPedidoEntregado] = useState(false);

  const [agendaMesBase, setAgendaMesBase] = useState(() => {

    const now = new Date();

    return new Date(now.getFullYear(), now.getMonth(), 1);

  });

  const [filtroFechaDesde, setFiltroFechaDesde] = useState<string>('');

  const [filtroFechaHasta, setFiltroFechaHasta] = useState<string>('');

  const [filtroProducto, setFiltroProducto] = useState<string>('');

  const [newName, setNewName] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);

  const [editingName, setEditingName] = useState('');

  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ReventaCliente | null>(null);

  const [prearmadoNextMonth, setPrearmadoNextMonth] = useState<Record<string, boolean>>({});
  const [editandoPrearmado, setEditandoPrearmado] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [pagoEntregaMonto, setPagoEntregaMonto] = useState<string>('');
  const [pagoEntregaNota, setPagoEntregaNota] = useState<string>('');
  const [aplicarSaldoPendiente, setAplicarSaldoPendiente] = useState(true);
  const [pagosAlertas, setPagosAlertas] = useState<
    Record<
      string,
      Array<{ id: string; monto: number; nota?: string | null; pedido_fecha: string; alertar_en_fecha: string }>
    >
  >({});
  const [loadingPagosAlertas, setLoadingPagosAlertas] = useState(false);
  const [pagosListado, setPagosListado] = useState<
    Array<{ id: string; cliente_id: string; monto: number; nota?: string | null; pedido_fecha: string; alertar_en_fecha: string; cliente?: { nombre?: string | null } }>
  >([]);
  const [loadingPagos, setLoadingPagos] = useState(false);
  const pedidoPanelRef = useRef<HTMLDivElement | null>(null);
  const ajustesClienteSeleccionado = useMemo(
    () => (agendaClienteSeleccionado ? pagosAlertas[agendaClienteSeleccionado] ?? [] : []),
    [agendaClienteSeleccionado, pagosAlertas]
  );
  const ajusteSaldo = useMemo(
    () => ajustesClienteSeleccionado.reduce((acc, item) => acc + Number(item.monto ?? 0), 0),
    [ajustesClienteSeleccionado]
  );
  const pagosBalance = useMemo(() => {
    const map: Record<string, number> = {};
    (pagosListado ?? []).forEach((pago) => {
      const current = map[pago.cliente_id] ?? 0;
      map[pago.cliente_id] = current + Number(pago.monto ?? 0);
    });
    return map;
  }, [pagosListado]);
  const [egresoFecha, setEgresoFecha] = useState<string>(() => formatDate(new Date()));
  const [egresoConcepto, setEgresoConcepto] = useState<string>('Insumos Casa Central');
  const [egresoMonto, setEgresoMonto] = useState<string>('');
  const [savingEgreso, setSavingEgreso] = useState(false);
  const [egresosListado, setEgresosListado] = useState<
    Array<{ id: string; fecha: string; concepto: string; monto: number }>
  >([]);
  const [rendicionDesde, setRendicionDesde] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return formatDate(d);
  });
  const [rendicionHasta, setRendicionHasta] = useState<string>(() => formatDate(new Date()));
  const [rendicionDias, setRendicionDias] = useState<
    Array<{ fecha: string; ingresos: number; egresos: number; neto: number; acumulado: number }>
  >([]);
  const [loadingRendiciones, setLoadingRendiciones] = useState(false);



  const fetchClientes = useCallback(async () => {

    setLoading(true);

    try {

      const { data, error } = await (supabase as any)

        .from('reventa_clientes')

        .select('*')

        .order('nombre');

      if (error) throw error;

      setClientes(ordenarClientes(data ?? []));

    } catch (err) {

      console.error('Error cargando clientes de reventa:', err);

      showToast('No se pudo cargar la lista de reventa', 'error');

    } finally {

      setLoading(false);

    }

  }, [showToast]);



  const fetchProductos = useCallback(async () => {
    setLoadingProductos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_productos')
        .select('*')
        .eq('activo', true)
        .order('nombre');
      if (error) throw error;
      setProductos(data ?? []);
    } catch (err) {
      console.error('Error cargando productos de reventa:', err);
    showToast('No se pudo cargar el catálogo de reventa', 'error');
    } finally {
      setLoadingProductos(false);
    }
  }, [showToast]);

  const fetchPedidosStats = useCallback(async () => {
    try {
      const hasProducto = Boolean(filtroProducto);

      if (!hasProducto) {
        let query = (supabase as any)
          .from('reventa_pedidos_dia')
          .select('cliente_id, count:id')
          .group('cliente_id');
        if (filtroFechaDesde) query = query.gte('fecha_entrega', filtroFechaDesde);
        if (filtroFechaHasta) query = query.lte('fecha_entrega', filtroFechaHasta);
        const { data, error } = await query;
        if (error) throw error;
        const map: Record<string, number> = {};
        (data ?? []).forEach((row: any) => {
          map[row.cliente_id] = Number(row.count ?? 0);
        });
        setPedidosPorCliente(map);
        return;
      }

      // Con filtro de producto: contamos pedidos que incluyan el producto filtrado
      let query = (supabase as any)
        .from('reventa_pedido_items')
        .select('id, pedido:reventa_pedidos_dia!inner(cliente_id, fecha_entrega)')
        .eq('producto_id', filtroProducto);
      if (filtroFechaDesde) query = query.gte('pedido.fecha_entrega', filtroFechaDesde);
      if (filtroFechaHasta) query = query.lte('pedido.fecha_entrega', filtroFechaHasta);
      const { data, error } = await query;
      if (error) throw error;
      const map: Record<string, number> = {};
      (data ?? []).forEach((row: any) => {
        const cli = row.pedido?.cliente_id;
        if (!cli) return;
        map[cli] = (map[cli] ?? 0) + 1;
      });
      setPedidosPorCliente(map);
    } catch (err) {
      console.error('Error cargando pedidos por cliente:', err);
    }
  }, [filtroFechaDesde, filtroFechaHasta, filtroProducto]);

  const fetchPagos = useCallback(async () => {
    setLoadingPagos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pagos_ajustes')
        .select('id, cliente_id, monto, nota, pedido_fecha, alertar_en_fecha, cliente:reventa_clientes(nombre)')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) {
    // Si la tabla aún no existe (migration no aplicada), no mostrar toast.
        if ((error as any)?.code === '42P01') {
          setPagosListado([]);
          return;
        }
        throw error;
      }
      setPagosListado(data ?? []);
    } catch (err) {
      console.error('Error cargando pagos/ajustes de reventa:', err);
      showToast('No se pudieron cargar los pagos.', 'error');
    } finally {
      setLoadingPagos(false);
    }
  }, [showToast]);

  const fetchEgresos = useCallback(
    async (desde?: string, hasta?: string) => {
      try {
        let query = (supabase as any).from('reventa_egresos').select('*').order('fecha', { ascending: false });
        if (desde) query = query.gte('fecha', desde);
        if (hasta) query = query.lte('fecha', hasta);
        const { data, error } = await query;
        if (error) {
          if ((error as any)?.code === '42P01') {
            setEgresosListado([]);
            return;
          }
          throw error;
        }
        setEgresosListado(data ?? []);
      } catch (err) {
        console.error('Error cargando egresos de reventa:', err);
        showToast('No se pudieron cargar los egresos', 'error');
      }
    },
    [showToast]
  );

  const fetchRendiciones = useCallback(
    async (desde: string, hasta: string) => {
      setLoadingRendiciones(true);
      try {
        const [{ data: egresosData, error: egresosError }, { data: pedidosData, error: pedidosError }] = await Promise.all([
          (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, concepto, monto')
            .gte('fecha', desde)
            .lte('fecha', hasta),
          (supabase as any)
            .from('reventa_pedidos_dia')
            .select('fecha_entrega, reventa_pedido_items (cantidad, reventa_productos (precio))')
            .gte('fecha_entrega', desde)
            .lte('fecha_entrega', hasta),
        ]);
        if (egresosError && (egresosError as any)?.code !== '42P01') throw egresosError;
        if (pedidosError) throw pedidosError;

        const ingresosMap: Record<string, number> = {};
        (pedidosData ?? []).forEach((pedido: any) => {
          const fecha = pedido.fecha_entrega;
          const items = Array.isArray(pedido.reventa_pedido_items) ? pedido.reventa_pedido_items : [];
          const total = items.reduce((acc: number, it: any) => acc + Number(it.cantidad ?? 0) * Number(it.reventa_productos?.precio ?? 0), 0);
          ingresosMap[fecha] = (ingresosMap[fecha] ?? 0) + total;
        });

        const egresosMap: Record<string, number> = {};
        (egresosData ?? []).forEach((eg: any) => {
          const fecha = eg.fecha;
          egresosMap[fecha] = (egresosMap[fecha] ?? 0) + Number(eg.monto ?? 0);
        });

        const fechas = Array.from(new Set([...Object.keys(ingresosMap), ...Object.keys(egresosMap)])).sort((a, b) =>
          a.localeCompare(b)
        );
        let acumulado = 0;
        const rows = fechas.map((f) => {
          const ingresos = ingresosMap[f] ?? 0;
          const egresos = egresosMap[f] ?? 0;
          const neto = ingresos - egresos;
          acumulado += neto;
          return { fecha: f, ingresos, egresos, neto, acumulado };
        });
        setRendicionDias(rows);
      } catch (err) {
        console.error('Error calculando rendiciones:', err);
        showToast('No se pudo calcular la rendición', 'error');
      } finally {
        setLoadingRendiciones(false);
      }
    },
    [showToast]
  );

  const fetchPagosAlertas = useCallback(
    async (fecha: string) => {
      setLoadingPagosAlertas(true);
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .select('id, cliente_id, monto, nota, pedido_fecha, alertar_en_fecha')
          .eq('alertar_en_fecha', fecha);
        if (error) {
          if ((error as any)?.code === '42P01') {
            setPagosAlertas({});
            return;
          }
          throw error;
        }

        const grouped: Record<string, Array<{ id: string; monto: number; nota?: string | null; pedido_fecha: string; alertar_en_fecha: string }>> = {};
        (data ?? []).forEach((row: any) => {
          const key = row.cliente_id;
          if (!grouped[key]) grouped[key] = [];
          grouped[key].push(row);
        });
        setPagosAlertas(grouped);
      } catch (err) {
        console.error('Error cargando alertas de pagos reventa:', err);
        showToast('No se pudieron cargar las alertas de pagos.', 'error');
      } finally {
        setLoadingPagosAlertas(false);
      }
    },
    [showToast]
  );

  const fetchPrearmadosNextMonth = useCallback(async () => {
    try {
      const range = getNextMonthRange();
      if (!range) return;

      const { data, error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('cliente_id')
        .gte('fecha_entrega', range.desde)
        .lte('fecha_entrega', range.hasta);
      if (error) throw error;
      const map: Record<string, boolean> = {};
      (data ?? []).forEach((row: any) => {
        if (row.cliente_id) map[row.cliente_id] = true;
      });
      setPrearmadoNextMonth(map);
    } catch (err) {
    console.error('Error consultando prearmados del próximo mes:', err);
    }
  }, []);

  // contadores por cliente removidos (no se usan en UI)



  const fetchPlantilla = useCallback(

    async (clienteId: string) => {

      setLoadingPlantilla(true);

      try {

        const { data, error } = await (supabase as any)

          .from('reventa_plantillas')

          .select('id, reventa_plantilla_items (id, producto_id, cantidad, reventa_productos (id, nombre, precio))')

          .eq('cliente_id', clienteId)

          .maybeSingle();

        if (error) throw error;

        setPlantillaId(data?.id ?? null);

        const items =

          data?.reventa_plantilla_items?.map((item: any) => ({

            id: item.id,

            producto_id: item.producto_id,

            cantidad: Number(item.cantidad ?? 0),

            producto: item.reventa_productos,

          })) ?? [];

        setPlantillaItems(items);

        return items;

      } catch (err) {

        console.error('Error cargando plantilla:', err);

        setPlantillaItems([]);

        showToast('No se pudo cargar la plantilla', 'error');

        return [];

      } finally {

        setLoadingPlantilla(false);

      }

    },

    [showToast]

  );



  const fetchPedidoDia = useCallback(

    async (clienteId: string, fecha: string) => {

      setLoadingPedido(true);

      try {

        const { data, error } = await (supabase as any)

          .from('reventa_pedidos_dia')

          .select('id, fecha_entrega, entregado, reventa_pedido_items (id, producto_id, cantidad, reventa_productos (id, nombre, precio))')

          .eq('cliente_id', clienteId)

          .eq('fecha_entrega', fecha)

          .maybeSingle();

        if (error && error.code !== 'PGRST116') throw error;

        setPedidoId(data?.id ?? null);

        setPedidoEntregado(Boolean(data?.entregado));

        const items =

          data?.reventa_pedido_items?.map((item: any) => ({

            id: item.id,

            producto_id: item.producto_id,

            cantidad: Number(item.cantidad ?? 0),

            producto: item.reventa_productos,

          })) ?? [];

        setPedidoItems(items);

      } catch (err) {

        console.error('Error cargando pedido diario:', err);

        setPedidoItems([]);

      showToast('No se pudo cargar el pedido del día', 'error');

      } finally {

        setLoadingPedido(false);

      }

    },

    [showToast]

  );



  useEffect(() => {
    void Promise.all([fetchClientes(), fetchProductos(), fetchPedidosStats(), fetchPagos()]);
  }, [fetchClientes, fetchProductos, fetchPedidosStats, fetchPagos]);

  useEffect(() => {
    void fetchPedidosStats();
  }, [fetchPedidosStats]);

  useEffect(() => {
    const channel = supabase
      .channel('reventa-productos-precios')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_productos' },
        () => void fetchProductos()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchProductos]);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const renderPortal = (node: ReactNode) => (portalReady ? createPortal(node, document.body) : null);

  useEffect(() => {
    if (clientes.length > 0) {

      if (!plantillaClienteId) setPlantillaClienteId(clientes[0].id);

      if (!pedidoClienteId) setPedidoClienteId(clientes[0].id);

    }

  }, [clientes, plantillaClienteId, pedidoClienteId]);

  useEffect(() => {
    if (activeTab === 'clientes') {
      void fetchPrearmadosNextMonth();
    }
  }, [activeTab, fetchPrearmadosNextMonth]);

  useEffect(() => {
    if (activeTab === 'egresos') {
      void fetchEgresos(rendicionDesde, rendicionHasta);
    }
  }, [activeTab, fetchEgresos, rendicionDesde, rendicionHasta]);

  useEffect(() => {
    if (activeTab === 'rendiciones') {
      void fetchEgresos(rendicionDesde, rendicionHasta);
      void fetchRendiciones(rendicionDesde, rendicionHasta);
    }
  }, [activeTab, fetchEgresos, fetchRendiciones, rendicionDesde, rendicionHasta]);

  useEffect(() => {
    setAgendaMesBase((prev) => {
      const d = agendaCurrentDate ? parseDate(agendaCurrentDate) : new Date();
      return new Date(d.getFullYear(), d.getMonth(), 1);
    });
  }, [agendaCurrentDate]);

  useEffect(() => {
    if (agendaFechaSeleccionada) {
      void fetchPagosAlertas(agendaFechaSeleccionada);
    }
  }, [agendaFechaSeleccionada, fetchPagosAlertas]);
  useEffect(() => {
    if (plantillaClienteId) {
      void fetchPlantilla(plantillaClienteId);
    }
  }, [fetchPlantilla, plantillaClienteId]);

  useEffect(() => {
    void fetchPagos();
  }, [fetchPagos]);



  const handleAgregar = async (e: FormEvent<HTMLFormElement>) => {

    e.preventDefault();

    const nombre = newName.trim();

    if (!nombre) return;

    if (clientes.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase())) {

      showToast('El cliente ya existe en reventa', 'info');

      return;

    }

    setSubmitting(true);

    try {

      const { data, error } = await (supabase as any)

        .from('reventa_clientes')

        .insert({ nombre })

        .select('*');

      if (error || !data || !Array.isArray(data) || data.length === 0) throw error ?? new Error('No se pudo agregar');

      setClientes((prev) => ordenarClientes([...prev, data[0]]));

      setNewName('');

      setShowAddModal(false);

      showToast(`Cliente ${nombre} agregado`, 'success');

    } catch (err) {

      console.error('Error agregando cliente reventa:', err);

      showToast('No se pudo agregar el cliente', 'error');

    } finally {

      setSubmitting(false);

    }

  };

  const handleRegistrarEgreso = async () => {
    const monto = Number(egresoMonto);
    if (!Number.isFinite(monto) || monto <= 0) {
      showToast('Ingresá un monto válido', 'info');
      return;
    }
    if (!egresoConcepto) {
      showToast('Seleccioná un concepto', 'info');
      return;
    }
    setSavingEgreso(true);
    try {
      const payload = { fecha: egresoFecha || formatDate(new Date()), concepto: egresoConcepto, monto };
      const { error } = await (supabase as any).from('reventa_egresos').insert(payload);
      if (error) throw error;
      showToast('Egreso registrado', 'success');
      setEgresoMonto('');
      await fetchEgresos(rendicionDesde, rendicionHasta);
      await fetchRendiciones(rendicionDesde, rendicionHasta);
    } catch (err) {
      console.error('Error registrando egreso:', err);
      showToast('No se pudo registrar el egreso', 'error');
    } finally {
      setSavingEgreso(false);
    }
  };



  const startEdit = (cliente: ReventaCliente) => {

    setEditingId(cliente.id);

    setEditingName(cliente.nombre);

  };



  const cancelEdit = () => {

    setEditingId(null);

    setEditingName('');

    setSavingEdit(false);

  };



  const saveEdit = async (e: FormEvent) => {

    e.preventDefault();

    if (!editingId) return;

    const nombre = editingName.trim();

    if (!nombre) return;

    if (clientes.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase() && c.id !== editingId)) {

      showToast('Ya existe otro cliente con ese nombre', 'info');

      return;

    }

    setSavingEdit(true);

    try {

      const { error } = await (supabase as any)

        .from('reventa_clientes')

        .update({ nombre })

        .eq('id', editingId);

      if (error) throw error;

      setClientes((prev) => ordenarClientes(prev.map((c) => (c.id === editingId ? { ...c, nombre } : c))));

      showToast('Nombre actualizado', 'success');

      cancelEdit();

    } catch (err) {

      console.error('Error editando cliente reventa:', err);

      showToast('No se pudo editar el cliente', 'error');

    } finally {

      setSavingEdit(false);

    }

  };



  const performDelete = async () => {

    if (!deleteTarget) return;

    const cliente = deleteTarget;

    try {

      const { error } = await (supabase as any)

        .from('reventa_clientes')

        .delete()

        .eq('id', cliente.id);

      if (error) throw error;

      setClientes((prev) => prev.filter((c) => c.id !== cliente.id));

      showToast('Cliente eliminado', 'success');

      if (editingId === cliente.id) cancelEdit();

    } catch (err) {

      console.error('Error eliminando cliente reventa:', err);

      showToast('No se pudo eliminar el cliente', 'error');

    } finally {

      setDeleteTarget(null);

    }

  };



  const clientesFiltrados = useMemo(() => {

    const term = search.trim().toLowerCase();

    if (!term) return clientes;

    return clientes.filter((c) => c.nombre.toLowerCase().includes(term));

  }, [clientes, search]);



  const productosOrdenados = useMemo(

    () => [...productos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })),

    [productos]

  );


  const parseCantidad = (value: string | number) => {

    const num = typeof value === 'number' ? value : parseFloat(value.replace(',', '.'));

    if (Number.isNaN(num)) return 0;

    const clamped = Math.max(0, Math.min(99.99, num));

    return Math.round(clamped * 100) / 100;

  };




  const pedidoTotal = useMemo(() => {

    return pedidoItems.reduce((acc, item) => {

      const prod = productos.find((p) => p.id === item.producto_id);

      const price = prod ? Number(prod.precio ?? 0) : 0;

      return acc + price * parseCantidad(item.cantidad);

    }, 0);

  }, [pedidoItems, productos]);

  const totalPedidoPanel = pedidoTotal;

  const saldoPrevioCliente = useMemo(
    () => pagosBalance[agendaClienteSeleccionado ?? ''] ?? 0,
    [pagosBalance, agendaClienteSeleccionado]
  );

  const totalEsperadoEntrega = useMemo(
    () => (aplicarSaldoPendiente ? pedidoTotal - saldoPrevioCliente : pedidoTotal),
    [aplicarSaldoPendiente, pedidoTotal, saldoPrevioCliente]
  );

  const pagoEntregaPreview = useMemo(() => {
    const montoNumber = Number(pagoEntregaMonto);
    if (!Number.isFinite(montoNumber) || montoNumber <= 0) return null;
    const diff = montoNumber - totalEsperadoEntrega;
    const alertDate =
      agendaFechaSeleccionada &&
      (() => {
        const base = new Date(`${agendaFechaSeleccionada}T00:00:00`);
        base.setDate(base.getDate() + 1);
        return formatDate(base);
      })();
    if (Math.abs(diff) < 0.01) return { estado: 'completo' as const, diff: 0, alertDate };
    if (diff > 0) return { estado: 'a_favor' as const, diff, alertDate };
    return { estado: 'falta' as const, diff, alertDate };
  }, [pagoEntregaMonto, totalEsperadoEntrega, agendaFechaSeleccionada]);

  const totalConAjuste = useMemo(() => pedidoTotal - ajusteSaldo, [pedidoTotal, ajusteSaldo]);



  const agendaDias = useMemo(() => {

    const map: Record<

      string,

      {

        count: number;

        clientes: Array<{ id: string; nombre: string; entregado?: boolean }>;

        totalProductos: number;

        totalMonto: number;

      }

    > = {};

    agenda.forEach((entry: any) => {

      if (!map[entry.fecha])

        map[entry.fecha] = { count: 0, clientes: [], totalProductos: 0, totalMonto: 0 };

      map[entry.fecha].count += 1;

      map[entry.fecha].clientes.push({ id: entry.cliente_id, nombre: entry.cliente, entregado: entry.entregado });

      const items = Array.isArray(entry.items) ? entry.items : [];

      items.forEach((it: any) => {

        const qty = parseCantidad(it.cantidad);

        const price = it?.reventa_productos?.precio ? Number(it.reventa_productos.precio) : 0;

        map[entry.fecha].totalProductos += qty;

        map[entry.fecha].totalMonto += qty * price;

      });

    });

    return Object.entries(map)

      .sort((a, b) => (a[0] < b[0] ? -1 : 1))

      .map(([fecha, data]) => ({ fecha, ...data }));

  }, [agenda]);



  const prearmTotal = useMemo(() => {

    return prearmItems.reduce((acc, item) => {

      const prod = productos.find((p) => p.id === item.producto_id);

      const price = prod ? Number(prod.precio ?? 0) : 0;

      const qty = item.cantidad === '' ? 0 : parseCantidad(item.cantidad);

      return acc + price * qty;

    }, 0);

  }, [prearmItems, productos]);



  const monthLabel = useMemo(() => {

    const formatter = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' });

    return formatter.format(agendaMesBase);

  }, [agendaMesBase]);



  const monthDays = useMemo(() => {

    const year = agendaMesBase.getFullYear();

    const month = agendaMesBase.getMonth();

    const first = new Date(year, month, 1);

    const last = new Date(year, month + 1, 0);

    const startWeekday = (first.getDay() + 6) % 7; // lunes=0

    const days: Array<{ date: string; day: number; info?: (typeof agendaDias)[number] }> = [];

    for (let i = 0; i < startWeekday; i++) {

      days.push({ date: '', day: 0 });

    }

    for (let d = 1; d <= last.getDate(); d++) {

      const dateObj = new Date(year, month, d);

      const dateStr = formatDate(dateObj);

      const info = agendaDias.find((a) => a.fecha === dateStr);

      days.push({ date: dateStr, day: d, info });

    }

    return days;

  }, [agendaMesBase, agendaDias]);



  const weekDays = useMemo(() => {

    const base = agendaCurrentDate ? parseDate(agendaCurrentDate) : new Date();

    const baseWeekday = (base.getDay() + 6) % 7; // lunes=0

    const start = new Date(base);

    start.setDate(base.getDate() - baseWeekday);

    const days: Array<{ date: string; label: string; info?: (typeof agendaDias)[number] }> = [];

  const weekdayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

    for (let i = 0; i < 7; i++) {

      const d = new Date(start);

      d.setDate(start.getDate() + i);

      const ds = formatDate(d);

      days.push({

        date: ds,

        label: `${weekdayNames[(d.getDay() + 6) % 7]} ${d.getDate()}`,

        info: agendaDias.find((a) => a.fecha === ds),

      });

    }

    return days;

  }, [agendaCurrentDate, agendaDias]);



  const weeklySummary = useMemo(() => {

    const map: Record<string, { pedidos: number; monto: number; pendientes: number; entregados: number; weekNumber: number }> = {};

    const year = agendaMesBase.getFullYear();

    const month = agendaMesBase.getMonth();

    const first = new Date(year, month, 1);

    const last = new Date(year, month + 1, 0);

    const startWeekday = (first.getDay() + 6) % 7; // lunes=0

    const weeksInMonth = Math.ceil((startWeekday + last.getDate()) / 7);

    for (let w = 1; w <= weeksInMonth; w++) {

      const key = `${year}-${month}-${w}`;

      map[key] = { pedidos: 0, monto: 0, pendientes: 0, entregados: 0, weekNumber: w };

    }

    agendaDias.forEach((dia) => {

      const dateObj = parseDate(dia.fecha);

      if (dateObj.getFullYear() !== year || dateObj.getMonth() !== month) return;

      const weekNumber = Math.floor((dateObj.getDate() + startWeekday - 1) / 7) + 1;

      const key = `${year}-${month}-${weekNumber}`;

      if (!map[key]) map[key] = { pedidos: 0, monto: 0, pendientes: 0, entregados: 0, weekNumber };

      map[key].pedidos += dia.count;

      map[key].monto += dia.totalMonto;

      const entregadosDia = dia.clientes.filter((c) => c.entregado).length;

      map[key].entregados += entregadosDia;

      map[key].pendientes += dia.count - entregadosDia;

    });

    return Object.entries(map)

      .sort((a, b) => a[1].weekNumber - b[1].weekNumber)

      .map(([key, data]) => ({ key, ...data }));

  }, [agendaDias, agendaMesBase]);



  const addPlantillaItemRow = () => {

    const defaultProducto = productosOrdenados[0]?.id ?? '';

    setPlantillaItems((prev) => [...prev, { producto_id: defaultProducto, cantidad: 1 }]);

  };



  const updatePlantillaItem = (index: number, field: 'producto_id' | 'cantidad', value: string) => {

    setPlantillaItems((prev) =>

      prev.map((item, i) =>

        i === index

          ? {

              ...item,

              [field]: field === 'cantidad' ? parseCantidad(value) : value,

            }

          : item

      )

    );

  };



  const removePlantillaItem = (index: number) => {

    setPlantillaItems((prev) => prev.filter((_, i) => i !== index));

  };



  const handleSavePlantilla = async () => {

    if (!plantillaClienteId) return;

    const cleanItems = plantillaItems

      .map((item) => ({

        producto_id: item.producto_id,

        cantidad: parseCantidad(item.cantidad),

      }))

      .filter((item) => item.producto_id);



    setSavingPlantilla(true);

    try {

      const { data: plantillaRow, error: upsertError } = await (supabase as any)

        .from('reventa_plantillas')

        .upsert({ cliente_id: plantillaClienteId }, { onConflict: 'cliente_id' })

        .select('id')

        .maybeSingle();

      if (upsertError) throw upsertError;

      const currentPlantillaId = plantillaRow?.id;

      if (!currentPlantillaId) throw new Error('No se pudo obtener la plantilla');

      setPlantillaId(currentPlantillaId);



      await (supabase as any).from('reventa_plantilla_items').delete().eq('plantilla_id', currentPlantillaId);



      if (cleanItems.length > 0) {

        const insertPayload = cleanItems.map((item) => ({

          plantilla_id: currentPlantillaId,

          ...item,

        }));

        const { error: insertError } = await (supabase as any)

          .from('reventa_plantilla_items')

          .insert(insertPayload);

        if (insertError) throw insertError;

      }



      await fetchPlantilla(plantillaClienteId);

      showToast('Plantilla guardada', 'success');

    } catch (err) {

      console.error('Error guardando plantilla:', err);

      showToast('No se pudo guardar la plantilla', 'error');

    } finally {

      setSavingPlantilla(false);

    }

  };



  const addPedidoItemRow = () => {

    if (pedidoEntregado) return;

    const defaultProducto = productosOrdenados[0]?.id ?? '';

    setPedidoItems((prev) => [...prev, { producto_id: defaultProducto, cantidad: 1 }]);

  };



  const addPrearmItemRow = () => {

    const defaultProducto = productosOrdenados[0]?.id ?? '';

    setPrearmItems((prev) => [...prev, { producto_id: defaultProducto, cantidad: '' }]);

  };



  const updatePedidoItem = (index: number, field: 'producto_id' | 'cantidad', value: string) => {

    if (pedidoEntregado) return;

    setPedidoItems((prev) =>

      prev.map((item, i) =>

        i === index

          ? {

              ...item,

              [field]: field === 'cantidad' ? parseCantidad(value) : value,

            }

          : item

      )

    );

  };



  const updatePrearmItem = (index: number, field: 'producto_id' | 'cantidad', value: string) => {

    setPrearmItems((prev) =>

      prev.map((item, i) =>

        i === index

          ? {

              ...item,

              [field]: field === 'cantidad' ? (value === '' ? '' : parseCantidad(value)) : value,

            }

          : item

      )

    );

  };



  const removePedidoItem = (index: number) => {

    if (pedidoEntregado) return;

    setPedidoItems((prev) => prev.filter((_, i) => i !== index));

  };



  const removePrearmItem = (index: number) => {

    setPrearmItems((prev) => prev.filter((_, i) => i !== index));

  };

  const openPrearmModal = async (cliente: ReventaCliente, isEditing = false) => {
    setPrearmClienteId(cliente.id);
    setPrearmClienteNombre(cliente.nombre);
    setEditandoPrearmado(isEditing);

    let items: Array<{ producto_id: string; cantidad: number | '' }> = [];
    if (isEditing) {
      items = await fetchNextMonthPrearmItems(cliente.id);
    }
    if (!items.length) {
      items = await fetchPlantilla(cliente.id);
    }

    if (!items || items.length === 0) {
      const defaultProducto = productosOrdenados[0]?.id ?? '';
      setPrearmItems(defaultProducto ? [{ producto_id: defaultProducto, cantidad: 1 }] : []);
    } else {
      setPrearmItems(
        items.map((it: any) => ({
          producto_id: it.producto_id,
          cantidad: parseCantidad(it.cantidad),
        }))
      );
    }

    setShowPrearmModal(true);
  };

  const closePrearmModal = () => {
    setShowPrearmModal(false);
    setEditandoPrearmado(false);
  };



  const handleConfirmPrearm = async () => {

    if (!prearmClienteId) return;

    const range = getNextMonthRange();
    const nextMonthStarted = range ? new Date() >= range.startDate : false;
    if (editandoPrearmado && nextMonthStarted) {
      showToast('No se puede editar un mes que ya comenzo', 'info');
      return;
    }

    setPrearmandoMes(true);

    try {
      if (editandoPrearmado) {
        await clearNextMonthPedidos(prearmClienteId);
        setPrearmadoNextMonth((prev) => ({ ...prev, [prearmClienteId]: false }));
      }

      await prearmarMesSiguiente(prearmClienteId, prearmItems);

      const baseMessage = `Pedido del mes de ${prearmMesLabel}`;

      showToast(
        editandoPrearmado
          ? `${baseMessage} actualizado para ${prearmClienteNombre}`
          : `El pedido de ${prearmClienteNombre} del mes de ${prearmMesLabel} ha sido prearmado`,
        'success'
      );
    } catch (err) {
      console.error('Error al confirmar prearmado del mes siguiente:', err);
      showToast(
        editandoPrearmado ? 'No se pudo actualizar el prearmado' : 'No se pudo prearmar el mes siguiente',
        'error'
      );
    } finally {
      closePrearmModal();
      setPrearmandoMes(false);
    }

  };



  const confirmarEntrega = async () => {

    if (!agendaClienteSeleccionado || !agendaFechaSeleccionada) return;

    const saldoPrevio = pagosBalance[agendaClienteSeleccionado] ?? 0;

    const montoNumber = Number(pagoEntregaMonto);
    if (!Number.isFinite(montoNumber) || montoNumber <= 0) {
      showToast('Ingresa un monto válido para registrar el pago.', 'error');
      return;
    }
    const diffBase = montoNumber - pedidoTotal;
    const diff = aplicarSaldoPendiente ? diffBase + saldoPrevio : diffBase;
    const estadoCalculado: 'completo' | 'a_favor' | 'falta' =
      Math.abs(diff) < 0.01 ? 'completo' : diff > 0 ? 'a_favor' : 'falta';

    setConfirmEntregaOpen(false);

    const saved = await handleSavePedido(true);

    if (!saved) return;

    try {
      const ajustesAInsertar: Array<{ monto: number; nota?: string | null; alertar_en_fecha: string }> = [];

      if (aplicarSaldoPendiente && Math.abs(saldoPrevio) >= 0.01) {
        ajustesAInsertar.push({
          monto: -saldoPrevio,
          nota: 'Aplicación de saldo previo al entregar',
          alertar_en_fecha: agendaFechaSeleccionada,
        });
      }

      if (Math.abs(diff) >= 0.01) {
        const montoFinal = estadoCalculado === 'a_favor' ? Math.abs(diff) : -Math.abs(diff);
        const base = new Date(`${agendaFechaSeleccionada}T00:00:00`);
        base.setDate(base.getDate() + 1);
        const alertarDate = formatDate(base);
        ajustesAInsertar.push({
          monto: montoFinal,
          alertar_en_fecha: alertarDate,
          nota:
            (pagoEntregaNota && pagoEntregaNota.trim()) ||
            `Registrado al entregar (total ${formatCurrency(pedidoTotal)})`,
        });
      }

      if (ajustesAInsertar.length > 0) {
        const payload = ajustesAInsertar.map((item) => ({
          cliente_id: agendaClienteSeleccionado,
          pedido_fecha: agendaFechaSeleccionada,
          ...item,
        }));
        const { error: pagoError } = await (supabase as any).from('reventa_pagos_ajustes').insert(payload);
        if (pagoError) throw pagoError;
      }

      const { error } = await (supabase as any)

        .from('reventa_pedidos_dia')

        .update({ entregado: true })

        .eq('cliente_id', agendaClienteSeleccionado)

        .eq('fecha_entrega', agendaFechaSeleccionada);

      if (error) throw error;

      setAgenda((prev) =>

        prev.map((item) =>

          item.fecha === agendaFechaSeleccionada && item.cliente_id === agendaClienteSeleccionado

            ? { ...item, entregado: true }

            : item

        )

      );

      if (agendaClientesDia.length > 0) {

        setAgendaClientesDia((prev) =>

          prev.map((c) =>

            c.id === agendaClienteSeleccionado ? { ...c, entregado: true } : c

          )

        );

      }

      setShowAgendaDayModal(false);
      setPagoEntregaMonto('');
      setPagoEntregaNota('');
      setAplicarSaldoPendiente(true);

      setPedidoEntregado(true);

      await fetchPagos();
      await fetchPagosAlertas(agendaFechaSeleccionada);

      if (estadoCalculado === 'completo') {
        showToast('Pago completo registrado', 'success');
      } else if (estadoCalculado === 'a_favor') {
        showToast(`Dejó de más: ${formatCurrency(Math.abs(diff))}`, 'success');
      } else {
        showToast(`Pagó de menos: ${formatCurrency(Math.abs(diff))}`, 'info');
      }

    } catch (err) {

      console.error('Error marcando entregado:', err);

      showToast('No se pudo marcar como entregado', 'error');

    }

  };



  const eliminarPedidoDia = async (clienteId: string, fecha: string) => {

    try {

      const { error } = await (supabase as any)

        .from('reventa_pedidos_dia')

        .delete()

        .eq('cliente_id', clienteId)

        .eq('fecha_entrega', fecha);

      if (error) throw error;

      setAgenda((prev) => prev.filter((item) => !(item.cliente_id === clienteId && item.fecha === fecha)));

      if (agendaFechaSeleccionada === fecha && agendaClienteSeleccionado === clienteId) {
        setShowAgendaDayModal(false);
        setAgendaClienteSeleccionado(null);
        setAgendaFechaSeleccionada(null);
        setPedidoItems([]);
      }

      showToast('Pedido eliminado', 'success');

    } catch (err) {

    console.error('Error eliminando pedido del día:', err);

      showToast('No se pudo eliminar el pedido', 'error');

    }

  };



  const cargarPlantillaEnPedido = () => {

    if (plantillaItems.length === 0) {

    showToast('La plantilla está vacía', 'info');

      return;

    }

    setPedidoItems(

      plantillaItems.map((item) => ({

        producto_id: item.producto_id,

        cantidad: parseCantidad(item.cantidad),

      }))

    );

  showToast('Plantilla copiada al pedido del día', 'success');

  };



  const handleSavePedido = async (silent?: boolean) => {

    if (!pedidoClienteId) return;

    const cleanItems = pedidoItems

      .map((item) => ({

        producto_id: item.producto_id,

        cantidad: parseCantidad(item.cantidad),

      }))

      .filter((item) => item.producto_id);



    setSavingPedido(true);

    try {

      const { data: pedidoRow, error: upsertError } = await (supabase as any)

        .from('reventa_pedidos_dia')

        .upsert({ cliente_id: pedidoClienteId, fecha_entrega: pedidoFecha }, { onConflict: 'cliente_id,fecha_entrega' })

        .select('id')

        .maybeSingle();

      if (upsertError) throw upsertError;

      const currentPedidoId = pedidoRow?.id;

    if (!currentPedidoId) throw new Error('No se pudo obtener el pedido del día');

      setPedidoId(currentPedidoId);



      await (supabase as any).from('reventa_pedido_items').delete().eq('pedido_id', currentPedidoId);



      if (cleanItems.length > 0) {

        const payload = cleanItems.map((item) => ({

          pedido_id: currentPedidoId,

          ...item,

        }));

        const { error: insertError } = await (supabase as any).from('reventa_pedido_items').insert(payload);

        if (insertError) throw insertError;

      }



      await fetchPedidoDia(pedidoClienteId, pedidoFecha);

    if (!silent) showToast('Pedido del día guardado', 'success');

      return true;

    } catch (err) {

    console.error('Error guardando pedido del día:', err);

    if (!silent) showToast('No se pudo guardar el pedido del día', 'error');

      return false;

    } finally {

      setSavingPedido(false);

    }

  };



  const abrirEdicionAgenda = (fecha: string, clienteId: string, clientesDia: Array<{ id: string; nombre: string; entregado?: boolean }>) => {
    setActiveTab('clientes');
    setAgendaFechaSeleccionada(fecha);
    setAgendaCurrentDate(fecha);
    setAgendaClienteSeleccionado(clienteId);
    setPedidoFecha(fecha);
    setPedidoClienteId(clienteId);
    setAgendaClientesDia(clientesDia);
    setShowAgendaDayModal(false);

    const clienteData = clientesDia.find((c) => c.id === clienteId);
    setPedidoEntregado(Boolean(clienteData?.entregado));

    void fetchPedidoDia(clienteId, fecha);

    // Llevar el foco al editor fijo para editar sin abrir modales
    requestAnimationFrame(() => {
      pedidoPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const fetchNextMonthPrearmItems = async (clienteId: string) => {
    const range = getNextMonthRange();
    if (!range) return [];

    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id, fecha_entrega, reventa_pedido_items (producto_id, cantidad)')
        .eq('cliente_id', clienteId)
        .gte('fecha_entrega', range.desde)
        .lte('fecha_entrega', range.hasta)
        .order('fecha_entrega')
        .limit(1);
      if (error) throw error;

      const pedido = Array.isArray(data) ? data[0] : null;
      if (!pedido?.reventa_pedido_items) return [];

      return pedido.reventa_pedido_items.map((item: any) => ({
        producto_id: item.producto_id,
        cantidad: parseCantidad(item.cantidad),
      }));
    } catch (err) {
      console.error('Error obteniendo items prearmados del mes siguiente:', err);
      return [];
    }
  };

  const clearNextMonthPedidos = async (clienteId: string) => {
    const range = getNextMonthRange();
    if (!range) return;

    const { data, error } = await (supabase as any)
      .from('reventa_pedidos_dia')
      .select('id')
      .eq('cliente_id', clienteId)
      .gte('fecha_entrega', range.desde)
      .lte('fecha_entrega', range.hasta);
    if (error) throw error;

    const ids = (data ?? []).map((row: any) => row.id).filter(Boolean);
    if (!ids.length) return;

    const { error: deleteItemsError } = await (supabase as any)
      .from('reventa_pedido_items')
      .delete()
      .in('pedido_id', ids);
    if (deleteItemsError) throw deleteItemsError;

    const { error: deletePedidosError } = await (supabase as any)
      .from('reventa_pedidos_dia')
      .delete()
      .in('id', ids);
    if (deletePedidosError) throw deletePedidosError;
  };

  const canEditPrearmadoNextMonth = () => {
    const range = getNextMonthRange();
    if (!range) return false;
    return new Date() < range.startDate;
  };



  const prearmarMesSiguiente = async (
    clienteId?: string,
    overrideItems?: Array<{ producto_id: string; cantidad: number | '' }>
  ) => {
    setPrearmandoMes(true);
    try {

      const { data: plantillas, error: plantillasError } = await (supabase as any)

        .from('reventa_plantillas')

        .select('id, cliente_id, reventa_plantilla_items (producto_id, cantidad)');

      if (plantillasError) throw plantillasError;

      const filtradas = clienteId ? (plantillas ?? []).filter((p: any) => p.cliente_id === clienteId) : plantillas ?? [];

      const plantillaMapOverride: Record<string, Array<{ producto_id: string; cantidad: number | '' }>> = {};

      if (overrideItems && clienteId) {

        plantillaMapOverride[clienteId] = overrideItems;

      }

      let plantillasConItems = filtradas

        .map((p: any) => ({

          ...p,

          reventa_plantilla_items: plantillaMapOverride[p.cliente_id] ?? p.reventa_plantilla_items,

        }))

        .filter((p: any) => Array.isArray(p.reventa_plantilla_items) && p.reventa_plantilla_items.length > 0);



      if (plantillasConItems.length === 0 && clienteId && overrideItems && overrideItems.length > 0) {

        plantillasConItems = [

          {

            cliente_id: clienteId,

            reventa_plantilla_items: overrideItems,

          },

        ];

      }

      if (plantillasConItems.length === 0) {
        if (clienteId) {
          const clienteNombre = clientes.find((c) => c.id === clienteId)?.nombre ?? 'Cliente';
          const defaultProducto = productosOrdenados[0]?.id ?? '';
          setPrearmClienteId(clienteId);
          setPrearmClienteNombre(clienteNombre);
          setEditandoPrearmado(false);
          setPrearmItems(defaultProducto ? [{ producto_id: defaultProducto, cantidad: '' }] : []);
          setShowPrearmModal(true);
          setPrearmandoMes(false);
        } else {
          showToast('No hay plantillas con items para prearmar el mes', 'info');
        }
        return;

      }



      const fechas = getNextMonthDates();

      const existingKey = new Set<string>();

      const { data: pedidosExistentes } = await (supabase as any)

        .from('reventa_pedidos_dia')

        .select('cliente_id, fecha_entrega')

        .gte('fecha_entrega', fechas[0])

        .lte('fecha_entrega', fechas[fechas.length - 1]);

      (pedidosExistentes ?? []).forEach((row: any) => existingKey.add(`${row.cliente_id}-${row.fecha_entrega}`));



      const upsertRows = plantillasConItems.flatMap((p: any) =>

        fechas.map((f) => ({ cliente_id: p.cliente_id, fecha_entrega: f }))

      );



      const { error: upsertError } = await (supabase as any)

        .from('reventa_pedidos_dia')

        .upsert(upsertRows, { onConflict: 'cliente_id,fecha_entrega' });

      if (upsertError) throw upsertError;



      const { data: pedidosCreados, error: pedidosError } = await (supabase as any)

        .from('reventa_pedidos_dia')

        .select('id, cliente_id, fecha_entrega')

        .gte('fecha_entrega', fechas[0])

        .lte('fecha_entrega', fechas[fechas.length - 1]);

      if (pedidosError) throw pedidosError;

      const plantillaMap: Record<string, any[]> = {};

      plantillasConItems.forEach((p: any) => {

        plantillaMap[p.cliente_id] = p.reventa_plantilla_items;

      });



      for (const pedido of pedidosCreados ?? []) {

        const key = `${pedido.cliente_id}-${pedido.fecha_entrega}`;

        if (existingKey.has(key)) continue; // no tocar pedidos ya existentes (pueden estar editados)

        const items = (plantillaMap[pedido.cliente_id] ?? []).map((it: any) => ({

          ...it,

          cantidad: parseCantidad(it.cantidad),

        }));

        if (!items.length) continue;

        const payload = items.map((it: any) => ({

          pedido_id: pedido.id,

          producto_id: it.producto_id,

          cantidad: it.cantidad,

        }));

        const { error: insertItemsError } = await (supabase as any)

          .from('reventa_pedido_items')

          .insert(payload);

        if (insertItemsError) throw insertItemsError;

      }



      await Promise.all([fetchAgenda(), pedidoClienteId && fetchPedidoDia(pedidoClienteId, pedidoFecha)]);
      // Marcar en cache que estos clientes ya tienen el mes siguiente prearmado
      const idsMarcados: string[] = clienteId
        ? [clienteId]
        : Array.from(new Set(plantillasConItems.map((p: any) => p.cliente_id as string)));
      setPrearmadoNextMonth((prev) => {
        const clone: Record<string, boolean> = { ...prev };
        idsMarcados.forEach((id) => {
          if (id) clone[id] = true;
        });
        return clone;
      });
      showToast('Mes prearmado correctamente', 'success');
    } catch (err) {
      console.error('Error prearmando mes siguiente:', err);
      showToast('No se pudo prearmar el mes siguiente', 'error');
    } finally {

      setPrearmandoMes(false);

    }

  };



  const fetchAgenda = useCallback(async () => {

    try {

      const start = new Date(agendaMesBase.getFullYear(), agendaMesBase.getMonth(), 1);

      const end = new Date(agendaMesBase.getFullYear(), agendaMesBase.getMonth() + 1, 0);

      const desdeStr = formatDate(start);

      const hastaStr = formatDate(end);

      const { data, error } = await (supabase as any)

        .from('reventa_pedidos_dia')

        .select('fecha_entrega, cliente_id, entregado, cliente:reventa_clientes(nombre), reventa_pedido_items(cantidad, reventa_productos(precio))')

        .gte('fecha_entrega', desdeStr)

        .lte('fecha_entrega', hastaStr)

        .order('fecha_entrega', { ascending: true });

      if (error) throw error;

      const items =

        data?.map((row: any) => ({

          fecha: row.fecha_entrega,

          cliente: row.cliente?.nombre ?? 'Cliente',

          cliente_id: row.cliente_id,

          entregado: row.entregado,

          items: row.reventa_pedido_items ?? [],

        })) ?? [];

      setAgenda(items);

    } catch (err) {

      console.error('Error cargando agenda:', err);

    }

  }, [agendaMesBase]);



  useEffect(() => {

    if (activeTab === 'agenda') {

      void fetchAgenda();

    }

  }, [activeTab, agendaMesBase, fetchAgenda]);



  useEffect(() => {

    if (activeTab === 'agenda' && agendaView === 'dia') {

      const fecha = agendaFechaSeleccionada ?? formatDate(new Date());

      setAgendaCurrentDate(fecha);

      setAgendaFechaSeleccionada(fecha);

      const clientesDia = agenda.filter((a) => a.fecha === fecha).map((a) => ({

        id: a.cliente_id,

        nombre: a.cliente,

        entregado: a.entregado,

      }));

      setAgendaClientesDia(clientesDia);

    }

  }, [activeTab, agendaView, agenda, agendaFechaSeleccionada]);





  if (!isDeveloper) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <X className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-3xl font-bold text-primary-dark dark:text-dark-text mb-2">
            Sección exclusiva para desarrolladores
          </h1>
          <p className="text-primary-dark dark:text-dark-text-secondary">
            No tenés permisos para acceder a esta sección.
          </p>
        </div>
      </div>
    );
  }

  return (

    <div className="mx-auto max-w-5xl space-y-8">

      <div className="card space-y-3">

        <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Reventa</p>

        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Gestión de clientes revendedores</h1>

        <div className="flex flex-wrap gap-3 pt-2">

          {[
            { key: 'clientes', label: 'Clientes' },
            { key: 'egresos', label: 'Egresos' },
            { key: 'rendiciones', label: 'Rendiciones' },
          ].map((tab) => (

            <button

              key={tab.key}

              type="button"

              onClick={() => setActiveTab(tab.key as any)}

              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${

                activeTab === tab.key

                  ? 'bg-primary text-white shadow'

                  : 'border border-primary/30 text-primary-dark hover:bg-primary/10 dark:text-white'

              }`}

            >

              {tab.label}

            </button>

          ))}

        </div>

      </div>



      {activeTab === 'productos' && (

        <section className="card space-y-4">

          <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Productos</p>

          <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Catálogo para revendedores</h2>

          <div className="rounded-xl border border-primary-darker/30 bg-primary-light/5 p-0 dark:border-dark-border dark:bg-dark-card">

            {loadingProductos ? (

              <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando productos de reventa...</p>

            ) : productos.length === 0 ? (

              <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay productos configurados.</p>

            ) : (

              <div className="overflow-x-auto">

                <table className="w-full text-sm">

                  <thead>

                    <tr className="border-b border-primary-darker/20 dark:border-dark-border bg-white/70 dark:bg-dark-hover">

                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Producto</th>

                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Precio revendedor</th>

                    </tr>

                  </thead>

                  <tbody>

                    {productos.map((producto) => (

                      <tr

                        key={producto.id}

                        className="border-b border-primary-darker/10 last:border-b-0 dark:border-dark-border hover:bg-primary/10 dark:hover:bg-dark-hover"

                      >

                        <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">{producto.nombre}</td>

                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(producto.precio)}</td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            )}

          </div>

        </section>

      )}

      
      {activeTab === 'clientes' && (
        <section className="space-y-6">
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
              <input
                type="text"
                placeholder="Buscar cliente..."
                className="input-field max-w-xs"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="divide-y divide-primary/10 rounded-xl border border-primary/20 bg-primary-light/5 dark:divide-dark-border dark:border-dark-border dark:bg-dark-card">
              {(() => {
                const grouped: Record<string, typeof clientes> = {};
                clientesFiltrados.forEach((cli) => {
                  const letter = (cli.nombre?.[0]?.toUpperCase() ?? '#');
                  if (!grouped[letter]) grouped[letter] = [];
                  grouped[letter].push(cli);
                });
                const entries = Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b, 'es'));
                return entries.length === 0 ? (
                  <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay clientes.</p>
                ) : (
                  entries.map(([letter, list]) => (
                    <details key={letter} className="group" open={false}>
                      <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-primary-dark dark:text-white">
                        <span className="text-lg font-semibold">{letter}</span>
                        <span className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                          {list.length} cliente{list.length === 1 ? '' : 's'}
                        </span>
                      </summary>
                      <div className="grid gap-2 px-4 pb-4 md:grid-cols-2 lg:grid-cols-3">
                        {list
                          .slice()
                          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                          .map((cliente) => {
                            const saldo = pagosBalance[cliente.id] ?? 0;
                            const saldoLabel =
                              Math.abs(saldo) < 0.01
                                ? 'Sin saldo'
                                : saldo > 0
                                ? `A favor ${formatCurrency(saldo)}`
                                : `Deuda ${formatCurrency(Math.abs(saldo))}`;
                            const hasPrearm = prearmadoNextMonth[cliente.id] ?? false;
                            return (
                              <div
                                key={cliente.id}
                                className="rounded-xl border border-primary/15 bg-white p-3 shadow-sm dark:border-dark-border dark:bg-dark-card"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="font-semibold text-primary-dark dark:text-white">{cliente.nombre}</p>
                                    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                                      <span
                                        className={`rounded-full px-2 py-1 font-semibold ${
                                          saldo > 0
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'
                                            : saldo < 0
                                            ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200'
                                            : 'bg-primary/10 text-primary-dark dark:bg-dark-hover dark:text-white'
                                        }`}
                                      >
                                        {saldoLabel}
                                      </span>
                                      <span
                                        className={`rounded-full px-2 py-1 font-semibold ${
                                          hasPrearm
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'
                                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-100'
                                        }`}
                                      >
                                        {hasPrearm ? 'Prearmado próximo mes' : 'Sin prearmar mes siguiente'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    className="btn-primary"
                                    onClick={() => {
                                      setPedidoClienteId(cliente.id);
                                      setAgendaClienteSeleccionado(cliente.id);
                                      setPlantillaClienteId(cliente.id);
                                      const hoy = formatDate(new Date());
                                      setPedidoFecha(hoy);
                                      void fetchPedidoDia(cliente.id, hoy);
                                      void fetchPlantilla(cliente.id);
                                      pedidoPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                    }}
                                  >
                                    Entregar pedido
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void openPrearmModal(cliente, hasPrearm)}
                                    className="btn-secondary"
                                  >
                                    {hasPrearm ? 'Editar prearmado' : 'Prearmar mes'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </details>
                  ))
                );
              })()}
            </div>
          </div>

          <section ref={pedidoPanelRef} className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Pedido del día
                </p>
                <h3 className="text-xl font-semibold text-primary-dark dark:text-white">Editor rápido</h3>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setPedidoItems([]);
                    setPedidoId(null);
                    setPedidoEntregado(false);
                  }}
                  disabled={savingPedido || loadingPedido}
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => void handleSavePedido()}
                  disabled={savingPedido || loadingPedido || !pedidoClienteId}
                >
                  {savingPedido ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/15 bg-primary-light/10 px-3 py-2 text-xs sm:text-sm dark:border-dark-border dark:bg-dark-card/40">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  pedidoEntregado
                    ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-100'
                }`}
              >
                {pedidoEntregado ? 'Entregado' : 'Pendiente'}
              </span>
              <span className="text-primary-dark dark:text-white">Items: {pedidoItems.length}</span>
              <span className="text-primary-dark dark:text-white">Total: {formatCurrency(totalPedidoPanel)}</span>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="label-field">Fecha</label>
                  <button
                    type="button"
                    className="text-xs text-primary hover:underline dark:text-white"
                    onClick={() => {
                      const hoy = formatDate(new Date());
                      setPedidoFecha(hoy);
                      if (pedidoClienteId) {
                        void fetchPedidoDia(pedidoClienteId, hoy);
                      }
                    }}
                  >
                    Hoy
                  </button>
                </div>
                <input
                  type="date"
                  className="input-field"
                  value={pedidoFecha}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPedidoFecha(val);
                    if (pedidoClienteId && val) {
                      void fetchPedidoDia(pedidoClienteId, val);
                    }
                  }}
                />
              </div>
              <div className="space-y-1">
                <label className="label-field">Cliente</label>
                <select
                  className="input-field"
                  value={pedidoClienteId ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPedidoClienteId(val || null);
                    setPlantillaClienteId(val || null);
                    if (val && pedidoFecha) {
                      void fetchPedidoDia(val, pedidoFecha);
                      void fetchPlantilla(val);
                    }
                  }}
                >
                  <option value="">Selecciona cliente</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  className="btn-secondary flex-1"
                  onClick={cargarPlantillaEnPedido}
                  disabled={!pedidoClienteId || plantillaItems.length === 0}
                >
                  Aplicar plantilla del cliente
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={addPedidoItemRow}
                  disabled={pedidoEntregado}
                >
                  + Producto
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
              <table className="min-w-full text-sm">
                <thead className="bg-primary/5 dark:bg-dark-hover">
                  <tr className="text-left text-primary-dark dark:text-white">
                    <th className="px-4 py-2 font-semibold">Producto</th>
                    <th className="px-4 py-2 font-semibold">Cantidad</th>
                    <th className="px-4 py-2 font-semibold">Precio</th>
                    <th className="px-4 py-2 font-semibold">Subtotal</th>
                    <th className="px-4 py-2 text-right font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {pedidoItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-3 text-primary-dark/70 dark:text-dark-text-secondary">
                        Sin productos cargados.
                      </td>
                    </tr>
                  ) : (
                    pedidoItems.map((item, index) => {
                      const producto = productosOrdenados.find((p) => p.id === item.producto_id);
                      const cantidad = parseCantidad(item.cantidad);
                      const subtotal = cantidad * (producto?.precio ?? 0);
                      return (
                        <tr key={index} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-4 py-2">
                            <select
                              className="input-field"
                              value={item.producto_id}
                              onChange={(e) => updatePedidoItem(index, 'producto_id', e.target.value)}
                              disabled={pedidoEntregado}
                            >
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
                              step={0.01}
                              className="input-field"
                              value={item.cantidad}
                              onChange={(e) => updatePedidoItem(index, 'cantidad', e.target.value)}
                              disabled={pedidoEntregado}
                            />
                          </td>
                          <td className="px-4 py-2 text-primary-dark dark:text-white">
                            {formatCurrency(producto?.precio ?? 0)}
                          </td>
                          <td className="px-4 py-2 text-primary-dark dark:text-white">
                            {formatCurrency(subtotal)}
                          </td>
                          <td className="px-4 py-2 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-3 py-1.5 text-sm font-semibold text-primary-dark transition hover:bg-primary/10 hover:border-primary disabled:opacity-50 dark:border-dark-border dark:text-white dark:hover:bg-dark-hover"
                                onClick={() => undefined}
                                disabled={pedidoEntregado}
                                title="Editar fila"
                              >
                                <Pencil className="h-4 w-4" />
                                Editar
                              </button>
                              <button
                                type="button"
                                className="inline-flex items-center gap-2 rounded-full border border-red-500 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 hover:border-red-600 disabled:opacity-50 dark:border-red-500/70 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/30"
                                onClick={() => removePedidoItem(index)}
                                disabled={pedidoEntregado}
                              >
                                <Trash2 className="h-4 w-4" />
                                Eliminar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-primary-dark dark:text-white">
                Total: {formatCurrency(totalPedidoPanel)}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setPedidoItems([])}
                  disabled={savingPedido || loadingPedido}
                >
                  Vaciar
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => void handleSavePedido()}
                  disabled={savingPedido || loadingPedido || !pedidoClienteId}
                >
                  {savingPedido ? 'Guardando...' : 'Guardar pedido'}
                </button>
              </div>
            </div>
          </section>
      </section>
    )}

      {activeTab === 'egresos' && (
        <section className="space-y-6">
          <div className="card space-y-4">
            <div>
              <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Egresos</p>
              <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Registrar egreso</h2>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <label className="label-field">Fecha</label>
                <input type="date" className="input-field" value={egresoFecha} onChange={(e) => setEgresoFecha(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="label-field">Concepto</label>
                <select className="input-field" value={egresoConcepto} onChange={(e) => setEgresoConcepto(e.target.value)}>
                  <option>Insumos Casa Central</option>
                  <option>Insumos Cantina</option>
                  <option>Otros egresos</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="label-field">Monto</label>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  className="input-field"
                  value={egresoMonto}
                  onChange={(e) => setEgresoMonto(e.target.value)}
                  placeholder="0,00"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" className="btn-primary" onClick={() => void handleRegistrarEgreso()} disabled={savingEgreso}>
                {savingEgreso ? 'Guardando...' : 'Registrar egreso'}
              </button>
            </div>
          </div>

          <div className="card space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <label className="label-field">Desde</label>
                <input type="date" className="input-field" value={rendicionDesde} onChange={(e) => setRendicionDesde(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="label-field">Hasta</label>
                <input type="date" className="input-field" value={rendicionHasta} onChange={(e) => setRendicionHasta(e.target.value)} />
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void fetchEgresos(rendicionDesde, rendicionHasta)}
              >
                Actualizar lista
              </button>
            </div>
            <div className="rounded-xl border border-primary/20 bg-primary-light/5 dark:border-dark-border dark:bg-dark-card">
              {egresosListado.length === 0 ? (
                <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Sin egresos en el rango.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-primary-dark dark:text-white">
                      <th className="px-4 py-2 font-semibold">Fecha</th>
                      <th className="px-4 py-2 font-semibold">Concepto</th>
                      <th className="px-4 py-2 font-semibold">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {egresosListado.map((eg) => (
                      <tr key={eg.id} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{eg.fecha}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{eg.concepto}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(eg.monto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'rendiciones' && (
        <section className="space-y-6">
          <div className="card space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label className="label-field">Desde</label>
                <input type="date" className="input-field" value={rendicionDesde} onChange={(e) => setRendicionDesde(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="label-field">Hasta</label>
                <input type="date" className="input-field" value={rendicionHasta} onChange={(e) => setRendicionHasta(e.target.value)} />
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  void fetchRendiciones(rendicionDesde, rendicionHasta);
                  void fetchEgresos(rendicionDesde, rendicionHasta);
                }}
              >
                Recalcular
              </button>
            </div>
            <div className="rounded-xl border border-primary/20 bg-primary-light/5 dark:border-dark-border dark:bg-dark-card">
              {loadingRendiciones ? (
                <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Calculando...</p>
              ) : rendicionDias.length === 0 ? (
                <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Sin movimientos en el rango.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-primary-dark dark:text-white">
                      <th className="px-4 py-2 font-semibold">Fecha</th>
                      <th className="px-4 py-2 font-semibold">Ingresos</th>
                      <th className="px-4 py-2 font-semibold">Egresos</th>
                      <th className="px-4 py-2 font-semibold">Rendición neta</th>
                      <th className="px-4 py-2 font-semibold">Acumulado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rendicionDias.map((row) => (
                      <tr key={row.fecha} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{row.fecha}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(row.ingresos)}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(row.egresos)}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(row.neto)}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(row.acumulado)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'agenda' && (

        <section className="card space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary px-3"
                onClick={() =>
                  setAgendaMesBase((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                }
              >
                {'<'}
              </button>

              <div className="rounded-md border border-primary/20 px-3 py-2 text-sm font-semibold text-primary-dark dark:text-white">
                {monthLabel}
              </div>

              <button
                type="button"
                className="btn-secondary px-3"
                onClick={() =>
                  setAgendaMesBase((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                }
              >
                {'>'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={`btn-secondary ${agendaView === 'mes' ? 'ring-2 ring-primary' : ''}`}
                onClick={() => setAgendaView('mes')}
              >
                Mes
              </button>
              <button
                type="button"
                className={`btn-secondary ${agendaView === 'semana' ? 'ring-2 ring-primary' : ''}`}
                onClick={() => setAgendaView('semana')}
              >
                Semana
              </button>
              <button
                type="button"
                className={`btn-secondary ${agendaView === 'dia' ? 'ring-2 ring-primary' : ''}`}
                onClick={() => setAgendaView('dia')}
              >
                Día
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const hoy = formatDate(new Date());
                  setAgendaCurrentDate(hoy);
                  setAgendaFechaSeleccionada(hoy);
                }}
              >
                Hoy
              </button>
            </div>
          </div>

          {weeklySummary.length > 0 && (

            <div className="rounded-xl border border-primary-darker/30 bg-primary-light/5 p-4 text-sm dark:border-dark-border dark:bg-dark-card">

              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary-dark/70 dark:text-dark-text-secondary">

                Resumen semanal

              </p>

              <div className="flex flex-wrap gap-3">

                {weeklySummary.map((w) => (

                  <div

                    key={w.key}

                    className="rounded-lg border border-primary/20 px-3 py-2 text-primary-dark shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:text-white cursor-pointer"

                    onClick={() => {

                      const firstMonthDay = new Date(agendaMesBase.getFullYear(), agendaMesBase.getMonth(), 1);

                      const firstWeekday = (firstMonthDay.getDay() + 6) % 7; // lunes=0

                      const startDay = 1 - firstWeekday + (w.weekNumber - 1) * 7;

                      const startDate = new Date(agendaMesBase.getFullYear(), agendaMesBase.getMonth(), startDay);

                      const dateStr = formatDate(startDate);

                      setAgendaCurrentDate(dateStr);

                      setAgendaFechaSeleccionada(dateStr);

                      setAgendaView('semana');

                    }}

                  >

                    <p className="text-xs uppercase tracking-[0.2em]">Semana {w.weekNumber}</p>

                    <p className="font-semibold">{w.pedidos} pedidos</p>

                    <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">

                      Entregados: {w.entregados} • Pendientes: {w.pendientes}

                    </p>

                    {w.pedidos === 0 && (

                      <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">Sin pedidos</p>

                    )}

                    <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">

                      Monto: {formatCurrency(w.monto)}

                    </p>

                  </div>

                ))}

              </div>

            </div>

          )}



          <div className="overflow-visible">

            {agendaView === 'mes' && (

              <>

                <div className="grid grid-cols-7 text-xs font-semibold uppercase tracking-[0.2em] text-primary-dark/70 dark:text-dark-text-secondary">

                  {['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'].map((d) => (

                    <div key={d} className="px-2 py-1 text-center">

                      {d}

                    </div>

                  ))}

                </div>

                <div className="grid grid-cols-7 gap-2">

                  {monthDays.map((day, idx) =>

                    day.day === 0 ? (

                      <div key={`empty-${idx}`} className="rounded-xl border border-transparent p-3" />

                    ) : (

                      <button

                        key={day.date}

                        type="button"

                        className={`flex h-full flex-col rounded-xl border p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${

                          day.info?.count

                            ? 'border-primary/40 bg-primary-light/5 dark:border-dark-border dark:bg-dark-card'

                            : 'border-primary/15 bg-white dark:border-dark-border/40 dark:bg-dark-card/50'

                        }`}

                        onClick={() => {

                          const clientesDia = day.info?.clientes ?? [];

                          setAgendaFechaSeleccionada(day.date);

                          setAgendaCurrentDate(day.date);

                          setAgendaClientesDia(clientesDia);

                          void fetchPagosAlertas(day.date);

                          setShowAgendaDayModal(true);

                        }}

                      >

                        <div className="flex items-center justify-between">

                          <span className="text-xl font-bold text-primary-dark dark:text-white">{day.day}</span>

                          {day.info?.count ? (

                            <span

                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${

                                day.info.clientes.every((c) => c.entregado)

                                  ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'

                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200'

                              }`}

                            >

                              {day.info.count} pedidos

                            </span>

                          ) : null}

                        </div>

                        <div className="mt-2 space-y-1 text-xs text-primary-dark/80 dark:text-dark-text-secondary">

                          <p>{(day.info?.clientes.length ?? 0)} clientes</p>

                          <p>{day.info ? `${day.info.totalProductos} productos` : '0 productos'}</p>

                          <p>Total: {formatCurrency(day.info?.totalMonto ?? 0)}</p>

                        </div>

                      </button>

                    )

                  )}

                </div>

              </>

            )}



            {agendaView === 'semana' && (

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">

                {weekDays.map((day) => (

                  <button

                    key={day.date}

                    type="button"

                    className={`flex flex-col rounded-xl border p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${

                      day.info?.count

                        ? 'border-primary/40 bg-primary-light/5 dark:border-dark-border dark:bg-dark-card'

                        : 'border-primary/15 bg-white dark:border-dark-border/40 dark:bg-dark-card/50'

                    }`}

                        onClick={() => {

                          const clientesDia = day.info?.clientes ?? [];

                          setAgendaFechaSeleccionada(day.date);

                          setAgendaCurrentDate(day.date);

                          setAgendaClientesDia(clientesDia);

                          void fetchPagosAlertas(day.date);

                          setShowAgendaDayModal(true);

                        }}

                  >

                    <div className="flex items-center justify-between">

                      <span className="text-lg font-bold text-primary-dark dark:text-white">{day.label}</span>

                      {day.info?.count ? (

                        <span

                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${

                            day.info.clientes.every((c) => c.entregado)

                              ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'

                              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200'

                          }`}

                        >

                          {day.info.count} pedidos

                        </span>

                      ) : null}

                    </div>

                    <div className="mt-2 space-y-1 text-xs text-primary-dark/80 dark:text-dark-text-secondary">

                      <p>{(day.info?.clientes.length ?? 0)} clientes</p>

                      <p>{day.info ? `${day.info.totalProductos} productos` : '0 productos'}</p>

                      <p>Total: {formatCurrency(day.info?.totalMonto ?? 0)}</p>

                    </div>

                  </button>

                ))}

              </div>

            )}



            {agendaView === 'dia' && (

              <div className="rounded-xl border border-primary/20 bg-primary-light/5 p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">

                <div className="mb-3 flex items-center justify-between">

                  <div>

                    <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/70 dark:text-dark-text-secondary">Día seleccionado</p>

                    <h3 className="text-xl font-semibold text-primary-dark dark:text-white">

                      {(() => {

                        const d = agendaFechaSeleccionada ?? agendaCurrentDate;

                        const dateObj = d ? new Date(d) : new Date();

                        return new Intl.DateTimeFormat('es-AR', {

                          weekday: 'long',

                          day: 'numeric',

                          month: 'long',

                        }).format(dateObj);

                      })()}

                    </h3>

                  </div>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      if (!agendaFechaSeleccionada || !agendaClientesDia.length) return;
                      const first = agendaClientesDia[0];
                      abrirEdicionAgenda(agendaFechaSeleccionada, first.id, agendaClientesDia);
                    }}
                    disabled={!agendaClientesDia.length}
                  >
                    Editar/entregar
                  </button>

                </div>

                {agendaClientesDia.length === 0 ? (

                  <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Sin pedidos para este día.</p>

                ) : (

                  <div className="space-y-2">

                    {agendaClientesDia.map((c) => (

                      <div

                        key={c.id}

                        className={`flex items-center justify-between rounded-lg border px-3 py-2 ${

                          c.entregado

                            ? 'border-green-200 bg-green-50 dark:border-green-800/60 dark:bg-green-900/30'

                            : 'border-primary/20 bg-white dark:border-dark-border dark:bg-dark-card'

                        }`}

                      >

                        <div>

                          <p className="font-semibold text-primary-dark dark:text-white">{c.nombre}</p>

                          <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">

                            {c.entregado ? 'Entregado' : 'Pendiente'}

                          </p>

                          {pagosAlertas[c.id] && pagosAlertas[c.id].length > 0 && (
                            <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                              <p className="font-semibold">Alerta de pago</p>
                              {pagosAlertas[c.id].map((al) => (
                                <p key={al.id}>
                                  {al.monto >= 0
                                    ? `Saldo a favor ${formatCurrency(al.monto)}`
                                    : `Deuda ${formatCurrency(Math.abs(al.monto))}`}
                                  {al.nota ? ` · ${al.nota}` : ''}
                                  {` (registrado ${al.pedido_fecha})`}
                                </p>
                              ))}
                            </div>
                          )}

                        </div>

                        <div className="flex items-center gap-2">

                          <button

                            type="button"

                            className="rounded-md border border-primary/30 p-2 text-primary-dark hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/20 dark:text-white dark:hover:bg-white/10"

                            onClick={() => {

                              abrirEdicionAgenda(agendaFechaSeleccionada ?? agendaCurrentDate, c.id, agendaClientesDia);

                              setAgendaClienteSeleccionado(c.id);

                            }}

                            disabled={!!c.entregado}

                            title="Editar pedido"

                          >

                            <Pencil className="h-4 w-4" />

                          </button>

                          <button

                            type="button"

                            className="rounded-md border border-red-300 p-2 text-red-600 hover:bg-red-50 dark:border-red-600/40 dark:text-red-400 dark:hover:bg-red-600/10"

                            onClick={() =>

                              setDeletePedidoTarget({

                                clienteId: c.id,

                                fecha: agendaFechaSeleccionada ?? agendaCurrentDate,

                              })

                            }

                            title="Eliminar pedido"

                          >

                            <Trash2 className="h-4 w-4" />

                          </button>

                        </div>

                      </div>

                    ))}

                  </div>

                )}

              </div>

            )}

          </div>

        </section>

      )}

      {showPrearmModal &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                    {editandoPrearmado ? `Editar pedido de ${prearmMesLabel}` : `Prearmar mes de ${prearmMesLabel}`}
                  </h3>
                  <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">{prearmClienteNombre}</p>
                </div>
                <button
                  type="button"
                  onClick={closePrearmModal}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-primary-darker/20 dark:border-dark-border bg-white/70 dark:bg-dark-hover">
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Producto</th>
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Cantidad</th>
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Precio</th>
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Subtotal</th>
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prearmItems.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-3 text-primary-dark/70 dark:text-dark-text-secondary">
                          Sin productos. Agreg items para prearmar.
                        </td>
                      </tr>
                    ) : (
                      prearmItems.map((item, index) => {
                        const prod = productos.find((p) => p.id === item.producto_id);
                        return (
                          <tr
                            key={`${item.producto_id}-${index}`}
                            className="border-b border-primary-darker/10 last:border-b-0 dark:border-dark-border hover:bg-primary/10 dark:hover:bg-dark-hover"
                          >
                            <td className="px-4 py-2">
                              <select
                                className="input-field"
                                value={item.producto_id}
                                onChange={(e) => updatePrearmItem(index, 'producto_id', e.target.value)}
                              >
                                {productosOrdenados.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.nombre}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-2">
                              <input
                                type="number"
                                min={0}
                                step={0.01}
                                className="input-field"
                                value={item.cantidad}
                                onChange={(e) => updatePrearmItem(index, 'cantidad', e.target.value)}
                              />
                            </td>
                            <td className="px-4 py-2 text-primary-dark dark:text-white">{prod ? formatCurrency(prod.precio) : '--'}</td>
                            <td className="px-4 py-2 text-primary-dark dark:text-white">
                              {prod
                                ? formatCurrency(
                                    (item.cantidad === '' ? 0 : parseCantidad(item.cantidad)) * Number(prod.precio ?? 0)
                                  )
                                : '--'}
                            </td>
                            <td className="px-4 py-2">
                              <button type="button" className="btn-secondary" onClick={() => removePrearmItem(index)}>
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

              <div className="mt-4 flex flex-wrap justify-between gap-3">
                <button type="button" className="btn-secondary" onClick={addPrearmItemRow}>
                  Agregar producto
                </button>

                <div className="flex gap-3">
                  <span className="self-center text-sm font-semibold text-primary-dark dark:text-white">
                    Total: {formatCurrency(prearmTotal)}
                  </span>

                  <button type="button" className="btn-secondary" onClick={closePrearmModal}>
                    Cancelar
                  </button>

                  <button type="button" className="btn-primary" onClick={handleConfirmPrearm} disabled={prearmandoMes}>
                    {editandoPrearmado
                      ? prearmandoMes
                        ? 'Actualizando...'
                        : `Actualizar ${prearmMesLabel}`
                      : prearmandoMes
                        ? 'Prearmando...'
                        : `Prearmar mes de ${prearmMesLabel}`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      }



      {showAddModal && isDeveloper &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Nuevo cliente revendedor</h3>
                <button
                  type="button"
                  onClick={() => !submitting && setShowAddModal(false)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleAgregar} className="space-y-4">
                <div>
                  <label className="label-field">Nombre</label>
                  <input
                    type="text"
                    className="input-field"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    disabled={submitting}
                    placeholder="Ej: FREDY"
                    autoFocus
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => !submitting && setShowAddModal(false)}
                    className="btn-secondary"
                    disabled={submitting}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={submitting || !newName.trim()}
                  >
                    {submitting ? 'Guardando...' : 'Agregar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      }

      {deleteTarget && isDeveloper &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Eliminar cliente</h3>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                ¿Confirmas eliminar {deleteTarget.nombre}? Esta acción no se puede deshacer.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="btn-secondary"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={performDelete}
                  className="btn-danger"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        )
      }



      
      {showAgendaDayModal && agendaFechaSeleccionada &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-5xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">Pedidos del día</p>
                  <h3 className="text-lg font-semibold text-primary-dark dark:text-white">{agendaFechaSeleccionada}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAgendaDayModal(false)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {agendaClientesDia.length === 0 ? (
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Sin pedidos para este día.</p>
              ) : (
                <div className="grid max-h-[70vh] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                  {agendaClientesDia.map((cli) => (
                    <div
                      key={cli.id}
                      className={`flex flex-col justify-between rounded-xl border p-3 shadow-sm transition hover:shadow-md ${
                        cli.entregado
                          ? 'border-green-200 bg-green-50 dark:border-green-800/60 dark:bg-green-900/30'
                          : 'border-primary/20 bg-primary-light/5 dark:border-dark-border dark:bg-dark-card'
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="font-semibold text-primary-dark dark:text-white">{cli.nombre}</p>
                        <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                          {cli.entregado ? 'Entregado' : 'Pendiente'}
                        </p>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="rounded-md border border-primary/30 p-2 text-primary-dark hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/20 dark:text-white dark:hover:bg-white/10"
                          onClick={() => {
                            abrirEdicionAgenda(agendaFechaSeleccionada, cli.id, agendaClientesDia);
                            setShowAgendaDayModal(false);
                          }}
                          disabled={!!cli.entregado}
                          title="Editar pedido"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className="rounded-md border border-red-300 p-2 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-600/40 dark:text-red-400 dark:hover:bg-red-600/10"
                          onClick={() => setDeletePedidoTarget({ clienteId: cli.id, fecha: agendaFechaSeleccionada })}
                          title="Eliminar pedido"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        {!cli.entregado && (
                        <button
                          type="button"
                          className="btn-primary px-3 py-2 text-sm"
                          onClick={async () => {
                            if (!agendaFechaSeleccionada) return;
                            setAgendaFechaSeleccionada(agendaFechaSeleccionada);
                            setAgendaClienteSeleccionado(cli.id);
                            setPedidoClienteId(cli.id);
                            await fetchPedidoDia(cli.id, agendaFechaSeleccionada);
                            setShowAgendaDayModal(false);
                            setPagoEntregaMonto('');
                            setPagoEntregaNota('');
                            setConfirmEntregaOpen(true);
                          }}
                          title="Entregar pedido"
                        >
                          Entregar
                        </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      }



      {activeTab === 'agenda' && (
        <section ref={pedidoPanelRef} className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                Pedido del día
              </p>
              <h3 className="text-xl font-semibold text-primary-dark dark:text-white">Editor rápido</h3>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setPedidoItems([]);
                  setPedidoId(null);
                  setPedidoEntregado(false);
                }}
                disabled={savingPedido || loadingPedido}
              >
                Limpiar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleSavePedido()}
                disabled={savingPedido || loadingPedido || !pedidoClienteId}
              >
                {savingPedido ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/15 bg-primary-light/10 px-3 py-2 text-xs sm:text-sm dark:border-dark-border dark:bg-dark-card/40">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                pedidoEntregado
                  ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-100'
              }`}
            >
              {pedidoEntregado ? 'Entregado' : 'Pendiente'}
            </span>
            <span className="text-primary-dark dark:text-white">Items: {pedidoItems.length}</span>
            <span className="text-primary-dark dark:text-white">Total: {formatCurrency(totalPedidoPanel)}</span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="label-field">Fecha</label>
                <button
                  type="button"
                  className="text-xs text-primary hover:underline dark:text-white"
                  onClick={() => {
                    const hoy = formatDate(new Date());
                    setPedidoFecha(hoy);
                    if (pedidoClienteId) {
                      void fetchPedidoDia(pedidoClienteId, hoy);
                    }
                  }}
                >
                  Hoy
                </button>
              </div>
              <input
                type="date"
                className="input-field"
                value={pedidoFecha}
                onChange={(e) => {
                  const val = e.target.value;
                  setPedidoFecha(val);
                  if (pedidoClienteId && val) {
                    void fetchPedidoDia(pedidoClienteId, val);
                  }
                }}
              />
            </div>
            <div className="space-y-1">
              <label className="label-field">Cliente</label>
              <select
                className="input-field"
                value={pedidoClienteId ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setPedidoClienteId(val || null);
                  setPlantillaClienteId(val || null);
                  if (val && pedidoFecha) {
                    void fetchPedidoDia(val, pedidoFecha);
                  }
                }}
              >
                <option value="">Selecciona cliente</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <button
                type="button"
                className="btn-secondary flex-1"
                onClick={cargarPlantillaEnPedido}
                disabled={!pedidoClienteId || plantillaItems.length === 0}
              >
                Aplicar plantilla del cliente
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={addPedidoItemRow}
                disabled={pedidoEntregado}
              >
                + Producto
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-primary/20 dark:border-dark-border">
            <table className="min-w-full text-sm">
              <thead className="bg-primary/5 dark:bg-dark-hover">
                <tr className="text-left text-primary-dark dark:text-white">
                  <th className="px-4 py-2 font-semibold">Producto</th>
                  <th className="px-4 py-2 font-semibold">Cantidad</th>
                  <th className="px-4 py-2 font-semibold">Precio</th>
                  <th className="px-4 py-2 font-semibold">Subtotal</th>
                  <th className="px-4 py-2 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pedidoItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-3 text-primary-dark/70 dark:text-dark-text-secondary"
                    >
                      Sin productos cargados.
                    </td>
                  </tr>
                ) : (
                  pedidoItems.map((item, index) => {
                    const producto = productosOrdenados.find((p) => p.id === item.producto_id);
                    const cantidad = parseCantidad(item.cantidad);
                    const subtotal = cantidad * (producto?.precio ?? 0);
                    return (
                      <tr key={index} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2">
                          <select
                            className="input-field"
                            value={item.producto_id}
                            onChange={(e) => updatePedidoItem(index, 'producto_id', e.target.value)}
                            disabled={pedidoEntregado}
                          >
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
                            step={0.01}
                            className="input-field"
                            value={item.cantidad}
                            onChange={(e) => updatePedidoItem(index, 'cantidad', e.target.value)}
                            disabled={pedidoEntregado}
                          />
                        </td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">
                          {formatCurrency(producto?.precio ?? 0)}
                        </td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">
                          {formatCurrency(subtotal)}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              className="inline-flex items-center gap-2 rounded-full border border-primary/60 bg-white px-3 py-1.5 text-sm font-semibold text-primary-dark transition hover:bg-primary/10 hover:border-primary disabled:opacity-50 dark:border-white/40 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
                              onClick={() => undefined}
                              disabled={pedidoEntregado}
                              title="Editar fila"
                            >
                              <Pencil className="h-4 w-4" />
                              Editar
                            </button>
                            <button
                              type="button"
                              className="inline-flex items-center gap-2 rounded-full border border-red-500 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 hover:border-red-600 disabled:opacity-50 dark:border-red-500/70 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/30"
                              onClick={() => removePedidoItem(index)}
                              disabled={pedidoEntregado}
                            >
                              <Trash2 className="h-4 w-4" />
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-primary-dark dark:text-white">
              Total: {formatCurrency(totalPedidoPanel)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setPedidoItems([])}
                disabled={savingPedido || loadingPedido}
              >
                Vaciar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleSavePedido()}
                disabled={savingPedido || loadingPedido || !pedidoClienteId}
              >
                {savingPedido ? 'Guardando...' : 'Guardar pedido'}
              </button>
            </div>
          </div>
        </section>
      )}

      {deletePedidoTarget &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Eliminar pedido</h3>
                <button
                  type="button"
                  onClick={() => setDeletePedidoTarget(null)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                ¿Eliminar el pedido de este cliente para la fecha seleccionada? Esta acción no se puede deshacer.
              </p>
              <div className="flex justify-end gap-3">
                <button type="button" className="btn-secondary" onClick={() => setDeletePedidoTarget(null)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={async () => {
                    if (deletePedidoTarget) {
                      await eliminarPedidoDia(deletePedidoTarget.clienteId, deletePedidoTarget.fecha);
                    }
                    setDeletePedidoTarget(null);
                  }}
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        )
      }

            {confirmEntregaOpen &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Confirmar entrega</h3>
                <button
                  type="button"
                  onClick={() => setConfirmEntregaOpen(false)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                  Marcar el pedido como entregado. Registramos lo que paga el cliente (puede ser menos o mas) y dejamos una alerta para el dia siguiente si queda diferencia.
                </p>

                <div className="space-y-3 rounded-lg border border-primary/20 bg-primary-light/5 p-3 dark:border-dark-border dark:bg-dark-hover/30">
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-primary-dark dark:text-dark-text">Monto pagado ahora</label>
                    <input
                      type="number"
                      step="0.01"
                      className="input-field"
                      value={pagoEntregaMonto}
                      onChange={(e) => setPagoEntregaMonto(e.target.value)}
                      placeholder="0,00"
                    />
                    <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                      Calculamos automaticamente si es pago completo, de mas o de menos.
                    </p>
                  </div>

                  <div className="grid gap-2 rounded-md border border-primary/15 bg-white/60 p-3 text-sm text-primary-dark shadow-sm dark:border-dark-border dark:bg-dark-card">
                    <div className="flex items-center justify-between">
                      <span>Total del pedido</span>
                      <span className="font-semibold">{formatCurrency(pedidoTotal)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Saldo previo aplicado</span>
                      <span
                        className={`font-semibold ${
                          saldoPrevioCliente > 0
                            ? 'text-blue-700 dark:text-blue-200'
                            : saldoPrevioCliente < 0
                              ? 'text-amber-700 dark:text-amber-200'
                              : 'text-primary-dark dark:text-white'
                        }`}
                      >
                        {Math.abs(saldoPrevioCliente) < 0.01
                          ? 'Sin saldo'
                          : saldoPrevioCliente > 0
                            ? `a favor ${formatCurrency(saldoPrevioCliente)}`
                            : `deuda ${formatCurrency(Math.abs(saldoPrevioCliente))}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Total esperado hoy {aplicarSaldoPendiente ? '(aplicando saldo)' : ''}</span>
                      <span className="font-semibold">{formatCurrency(totalEsperadoEntrega)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-sm font-semibold text-primary-dark dark:text-dark-text">Aplicar saldo pendiente</label>
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={aplicarSaldoPendiente}
                      onChange={(e) => setAplicarSaldoPendiente(e.target.checked)}
                    />
                    <span className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                      Saldo actual: {(() => {
                        const saldo = pagosBalance[agendaClienteSeleccionado ?? ''] ?? 0;
                        if (Math.abs(saldo) < 0.01) return 'sin saldo';
                        return saldo > 0 ? `a favor ${formatCurrency(saldo)}` : `deuda ${formatCurrency(Math.abs(saldo))}`;
                      })()}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-primary-dark dark:text-dark-text">Nota (opcional)</label>
                    <textarea
                      className="input-field"
                      rows={2}
                      value={pagoEntregaNota}
                      onChange={(e) => setPagoEntregaNota(e.target.value)}
                      placeholder="Ej: dejó $500 extra, descontar próximo pedido"
                    />
                  </div>
                  {pagoEntregaPreview && (
                    <div
                      className={`rounded-md px-3 py-2 text-sm font-semibold ${
                        pagoEntregaPreview.estado === 'completo'
                          ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-200'
                          : pagoEntregaPreview.estado === 'a_favor'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200'
                            : 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-100'
                      }`}
                    >
                      {pagoEntregaPreview.estado === 'completo'
                        ? 'Pago completo'
                        : pagoEntregaPreview.estado === 'a_favor'
                          ? `Dejó de más: ${formatCurrency(Math.abs(pagoEntregaPreview.diff))}`
                          : `Pagó de menos: ${formatCurrency(Math.abs(pagoEntregaPreview.diff))}`}
                      {pagoEntregaPreview.alertDate && Math.abs(pagoEntregaPreview.diff) >= 0.01 && (
                        <span className="block text-xs font-normal">
                          Crearemos un aviso para el {formatAlertDateDisplay(pagoEntregaPreview.alertDate)} con este saldo.
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button type="button" className="btn-secondary" onClick={() => setConfirmEntregaOpen(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn-primary" onClick={confirmarEntrega}>
                  Registrar y entregar
                </button>
              </div>
            </div>
          </div>
        )
      }


      <ToastContainer />

    </div>

  );

}

