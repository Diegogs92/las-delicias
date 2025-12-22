'use client';



import { useEffect, useState, useCallback, FormEvent, useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Pencil, Trash2, X } from 'lucide-react';

import { useAuth } from '@/contexts/AuthContext';

import { supabase } from '@/lib/supabase';

import { useToast } from '@/hooks/useToast';

import { formatCurrency } from '@/lib/format';

import type { ReventaCadete, ReventaCliente, ReventaProducto } from '@/types/database';



const ordenarClientes = (lista: ReventaCliente[]) =>

  [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));


const formatDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatDateDisplay = (dateStr?: string | null) => {
  if (!dateStr) return '-';
  const [year, month, day] = dateStr.split('-');
  if (!year || !month || !day) return dateStr;
  return `${day.padStart(2, '0')}-${month.padStart(2, '0')}-${year}`;
};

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

const DENOMINACIONES_ARQUEO = [100, 200, 500, 1000, 2000, 5000, 10000, 20000] as const;
type ArqueoCounts = Record<number, number>;

export default function ReventaPage() {

  const { isDeveloper, isAdmin } = useAuth();

  const { showToast, ToastContainer } = useToast();

  const [clientes, setClientes] = useState<ReventaCliente[]>([]);
  const [cadetes, setCadetes] = useState<ReventaCadete[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingCadetes, setLoadingCadetes] = useState(false);
  const [loadingCadeteOps, setLoadingCadeteOps] = useState(false);

  const [productos, setProductos] = useState<ReventaProducto[]>([]);

  const [loadingProductos, setLoadingProductos] = useState(true);

  const [activeTab, setActiveTab] = useState<'clientes' | 'cadetes' | 'egresos' | 'rendiciones' | 'productos' | 'agenda' | 'arqueos'>('clientes');

  const [plantillaClienteId, setPlantillaClienteId] = useState<string | null>(null);

  const [plantillaId, setPlantillaId] = useState<string | null>(null);

  const [plantillaItems, setPlantillaItems] = useState<Array<{ id?: string; producto_id: string; cantidad: number }>>([]);

  const [loadingPlantilla, setLoadingPlantilla] = useState(false);

  const [savingPlantilla, setSavingPlantilla] = useState(false);

  const [pedidoClienteId, setPedidoClienteId] = useState<string | null>(null);

  const [pedidoFecha, setPedidoFecha] = useState<string>(() => formatDate(new Date()));

  const [pedidoId, setPedidoId] = useState<string | null>(null);

  const [pedidoItems, setPedidoItems] = useState<Array<{ id?: string; producto_id: string; cantidad: number | '' }>>([]);

  const [loadingPedido, setLoadingPedido] = useState(false);

  const [savingPedido, setSavingPedido] = useState(false);

  const [pedidosPorCliente, setPedidosPorCliente] = useState<Record<string, number>>({});
  const [showEntregasModal, setShowEntregasModal] = useState(false);
  const [entregasClienteId, setEntregasClienteId] = useState<string | null>(null);
  const [entregasClienteNombre, setEntregasClienteNombre] = useState<string>('');
  const [entregasCliente, setEntregasCliente] = useState<Array<{ id: string; fecha: string; total: number; diff?: number }>>([]);
  const [loadingEntregas, setLoadingEntregas] = useState(false);

  const [prearmandoMes, setPrearmandoMes] = useState(false);
  const prearmMesLabel = useMemo(() => {
    const range = getNextMonthRange();
    if (!range) return 'mes siguiente';
    const mes = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(range.startDate);
    return mes.charAt(0).toUpperCase() + mes.slice(1);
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
  const [cadeteSearch, setCadeteSearch] = useState('');
  const [cadeteFecha, setCadeteFecha] = useState<string>(() => formatDate(new Date()));

  const [showAddModal, setShowAddModal] = useState(false);
  const [showCadeteModal, setShowCadeteModal] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCadeteId, setEditingCadeteId] = useState<string | null>(null);

  const [editingName, setEditingName] = useState('');
  const [cadeteNombre, setCadeteNombre] = useState('');

  const [savingEdit, setSavingEdit] = useState(false);
  const [savingCadete, setSavingCadete] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ReventaCliente | null>(null);
  const [deleteCadeteTarget, setDeleteCadeteTarget] = useState<ReventaCadete | null>(null);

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
  const [egresoCadeteId, setEgresoCadeteId] = useState<string>('');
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
    Array<{ fecha: string; ingresos: number; pendientes: number; egresos: number; neto: number; acumulado: number }>
  >([]);
  const [arqueoFiltroFecha, setArqueoFiltroFecha] = useState<string>('');
  const [arqueoCounts, setArqueoCounts] = useState<ArqueoCounts>({});
  const [arqueoNeto, setArqueoNeto] = useState<number>(0);
  const [loadingArqueo, setLoadingArqueo] = useState(false);
  const [savingArqueo, setSavingArqueo] = useState(false);
  const [listadoArqueos, setListadoArqueos] = useState<Array<{ fecha: string; conteos: ArqueoCounts }>>([]);
  const [loadingListadoArqueos, setLoadingListadoArqueos] = useState(false);
  const [loadingRendiciones, setLoadingRendiciones] = useState(false);
  const [showEntregaModal, setShowEntregaModal] = useState(false);
  const [entregaCadeteId, setEntregaCadeteId] = useState<string>('');
  const [cadeteOps, setCadeteOps] = useState<{
    clientes: string[];
    entregas: Record<string, Record<string, number>>;
    egresos: Record<
      string,
      { insumosCasaCentral: number; insumosReventa: number; otrosEgresos: number }
    >;
  }>({ clientes: [], entregas: {}, egresos: {} });
  const [showSaldoModal, setShowSaldoModal] = useState(false);
  const [saldoClienteId, setSaldoClienteId] = useState<string | null>(null);
  const [saldoClienteNombre, setSaldoClienteNombre] = useState('');
  const [saldoMonto, setSaldoMonto] = useState<string>('');
  const [saldoNota, setSaldoNota] = useState<string>('');
  const [saldoSigno, setSaldoSigno] = useState<'favor' | 'contra' | null>(null);
  const [saldoFecha, setSaldoFecha] = useState<string>(() => formatDate(new Date()));
  const [pulseIndex, setPulseIndex] = useState<number | null>(null);
  const puedeEditarPedido = useMemo(() => !pedidoEntregado, [pedidoEntregado]);



  const fetchClientes = useCallback(async () => {

    setLoading(true);

    try {

      const { data, error } = await (supabase as any)

        .from('reventa_clientes')

        .select('id, nombre')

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

  const fetchCadetes = useCallback(async () => {
    setLoadingCadetes(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_cadetes')
        .select('id, nombre')
        .order('nombre');
      if (error) throw error;
      setCadetes(data ?? []);
    } catch (err) {
      console.error('Error cargando cadetes de reventa:', err);
      showToast('No se pudo cargar los cadetes', 'error');
    } finally {
      setLoadingCadetes(false);
    }
  }, [showToast]);

  const fetchCadeteOps = useCallback(
    async (fecha: string) => {
      if (!fecha) return;
      setLoadingCadeteOps(true);
      try {
        const [entregasRes, egresosRes] = await Promise.all([
          (supabase as any)
            .from('reventa_pedidos_dia')
            .select('cliente_id, cadete_id, fecha_entrega, cliente:reventa_clientes(nombre), reventa_pedido_items (cantidad, reventa_productos (precio))')
            .eq('entregado', true)
            .eq('fecha_entrega', fecha),
          (supabase as any)
            .from('reventa_egresos')
            .select('cadete_id, concepto, monto')
            .eq('fecha', fecha),
        ]);

        if (entregasRes.error) throw entregasRes.error;
        if (egresosRes.error && (egresosRes.error as any)?.code !== '42P01') throw egresosRes.error;

        const entregas = entregasRes.data ?? [];
        const clienteIds = Array.from(
          new Set(entregas.map((row: any) => row.cliente_id).filter(Boolean))
        );
        const ajustesMap: Record<string, number> = {};
        if (clienteIds.length > 0) {
          const { data: ajustesData, error: ajustesError } = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .select('cliente_id, monto')
            .eq('pedido_fecha', fecha)
            .in('cliente_id', clienteIds);
          if (ajustesError && (ajustesError as any)?.code !== '42P01') throw ajustesError;
          (ajustesData ?? []).forEach((row: any) => {
            const key = row.cliente_id;
            ajustesMap[key] = (ajustesMap[key] ?? 0) + Number(row.monto ?? 0);
          });
        }

        const entregasMap: Record<string, Record<string, number>> = {};
        const clientesSet = new Set<string>();
        entregas.forEach((row: any) => {
          const cadeteId = row.cadete_id;
          if (!cadeteId) return;
          const items = Array.isArray(row.reventa_pedido_items) ? row.reventa_pedido_items : [];
          const total = items.reduce(
            (acc: number, it: any) => acc + Number(it.cantidad ?? 0) * Number(it.reventa_productos?.precio ?? 0),
            0
          );
          const ajustes = ajustesMap[row.cliente_id] ?? 0;
          const totalPagado = total + ajustes;
          const clienteNombre = row.cliente?.nombre ?? 'Cliente';
          clientesSet.add(clienteNombre);
          if (!entregasMap[cadeteId]) entregasMap[cadeteId] = {};
          entregasMap[cadeteId][clienteNombre] = (entregasMap[cadeteId][clienteNombre] ?? 0) + totalPagado;
        });

        const egresosMap: Record<
          string,
          { insumosCasaCentral: number; insumosReventa: number; otrosEgresos: number }
        > = {};
        (egresosRes.data ?? []).forEach((row: any) => {
          const cadeteId = row.cadete_id ?? 'sin_cadete';
          if (!egresosMap[cadeteId]) {
            egresosMap[cadeteId] = { insumosCasaCentral: 0, insumosReventa: 0, otrosEgresos: 0 };
          }
          const monto = Number(row.monto ?? 0);
          if (row.concepto === 'Insumos Casa Central') {
            egresosMap[cadeteId].insumosCasaCentral += monto;
          } else if (row.concepto === 'Insumos Reventa') {
            egresosMap[cadeteId].insumosReventa += monto;
          } else {
            egresosMap[cadeteId].otrosEgresos += monto;
          }
        });

        setCadeteOps({ clientes: Array.from(clientesSet), entregas: entregasMap, egresos: egresosMap });
      } catch (err) {
        console.error('Error cargando operaciones de cadetes:', err);
        showToast('No se pudieron cargar las operaciones de cadetes', 'error');
      } finally {
        setLoadingCadeteOps(false);
      }
    },
    [showToast]
  );



  const fetchProductos = useCallback(async () => {
    setLoadingProductos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_productos')
        .select('id, nombre, precio, activo')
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
      const { data, error } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id, cliente_id')
        .eq('entregado', true);
      if (error) throw error;
      const map: Record<string, number> = {};
      (data ?? []).forEach((row: any) => {
        if (!row.cliente_id) return;
        map[row.cliente_id] = (map[row.cliente_id] ?? 0) + 1;
      });
      setPedidosPorCliente(map);
    } catch (err) {
      console.error('Error cargando pedidos por cliente:', err);
    }
  }, []);

  const fetchPagos = useCallback(async () => {
    setLoadingPagos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pagos_ajustes')
        .select('id, cliente_id, monto, nota, pedido_fecha, alertar_en_fecha, cliente:reventa_clientes(nombre)')
        .order('created_at', { ascending: false });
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
        let query = (supabase as any).from('reventa_egresos').select('id, fecha, concepto, monto').order('fecha', { ascending: false });
        const hasDesde = Boolean(desde);
        const hasHasta = Boolean(hasta);
        let start = desde;
        let end = hasta;
        if (hasDesde && hasHasta && desde && hasta && desde > hasta) {
          start = hasta;
          end = desde;
        }
        if (start) query = query.gte('fecha', start);
        if (end) query = query.lte('fecha', end);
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
      if (!desde || !hasta) {
        setRendicionDias([]);
        return;
      }
      const [start, end] = desde <= hasta ? [desde, hasta] : [hasta, desde];
      setLoadingRendiciones(true);
      try {
        const [
          { data: egresosData, error: egresosError },
          { data: pedidosData, error: pedidosError },
          { data: ajustesData, error: ajustesError },
        ] = await Promise.all([
          (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, concepto, monto')
            .gte('fecha', start)
            .lte('fecha', end),
          (supabase as any)
            .from('reventa_pedidos_dia')
            .select('fecha_entrega, reventa_pedido_items (cantidad, reventa_productos (precio))')
            .eq('entregado', true)
            .gte('fecha_entrega', start)
            .lte('fecha_entrega', end),
          (supabase as any)
            .from('reventa_pagos_ajustes')
            .select('pedido_fecha, monto, nota')
            .gte('pedido_fecha', start)
            .lte('pedido_fecha', end),
        ]);
        if (egresosError && (egresosError as any)?.code !== '42P01') throw egresosError;
        if (pedidosError) {
          if ((pedidosError as any)?.code === '42P01') {
            setRendicionDias([]);
            return;
          }
          throw pedidosError;
        }
        if (ajustesError && (ajustesError as any)?.code !== '42P01') throw ajustesError;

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

        const ajustesMap: Record<string, number> = {};
        const pendientesMap: Record<string, number> = {};
        const fechasEntrega = new Set(Object.keys(ingresosMap));
        (ajustesData ?? []).forEach((aj: any) => {
          const fecha = aj.pedido_fecha;
          if (!fechasEntrega.has(fecha)) return;
          const monto = Number(aj.monto ?? 0);
          ajustesMap[fecha] = (ajustesMap[fecha] ?? 0) + monto;

          const nota = String(aj.nota ?? '').toLowerCase();
          const esAplicacionSaldo = nota.includes('saldo previo');
          if (!esAplicacionSaldo && monto < 0) {
            pendientesMap[fecha] = (pendientesMap[fecha] ?? 0) + Math.abs(monto);
          }
        });

        const fechas = Array.from(
          new Set([...Object.keys(ingresosMap), ...Object.keys(egresosMap), ...Object.keys(ajustesMap), ...Object.keys(pendientesMap)])
        ).sort((a, b) => a.localeCompare(b));
        let acumulado = 0;
        const rows = fechas.map((f) => {
          const ingresosBrutos = ingresosMap[f] ?? 0;
          const ajustes = ajustesMap[f] ?? 0;
          const ingresosCobradosRaw = ingresosBrutos + ajustes;
          const ingresos = Math.max(0, ingresosCobradosRaw);
          const pendientes = pendientesMap[f] ?? 0;
          const egresos = egresosMap[f] ?? 0;
          const neto = ingresos - egresos;
          acumulado += neto;
          return { fecha: f, ingresos, pendientes, egresos, neto, acumulado };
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

  const fetchEntregasCliente = useCallback(
    async (clienteId: string, clienteNombre: string) => {
      setLoadingEntregas(true);
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, fecha_entrega, entregado, reventa_pedido_items (cantidad, reventa_productos (precio))')
          .eq('cliente_id', clienteId)
          .eq('entregado', true)
          .order('fecha_entrega', { ascending: false });
        if (error) throw error;
        const list =
          data?.map((row: any) => {
            const total = (row.reventa_pedido_items ?? []).reduce((acc: number, it: any) => {
              const price = it?.reventa_productos?.precio ? Number(it.reventa_productos.precio) : 0;
            const qty = Number(it.cantidad ?? 0);
            return acc + price * qty;
          }, 0);
          if (!row.entregado) return null;
          return { id: row.id, fecha: row.fecha_entrega, total };
        }) ?? [];
        const filtered = list.filter(Boolean) as Array<{ id: string; fecha: string; total: number }>;

        const fechas = filtered.map((f) => f.fecha);
        let diffMap: Record<string, number> = {};
        if (fechas.length > 0) {
          const { data: pagosData, error: pagosError } = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .select('pedido_fecha, monto, nota')
            .eq('cliente_id', clienteId)
            .in('pedido_fecha', fechas);
          if (pagosError && (pagosError as any)?.code !== '42P01') throw pagosError;
          diffMap = (pagosData ?? []).reduce((acc: Record<string, number>, row: any) => {
            const key = row.pedido_fecha;
            acc[key] = (acc[key] ?? 0) + Number(row.monto ?? 0);
            return acc;
          }, {});
        }

        setEntregasCliente(filtered.map((f) => ({ ...f, diff: diffMap[f.fecha] ?? 0 })));
        setEntregasClienteId(clienteId);
        setEntregasClienteNombre(clienteNombre);
        setShowEntregasModal(true);
        await fetchPedidosStats();
      } catch (err) {
        console.error('Error cargando entregas del cliente:', err);
        showToast('No se pudieron cargar las entregas de este cliente', 'error');
      } finally {
        setLoadingEntregas(false);
      }
    },
    [showToast]
  );

  const eliminarEntrega = useCallback(
    async (pedidoId: string, pedidoFecha: string) => {
      try {
        const { error: updateError } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .update({ entregado: false })
          .eq('id', pedidoId);
        if (updateError) throw updateError;
        if (entregasClienteId) {
          const { error: ajustesError } = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .delete()
            .eq('cliente_id', entregasClienteId)
            .eq('pedido_fecha', pedidoFecha);
          if (ajustesError && (ajustesError as any)?.code !== '42P01') throw ajustesError;

          const { data: remaining, error: remainingError } = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select('id')
            .eq('cliente_id', entregasClienteId)
            .eq('entregado', true)
            .limit(1);
          if (remainingError) throw remainingError;
          if (!remaining || remaining.length === 0) {
            const { error: clearError } = await (supabase as any)
              .from('reventa_pagos_ajustes')
              .delete()
              .eq('cliente_id', entregasClienteId);
            if (clearError && (clearError as any)?.code !== '42P01') throw clearError;
          }
        }
        setEntregasCliente((prev) => prev.filter((p) => p.id !== pedidoId));
        setPedidosPorCliente((prev) => {
          if (!entregasClienteId) return prev;
          const current = prev[entregasClienteId] ?? 0;
          return { ...prev, [entregasClienteId]: Math.max(0, current - 1) };
        });
        await Promise.all([fetchPagos(), fetchPedidosStats(), fetchRendiciones(rendicionDesde, rendicionHasta)]);
        showToast('Entrega eliminada', 'success');
      } catch (err) {
        console.error('Error eliminando entrega:', err);
        showToast('No se pudo eliminar la entrega', 'error');
      }
    },
    [entregasClienteId, fetchPagos, fetchPedidosStats, fetchRendiciones, rendicionDesde, rendicionHasta, showToast]
  );

  const registrarAjusteManual = useCallback(
    async () => {
      if (!saldoClienteId || !saldoSigno) {
        showToast('Elegí si es a favor o en contra', 'info');
        return;
      }
      const montoNum = Number(saldoMonto);
      const monto = saldoSigno === 'contra' ? -Math.abs(montoNum) : Math.abs(montoNum);
      if (!Number.isFinite(monto) || monto === 0) {
        showToast('Ingresá un monto distinto de cero', 'info');
        return;
      }
      try {
        const { error } = await (supabase as any).from('reventa_pagos_ajustes').insert({
          cliente_id: saldoClienteId,
          monto,
          nota: saldoNota?.trim() || 'Ajuste manual',
          alertar_en_fecha: saldoFecha,
          pedido_fecha: saldoFecha,
        });
        if (error) throw error;
        showToast('Ajuste registrado', 'success');
        setSaldoMonto('');
        setSaldoNota('');
        setSaldoSigno(null);
        setShowSaldoModal(false);
        await fetchPagos();
      } catch (err) {
        console.error('Error registrando ajuste manual:', err);
        showToast('No se pudo registrar el ajuste', 'error');
      }
    },
    [fetchPagos, saldoClienteId, saldoFecha, saldoMonto, saldoNota, saldoSigno, showToast]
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
    void Promise.all([fetchClientes(), fetchCadetes(), fetchProductos(), fetchPedidosStats(), fetchPagos()]);
  }, [fetchClientes, fetchCadetes, fetchProductos, fetchPedidosStats, fetchPagos]);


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


  const sanitizeCounts = useCallback((counts?: ArqueoCounts) => {
    const clean: ArqueoCounts = {};
    DENOMINACIONES_ARQUEO.forEach((denom) => {
      const val = counts?.[denom];
      if (Number.isFinite(val) && (val ?? 0) > 0) {
        clean[denom] = Math.floor(Number(val));
      }
    });
    return clean;
  }, []);

  const calcularTotalArqueo = useCallback(
    (counts?: ArqueoCounts) => DENOMINACIONES_ARQUEO.reduce((acc, denom) => acc + denom * (counts?.[denom] ?? 0), 0),
    []
  );

  const formatMes = useCallback((key: string) => {
    const [year, month] = key.split('-').map((v) => Number(v));
    if (!year || !month) return key;
    const date = new Date(year, month - 1, 1);
    return new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' })
      .format(date)
      .replace(/^\w/, (c) => c.toUpperCase());
  }, []);

  const arqueosPorMes = useMemo(() => {
    const grouped: Record<
      string,
      Array<{ fecha: string; conteos: ArqueoCounts; total: number; label: string }>
    > = {};
    listadoArqueos.forEach((row) => {
      if (!row.fecha) return;
      const [y, m, d] = row.fecha.split('-');
      const key = `${y}-${m}`;
      const label = `${m ?? ''}/${y ?? ''}`;
      const total = calcularTotalArqueo(row.conteos);
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push({ fecha: row.fecha, conteos: row.conteos, total, label: `${d ?? ''}/${m ?? ''}/${y ?? ''}` });
    });
    Object.keys(grouped).forEach((k) => {
      grouped[k].sort((a, b) => b.fecha.localeCompare(a.fecha));
    });
    return grouped;
  }, [calcularTotalArqueo, listadoArqueos]);

  const formatDenominacion = useCallback((denom: number) => denom.toLocaleString('es-AR'), []);

  const actualizarArqueoDraft = useCallback((denominacion: number, cantidad: number) => {
    setArqueoCounts((prev) => {
      const sanitized = Number.isFinite(cantidad) && cantidad > 0 ? Math.floor(cantidad) : 0;
      const nextCounts = { ...prev };
      if (sanitized > 0) {
        nextCounts[denominacion] = sanitized;
      } else {
        delete nextCounts[denominacion];
      }
      return nextCounts;
    });
  }, []);

  const fetchArqueo = useCallback(
    async (fecha: string) => {
      if (!fecha) {
        setArqueoCounts({});
        setArqueoNeto(0);
        return;
      }
      setLoadingArqueo(true);
      try {
        const [
          { data: arqueoData, error: arqueoError },
          { data: egresosData, error: egresosError },
          { data: pedidosData, error: pedidosError },
          { data: ajustesData, error: ajustesError },
        ] = await Promise.all([
            (supabase as any).from('reventa_arqueos').select('conteos').eq('fecha', fecha).limit(1),
            (supabase as any).from('reventa_egresos').select('monto').eq('fecha', fecha),
            (supabase as any)
              .from('reventa_pedidos_dia')
              .select('reventa_pedido_items (cantidad, reventa_productos (precio))')
              .eq('entregado', true)
              .eq('fecha_entrega', fecha),
            (supabase as any)
              .from('reventa_pagos_ajustes')
              .select('monto')
              .eq('pedido_fecha', fecha),
          ]);
        if (arqueoError) {
          if ((arqueoError as any)?.code === '42P01') {
            setArqueoCounts({});
          } else {
            throw arqueoError;
          }
        } else {
          const conteosDb = arqueoData && Array.isArray(arqueoData) && arqueoData[0]?.conteos ? arqueoData[0].conteos : {};
          setArqueoCounts(conteosDb ?? {});
        }
        if (egresosError && (egresosError as any)?.code !== '42P01') throw egresosError;
        if (pedidosError && (pedidosError as any)?.code !== '42P01') throw pedidosError;
        if (ajustesError && (ajustesError as any)?.code !== '42P01') throw ajustesError;

        const ingresosBrutos = (pedidosData ?? []).reduce((acc: number, pedido: any) => {
          const items = Array.isArray(pedido.reventa_pedido_items) ? pedido.reventa_pedido_items : [];
          return acc + items.reduce((sum: number, it: any) => sum + Number(it.cantidad ?? 0) * Number(it.reventa_productos?.precio ?? 0), 0);
        }, 0);
        const ajustes = (ajustesData ?? []).reduce((acc: number, row: any) => acc + Number(row.monto ?? 0), 0);
        const ingresos = Math.max(0, ingresosBrutos + ajustes);
        const egresos = (egresosData ?? []).reduce((acc: number, eg: any) => acc + Number(eg.monto ?? 0), 0);
        setArqueoNeto(ingresos - egresos);
      } catch (err) {
        console.error('Error cargando arqueo:', err);
        setArqueoCounts({});
        setArqueoNeto(0);
      } finally {
        setLoadingArqueo(false);
      }
    },
    [showToast]
  );

  const guardarArqueo = useCallback(
    async (fecha: string) => {
      if (!fecha) {
        showToast('Ingresá una fecha primero', 'info');
        return;
      }
      const sanitized = sanitizeCounts(arqueoCounts);
      setSavingArqueo(true);
      try {
        if (Object.keys(sanitized).length === 0) {
          const { error } = await (supabase as any).from('reventa_arqueos').delete().eq('fecha', fecha);
          if (error && (error as any)?.code !== '42P01') throw error;
          setArqueoCounts({});
          showToast('Arqueo eliminado', 'info');
          return;
        }
        const payload = { fecha, conteos: sanitized };
        const { error } = await (supabase as any).from('reventa_arqueos').upsert(payload, { onConflict: 'fecha' });
        if (error) throw error;
        setArqueoCounts(sanitized);
        showToast('Arqueo guardado', 'success');
      } catch (err) {
        console.error('Error guardando arqueo:', err);
        showToast('No se pudo guardar el arqueo', 'error');
      } finally {
        setSavingArqueo(false);
      }
    },
    [arqueoCounts, sanitizeCounts, showToast]
  );

  const eliminarArqueo = useCallback(
    async (fecha: string) => {
      if (!fecha) return;
      setSavingArqueo(true);
      try {
        const { error } = await (supabase as any).from('reventa_arqueos').delete().eq('fecha', fecha);
        if (error && (error as any)?.code !== '42P01') throw error;
        setArqueoCounts({});
        showToast('Arqueo eliminado', 'info');
      } catch (err) {
        console.error('Error eliminando arqueo:', err);
        showToast('No se pudo eliminar el arqueo', 'error');
      } finally {
        setSavingArqueo(false);
      }
    },
    [showToast]
  );

  const fetchListadoArqueos = useCallback(async () => {
    setLoadingListadoArqueos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_arqueos')
        .select('fecha, conteos')
        .order('fecha', { ascending: false })
        .limit(200);
      if (error) {
        if ((error as any)?.code === '42P01') {
          setListadoArqueos([]);
          return;
        }
        throw error;
      }
      setListadoArqueos(
        (data ?? []).map((row: any) => ({
          fecha: row.fecha,
          conteos: row.conteos ?? {},
        }))
      );
    } catch (err) {
      console.error('Error listando arqueos:', err);
    } finally {
      setLoadingListadoArqueos(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'arqueos') {
      void fetchArqueo(arqueoFiltroFecha);
      void fetchListadoArqueos();
    }
  }, [activeTab, arqueoFiltroFecha, fetchArqueo, fetchListadoArqueos]);

  useEffect(() => {
    if (activeTab === 'cadetes') {
      void fetchCadeteOps(cadeteFecha);
    }
  }, [activeTab, cadeteFecha, fetchCadeteOps]);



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

        .select('id, nombre');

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

  const openCadeteModal = (cadete?: ReventaCadete) => {
    setEditingCadeteId(cadete?.id ?? null);
    setCadeteNombre(cadete?.nombre ?? '');
    setShowCadeteModal(true);
  };

  const handleGuardarCadete = async () => {
    const nombre = cadeteNombre.trim();
    if (!nombre) {
      showToast('Ingresá un nombre', 'info');
      return;
    }
    setSavingCadete(true);
    try {
      if (editingCadeteId) {
        const { error } = await (supabase as any)
          .from('reventa_cadetes')
          .update({ nombre })
          .eq('id', editingCadeteId);
        if (error) throw error;
        setCadetes((prev) => prev.map((c) => (c.id === editingCadeteId ? { ...c, nombre } : c)));
        showToast('Cadete actualizado', 'success');
      } else {
        const { data, error } = await (supabase as any)
          .from('reventa_cadetes')
          .insert({ nombre })
          .select('id, nombre')
          .maybeSingle();
        if (error || !data) throw error ?? new Error('No se pudo agregar');
        setCadetes((prev) => [...prev, data].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })));
        showToast(`Cadete ${nombre} agregado`, 'success');
      }
      setCadeteNombre('');
      setEditingCadeteId(null);
      setShowCadeteModal(false);
    } catch (err) {
      console.error('Error guardando cadete:', err);
      showToast('No se pudo guardar el cadete', 'error');
    } finally {
      setSavingCadete(false);
    }
  };

  const handleEliminarCadete = async (cadeteId: string) => {
    try {
      const { error } = await (supabase as any).from('reventa_cadetes').delete().eq('id', cadeteId);
      if (error) throw error;
      setCadetes((prev) => prev.filter((c) => c.id !== cadeteId));
      showToast('Cadete eliminado', 'success');
    } catch (err) {
      console.error('Error eliminando cadete:', err);
      showToast('No se pudo eliminar el cadete', 'error');
    } finally {
      setDeleteCadeteTarget(null);
    }
  };

  const handleRegistrarEgreso = async () => {
    const monto = parseInt(egresoMonto, 10);
    if (!Number.isFinite(monto) || monto <= 0) {
      showToast('Ingresá un monto entero válido', 'info');
      return;
    }
    if (!egresoConcepto) {
      showToast('Seleccioná un concepto', 'info');
      return;
    }
    setSavingEgreso(true);
    try {
      const payload = {
        fecha: egresoFecha || formatDate(new Date()),
        concepto: egresoConcepto,
        monto,
        cadete_id: egresoCadeteId || null,
      };
      const { error } = await (supabase as any).from('reventa_egresos').insert(payload);
      if (error) throw error;
      showToast('Egreso registrado', 'success');
      setEgresoMonto('');
      setEgresoCadeteId('');
      await fetchEgresos(rendicionDesde, rendicionHasta);
      await fetchRendiciones(rendicionDesde, rendicionHasta);
    } catch (err) {
      console.error('Error registrando egreso:', err);
      showToast('No se pudo registrar el egreso', 'error');
    } finally {
      setSavingEgreso(false);
    }
  };

  const handleConfirmarPago = async () => {
    if (!puedeEditarPedido) {
      showToast('Solo podes editar pedidos prearmados pendientes de entrega', 'info');
      return;
    }
    const pago = Number(pagoEntregaMonto);
    if (!Number.isFinite(pago) || pago <= 0) {
      showToast('Ingresá el monto que paga el cliente', 'info');
      return;
    }
    setPedidoEntregado(true);
    const guardado = await handleSavePedido(true, true);
    if (!guardado) return;
    const diff = pago - totalPedidoPanel;
    if (Math.abs(diff) < 0.01) {
      showToast('Pago exacto registrado', 'success');
    } else if (diff > 0) {
      showToast(`Dejó a favor ${formatCurrency(diff)}`, 'success');
    } else {
      showToast(`Pagó de menos ${formatCurrency(Math.abs(diff))}`, 'info');
    }
    setConfirmEntregaOpen(false);
    setPedidosPorCliente((prev) => ({ ...prev, [pedidoClienteId!]: (prev[pedidoClienteId!] ?? 0) + 1 }));
    await Promise.all([fetchPedidosStats(), fetchRendiciones(rendicionDesde, rendicionHasta)]);
    setPagoEntregaMonto('');
    setPagoEntregaNota('');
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

  const cadetesOrdenados = useMemo(
    () => [...cadetes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })),
    [cadetes]
  );

  const cadeteClientesOrdenados = useMemo(
    () => [...cadeteOps.clientes].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })),
    [cadeteOps.clientes]
  );



  const productosOrdenados = useMemo(

    () => [...productos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })),

    [productos]

  );


  const parseCantidad = (value: string | number) => {

    const num = typeof value === 'number' ? value : parseFloat(value.replace(',', '.'));

    if (Number.isNaN(num)) return 0;

    const clamped = Math.max(0, Math.min(999, num));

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
    if (!puedeEditarPedido) return;
    const defaultProducto = productosOrdenados[0]?.id ?? '';
    if (!defaultProducto) return;
    setPedidoItems((prev) => [{ producto_id: defaultProducto, cantidad: '' }, ...prev]);
    setPulseIndex(0);
    setTimeout(() => setPulseIndex(null), 900);
  };



  const addPrearmItemRow = () => {
    setPrearmItems((prev) => [...prev, { producto_id: '', cantidad: '' }]);
  };



  const updatePedidoItem = (index: number, field: 'producto_id' | 'cantidad', value: string) => {
    if (!puedeEditarPedido) return;
    setPedidoItems((prev) =>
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
    if (!puedeEditarPedido) return;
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
      setPrearmItems(productosOrdenados.length ? [{ producto_id: '', cantidad: '' }] : []);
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

  const handleEliminarPrearmado = async (cliente: ReventaCliente) => {
    const canEdit = canEditPrearmadoNextMonth();
    if (!canEdit) {
      showToast('No se puede eliminar un mes que ya comenzo', 'info');
      return;
    }
    try {
      await clearNextMonthPedidos(cliente.id);
      setPrearmadoNextMonth((prev) => ({ ...prev, [cliente.id]: false }));
      showToast(`Prearmado de ${prearmMesLabel} eliminado para ${cliente.nombre}`, 'success');
    } catch (err) {
      console.error('Error eliminando prearmado del mes siguiente:', err);
      showToast('No se pudo eliminar el prearmado', 'error');
    }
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
    setPedidoEntregado(true);

    const saved = await handleSavePedido(true, true);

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

        .update({ entregado: true, cadete_id: entregaCadeteId || null })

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
      setEntregaCadeteId('');

      setPedidoEntregado(true);

      await fetchPagos();
      await fetchPagosAlertas(agendaFechaSeleccionada);
      setPedidosPorCliente((prev) => ({ ...prev, [agendaClienteSeleccionado!]: (prev[agendaClienteSeleccionado!] ?? 0) + 1 }));
      await fetchPedidosStats();
      await fetchRendiciones(rendicionDesde, rendicionHasta);
      setShowEntregaModal(false);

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
      const { error: updateError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .update({ entregado: false })
        .eq('cliente_id', clienteId)
        .eq('fecha_entrega', fecha);
      if (updateError) throw updateError;

      const { error: ajustesError } = await (supabase as any)
        .from('reventa_pagos_ajustes')
        .delete()
        .eq('cliente_id', clienteId)
        .eq('pedido_fecha', fecha);
      if (ajustesError && (ajustesError as any)?.code !== '42P01') throw ajustesError;

      const { data: remaining, error: remainingError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('id')
        .eq('cliente_id', clienteId)
        .eq('entregado', true)
        .limit(1);
      if (remainingError) throw remainingError;
      if (!remaining || remaining.length === 0) {
        const { error: clearError } = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('cliente_id', clienteId);
        if (clearError && (clearError as any)?.code !== '42P01') throw clearError;
      }

      setAgenda((prev) =>
        prev.map((item) =>
          item.cliente_id === clienteId && item.fecha === fecha ? { ...item, entregado: false } : item
        )
      );

      if (agendaFechaSeleccionada === fecha && agendaClienteSeleccionado === clienteId) {
        setPedidoEntregado(false);
        await fetchPedidoDia(clienteId, fecha);
      }

      await fetchPagos();
      showToast('Entrega eliminada', 'success');
    } catch (err) {
      console.error('Error eliminando entrega del dia:', err);
      showToast('No se pudo eliminar la entrega', 'error');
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



  const handleSavePedido = async (silent?: boolean, marcarEntregado?: boolean) => {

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
        .upsert(
          {
            cliente_id: pedidoClienteId,
            fecha_entrega: pedidoFecha,
            entregado: marcarEntregado ?? pedidoEntregado,
          },
          { onConflict: 'cliente_id,fecha_entrega' }
        )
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

    void fetchAgenda();

  }, [agendaMesBase, fetchAgenda]);



  useEffect(() => {
    const fecha = agendaFechaSeleccionada ?? formatDate(new Date());
    setAgendaCurrentDate(fecha);
    setAgendaFechaSeleccionada(fecha);
    const clientesDia = agenda.filter((a) => a.fecha === fecha).map((a) => ({
      id: a.cliente_id,
      nombre: a.cliente,
      entregado: a.entregado,
    }));
    setAgendaClientesDia(clientesDia);
  }, [agenda, agendaFechaSeleccionada]);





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

    <div className="mx-auto max-w-7xl space-y-8 px-2 sm:px-4">

      <div className="card space-y-3">

        <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Reventa</p>

        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Gestión de clientes revendedores</h1>

        <div className="flex flex-wrap gap-3 pt-2">

          {[
            { key: 'clientes', label: 'Clientes' },
            { key: 'cadetes', label: 'Cadetes' },
            { key: 'egresos', label: 'Egresos' },
            { key: 'rendiciones', label: 'Rendiciones' },
            { key: 'arqueos', label: 'Arqueo de caja' },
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
              <button type="button" className="btn-primary" onClick={() => setShowAddModal(true)}>
                Agregar cliente
              </button>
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
                        <div className="px-0 pb-4">
                          <div className="overflow-hidden rounded-xl border border-primary/15 bg-white dark:border-dark-border dark:bg-dark-card">
                            <table className="w-full text-sm">
                              <thead className="bg-primary/5 text-primary-dark dark:bg-dark-hover dark:text-white">
                                <tr>
                                  <th className="px-4 py-2 text-left font-semibold">Cliente</th>
                                  <th className="px-4 py-2 text-left font-semibold">Prearmado proximo mes</th>
                                  <th className="px-4 py-2 text-left font-semibold">Pedidos entregados</th>
                                  <th className="px-4 py-2 text-left font-semibold">Saldo</th>
                                  <th className="px-4 py-2 text-right font-semibold">Acciones</th>
                                </tr>
                              </thead>
                              <tbody>
                                {list
                                  .slice()
                                  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                                  .map((cliente) => {
                                  const saldoRaw = entregados > 0 ? (pagosBalance[cliente.id] ?? 0) : 0;
                                  const saldoRounded = Math.round(saldoRaw);
                                  const saldo = saldoRounded === 0 ? 0 : saldoRaw;
                                  const hasPrearm = prearmadoNextMonth[cliente.id] ?? false;
                                  const entregados = pedidosPorCliente[cliente.id] ?? 0;
                                  const saldoLabel =
                                    saldoRounded === 0
                                      ? 'Al dia'
                                      : saldoRounded > 0
                                      ? `A favor ${formatCurrency(saldoRaw)}`
                                      : `Debe ${formatCurrency(Math.abs(saldoRaw))}`;

                                    return (
                                      <tr
                                        key={cliente.id}
                                        className="group border-t border-primary/10 text-primary-dark transition hover:bg-primary/10 dark:border-dark-border dark:text-white dark:hover:bg-dark-hover"
                                      >
                                        <td className="px-4 py-3 font-semibold">{cliente.nombre}</td>
                                        <td className="px-4 py-3">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <button
                                              type="button"
                                              className={`group rounded-full px-3 py-1 text-xs font-semibold transition ${
                                                hasPrearm
                                                  ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'
                                                  : 'bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-800/60'
                                              }`}
                                              title={hasPrearm ? `Prearmado ${prearmMesLabel}` : `Prearmar mes siguiente (${prearmMesLabel})`}
                                              onClick={() => {
                                                if (!hasPrearm) void openPrearmModal(cliente, false);
                                              }}
                                            >
                                              <span className={`${hasPrearm ? '' : 'group-hover:hidden'}`}>
                                                {hasPrearm ? `${prearmMesLabel} prearmado` : 'No prearmado'}
                                              </span>
                                              {!hasPrearm && (
                                                <span className="hidden group-hover:inline">
                                                  Prearmar {prearmMesLabel}
                                                </span>
                                              )}
                                            </button>
                                            {hasPrearm && (
                                              <>
                                                <button
                                                  type="button"
                                                  className="btn-secondary px-3 py-1 text-xs"
                                                  onClick={() => void openPrearmModal(cliente, true)}
                                                  disabled={!canEditPrearmadoNextMonth()}
                                                  title={
                                                    canEditPrearmadoNextMonth()
                                                      ? `Editar prearmado ${prearmMesLabel}`
                                                      : 'No se puede editar un mes que ya comenzo'
                                                  }
                                                >
                                                  Editar
                                                </button>
                                                <button
                                                  type="button"
                                                  className="inline-flex items-center gap-2 rounded-full border border-red-500 bg-white px-3 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-50 hover:border-red-600 disabled:opacity-50 dark:border-red-500/70 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/30"
                                                  onClick={() => void handleEliminarPrearmado(cliente)}
                                                  disabled={!canEditPrearmadoNextMonth()}
                                                  title={
                                                    canEditPrearmadoNextMonth()
                                                      ? `Eliminar prearmado ${prearmMesLabel}`
                                                      : 'No se puede eliminar un mes que ya comenzo'
                                                  }
                                                >
                                                  <Trash2 className="h-3.5 w-3.5" />
                                                  Eliminar
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        </td>
                                    <td className="px-4 py-3">
                                      <button
                                        type="button"
                                        className="underline decoration-dotted underline-offset-2 hover:text-primary dark:hover:text-primary-light"
                                        onClick={() => void fetchEntregasCliente(cliente.id, cliente.nombre)}
                                      >
                                        {entregados} entregados
                                      </button>
                                    </td>
                                        <td className="px-4 py-3">
                                          <div className="relative inline-flex items-center">
                                            {saldoRounded !== 0 ? (
                                              <button
                                                type="button"
                                                className="group/saldo relative inline-flex items-center"
                                                onClick={() => {
                                                  setSaldoClienteId(cliente.id);
                                                  setSaldoClienteNombre(cliente.nombre);
                                                  setSaldoFecha(formatDate(new Date()));
                                                  setShowSaldoModal(true);
                                                }}
                                              >
                                                <span
                                                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold transition-opacity group-hover/saldo:opacity-0 ${
                                                    saldo > 0
                                                      ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200'
                                                      : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200'
                                                  }`}
                                                >
                                                  {saldoLabel}
                                                </span>
                                                <span className="absolute left-0 top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-full border border-primary/30 bg-white px-3 py-1 text-xs font-semibold text-primary-dark shadow-sm transition group-hover/saldo:inline-flex dark:border-dark-border dark:bg-dark-card dark:text-white">
                                                  Ajustar saldo
                                                </span>
                                              </button>
                                            ) : (
                                              <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary-dark dark:bg-dark-hover dark:text-white">
                                                {saldoLabel}
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                          <div className="flex flex-wrap justify-end gap-2">
                                            <button
                                              type="button"
                                              className="btn-primary"
                                              onClick={() => {
                                                setPedidoClienteId(cliente.id);
                                              const hoy = formatDate(new Date());
                                              setAgendaClienteSeleccionado(cliente.id);
                                              setAgendaFechaSeleccionada(hoy);
                                              setPlantillaClienteId(cliente.id);
                                              setPedidoFecha(hoy);
                                              setPedidoItems([]);
                                              setPedidoId(null);
                                                setPedidoEntregado(false);
                                                setEntregaCadeteId('');
                                                void fetchPedidoDia(cliente.id, hoy);
                                                void fetchPlantilla(cliente.id);
                                                setShowEntregaModal(true);
                                              }}
                                            >
                                              Entregar pedido
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                    </details>
                  ))
                );
              })()}
            </div>
          </div>

        </section>
      )}

      <style jsx global>{`
        @keyframes kds-primary-pulse {
          0% {
            box-shadow: 0 0 0 0 rgba(214, 163, 72, 0.3);
            transform: translateZ(0) scale(0.985);
          }
          55% {
            box-shadow: 0 16px 22px -15px rgba(214, 163, 72, 0.25);
            transform: translateZ(0) scale(1.02);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(214, 163, 72, 0);
            transform: translateZ(0) scale(1);
          }
        }
        .animate-green-pulse {
          animation: kds-primary-pulse 1s cubic-bezier(0.25, 0.8, 0.25, 1);
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-green-pulse {
            animation: none !important;
          }
        }
      `}</style>
      {activeTab === 'cadetes' && (
        <section className="space-y-6">
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Cadetes</p>
              <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Resumen diario</h2>
            </div>
            <div className="space-y-1">
              <label className="label-field">Fecha</label>
              <input
                type="date"
                className="input-field"
                value={cadeteFecha}
                onChange={(e) => setCadeteFecha(e.target.value)}
              />
            </div>
          </div>

          <div className="card space-y-4">
            {loadingCadeteOps ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando operaciones...</p>
            ) : cadetes.length === 0 ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay cadetes.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-primary/20 bg-white dark:border-dark-border dark:bg-dark-card">
                <table className="min-w-full text-sm">
                  <thead className="bg-primary/5 text-primary-dark dark:bg-dark-hover dark:text-white">
                    <tr>
                      <th className="px-4 py-2 text-left font-semibold">Operación</th>
                      {cadetesOrdenados.map((cadete) => (
                          <th key={cadete.id} className="px-4 py-2 text-left font-semibold">
                            {cadete.nombre}
                          </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cadeteClientesOrdenados.length === 0 ? (
                      <tr className="border-t border-primary/10">
                        <td className="px-4 py-3 text-primary-dark dark:text-white">Sin entregas</td>
                        {cadetesOrdenados.map((cadete) => (
                          <td key={cadete.id} className="px-4 py-3 text-primary-dark dark:text-white">
                            -
                          </td>
                        ))}
                      </tr>
                    ) : (
                      cadeteClientesOrdenados.map((clienteNombre) => (
                        <tr key={`cliente-${clienteNombre}`} className="border-t border-primary/10">
                          <td className="px-4 py-3 font-semibold text-primary-dark dark:text-white">{clienteNombre}</td>
                          {cadetesOrdenados.map((cadete) => {
                            const monto = cadeteOps.entregas[cadete.id]?.[clienteNombre] ?? 0;
                            return (
                              <td key={`${cadete.id}-${clienteNombre}`} className="px-4 py-3 text-primary-dark dark:text-white">
                                {monto ? `+${formatCurrency(monto)}` : '-'}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                    <tr className="border-t border-primary/10">
                      <td className="px-4 py-3 font-semibold text-primary-dark dark:text-white">Insumos Casa Central</td>
                      {cadetesOrdenados.map((cadete) => {
                          const egresos = cadeteOps.egresos[cadete.id];
                          const monto = egresos?.insumosCasaCentral ?? 0;
                          return (
                            <td key={cadete.id} className="px-4 py-3 text-primary-dark dark:text-white">
                              {monto ? `-${formatCurrency(monto)}` : '-'}
                            </td>
                          );
                        })}
                    </tr>
                    <tr className="border-t border-primary/10">
                      <td className="px-4 py-3 font-semibold text-primary-dark dark:text-white">Insumos cantina</td>
                      {cadetesOrdenados.map((cadete) => {
                          const egresos = cadeteOps.egresos[cadete.id];
                          const monto = egresos?.insumosReventa ?? 0;
                          return (
                            <td key={cadete.id} className="px-4 py-3 text-primary-dark dark:text-white">
                              {monto ? `-${formatCurrency(monto)}` : '-'}
                            </td>
                          );
                        })}
                    </tr>
                    <tr className="border-t border-primary/10">
                      <td className="px-4 py-3 font-semibold text-primary-dark dark:text-white">Otros egresos</td>
                      {cadetesOrdenados.map((cadete) => {
                          const egresos = cadeteOps.egresos[cadete.id];
                          const monto = egresos?.otrosEgresos ?? 0;
                          return (
                            <td key={cadete.id} className="px-4 py-3 text-primary-dark dark:text-white">
                              {monto ? `-${formatCurrency(monto)}` : '-'}
                            </td>
                          );
                        })}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">Administrar</p>
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Cadetes</h3>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn-primary" onClick={() => openCadeteModal()}>
                  Agregar cadete
                </button>
                <input
                  type="text"
                  placeholder="Buscar cadete..."
                  className="input-field max-w-xs"
                  value={cadeteSearch}
                  onChange={(e) => setCadeteSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="divide-y divide-primary/10 rounded-xl border border-primary/20 bg-primary-light/5 dark:divide-dark-border dark:border-dark-border dark:bg-dark-card">
              {loadingCadetes ? (
                <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando cadetes...</p>
              ) : cadetes.length === 0 ? (
                <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay cadetes.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-primary/5 text-primary-dark dark:bg-dark-hover dark:text-white">
                    <tr>
                      <th className="px-4 py-2 text-left font-semibold">Cadete</th>
                      <th className="px-4 py-2 text-right font-semibold">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cadetes
                      .filter((cadete) => cadete.nombre.toLowerCase().includes(cadeteSearch.trim().toLowerCase()))
                      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                      .map((cadete) => (
                        <tr key={cadete.id} className="border-t border-primary/10 text-primary-dark dark:border-dark-border dark:text-white">
                          <td className="px-4 py-3 font-semibold">{cadete.nombre}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex justify-end gap-2">
                              <button type="button" className="btn-secondary" onClick={() => openCadeteModal(cadete)}>
                                Editar
                              </button>
                              <button
                                type="button"
                                className="inline-flex items-center gap-2 rounded-full border border-red-500 bg-white px-3 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-50 hover:border-red-600 dark:border-red-500/70 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/30"
                                onClick={() => setDeleteCadeteTarget(cadete)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Eliminar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'egresos' && (
        <section className="space-y-6">
          <div className="card space-y-4">
            <div>
              <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Egresos</p>
              <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Registrar egreso</h2>
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <div className="space-y-1">
                <label className="label-field">Fecha</label>
                <input type="date" className="input-field" value={egresoFecha} onChange={(e) => setEgresoFecha(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="label-field">Concepto</label>
                <select className="input-field" value={egresoConcepto} onChange={(e) => setEgresoConcepto(e.target.value)}>
                  <option>Insumos Casa Central</option>
                  <option>Insumos Reventa</option>
                  <option>Otros egresos</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="label-field">Cadete</label>
                <select className="input-field" value={egresoCadeteId} onChange={(e) => setEgresoCadeteId(e.target.value)}>
                  <option value="">Sin cadete</option>
                  {cadetes
                    .slice()
                    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                    .map((cadete) => (
                      <option key={cadete.id} value={cadete.id}>
                        {cadete.nombre}
                      </option>
                    ))}
                </select>
              </div>
                  <div className="space-y-1">
                    <label className="label-field">Monto</label>
                    <input
                    type="number"
                    min={0}
                    step={1}
                    className="input-field"
                    value={egresoMonto}
                    onChange={(e) => setEgresoMonto(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="button" className="btn-primary" onClick={() => void handleRegistrarEgreso()} disabled={savingEgreso}>
                {savingEgreso ? 'Guardando...' : 'Registrar egreso'}
              </button>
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
                <input
                  type="date"
                  className="input-field"
                  value={rendicionDesde}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRendicionDesde(val);
                    void fetchEgresos(val, rendicionHasta);
                    void fetchRendiciones(val, rendicionHasta);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label className="label-field">Hasta</label>
                <input
                  type="date"
                  className="input-field"
                  value={rendicionHasta}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRendicionHasta(val);
                    void fetchEgresos(rendicionDesde, val);
                    void fetchRendiciones(rendicionDesde, val);
                  }}
                />
              </div>
            </div>
          </div>
          <div className="card space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Rendiciones</p>
                <h3 className="text-xl font-semibold text-primary-dark dark:text-white">Detalle de ingresos y egresos</h3>
              </div>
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
                      <th className="px-4 py-2 font-semibold">Ingresos cobrados</th>
                      <th className="px-4 py-2 font-semibold">Saldo pendiente</th>
                      <th className="px-4 py-2 font-semibold">Egresos</th>
                      <th className="px-4 py-2 font-semibold">Rendición neta</th>
                      <th className="px-4 py-2 font-semibold">Acumulado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rendicionDias.map((row) => (
                      <tr key={row.fecha} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatDateDisplay(row.fecha)}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(row.ingresos)}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(row.pendientes)}</td>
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

      {activeTab === 'arqueos' && (
        <section className="space-y-6">
          {!isAdmin && !isDeveloper ? (
            <div className="card text-center">
              <h2 className="text-xl font-semibold text-primary-dark dark:text-white">Solo administradores o desarrolladores</h2>
              <p className="text-primary-dark/70 dark:text-dark-text-secondary">No tenés permisos para gestionar arqueos.</p>
            </div>
          ) : (
            <>
              <div className="card space-y-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Arqueo de caja</p>
                    <h3 className="text-2xl font-semibold text-primary-dark dark:text-white">Conteo diario</h3>
                  </div>
                  <div className="flex-1" />
                  <div className="space-y-1">
                    <label className="label-field">Fecha</label>
                    <input
                      type="date"
                      className="input-field"
                      value={arqueoFiltroFecha}
                      onChange={(e) => setArqueoFiltroFecha(e.target.value)}
                      placeholder="AAAA-MM-DD"
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-primary/20 bg-primary-light/5 dark:border-dark-border dark:bg-dark-card">
                  {!arqueoFiltroFecha ? (
                    <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Ingresá una fecha para cargar el arqueo.</p>
                  ) : loadingArqueo ? (
                    <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando arqueo...</p>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
                        <div>
                          <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">Fecha</p>
                          <p className="text-lg font-semibold text-primary-dark dark:text-white">{formatDateDisplay(arqueoFiltroFecha)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">Rendicion neta</p>
                          <p className="text-lg font-semibold text-primary-dark dark:text-white">{formatCurrency(arqueoNeto)}</p>
                        </div>
                      </div>
                      <div className="divide-y divide-primary/10 dark:divide-dark-border">
                        <div className="px-4 pb-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">Billetes</p>
                          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                            {DENOMINACIONES_ARQUEO.map((denom) => (
                              <label
                                key={`${arqueoFiltroFecha}-${denom}`}
                                className="flex flex-col gap-1 rounded-lg border border-primary/15 bg-white px-2 py-2 text-primary-dark shadow-sm transition hover:-translate-y-[1px] hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-white"
                              >
                                <span className="text-xs font-semibold">${formatDenominacion(denom)}</span>
                                <input
                                  type="number"
                                  min={0}
                                  inputMode="numeric"
                                  className="input-field h-10 px-2 text-sm"
                                  value={arqueoCounts[denom] ?? ''}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    actualizarArqueoDraft(denom, Number.isFinite(val) ? val : 0);
                                  }}
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                        <div className="px-4 py-3 md:flex md:items-center md:justify-between">
                          <div className="space-y-1">
                            <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">Total contado</p>
                            <p className="text-lg font-semibold text-primary-dark dark:text-white">
                              {formatCurrency(calcularTotalArqueo(arqueoCounts))}
                            </p>
                          </div>
                          <div className="space-y-1">
                            <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">Diferencia</p>
                            {(() => {
                              const diff = calcularTotalArqueo(arqueoCounts) - arqueoNeto;
                              const coincide = Math.abs(diff) < 0.01;
                              return (
                                <p
                                  className={`text-sm font-semibold ${
                                    coincide ? 'text-green-700 dark:text-green-300' : diff > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-rose-700 dark:text-rose-300'
                                  }`}
                                >
                                  {coincide
                                    ? 'Coincide con la rendicion neta'
                                    : diff > 0
                                    ? `Sobra ${formatCurrency(Math.abs(diff))}`
                                    : `Falta ${formatCurrency(Math.abs(diff))}`}
                                </p>
                              );
                            })()}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2 md:mt-0">
                            <button
                              type="button"
                              className="btn-primary px-3 py-2 text-sm"
                              onClick={() => void guardarArqueo(arqueoFiltroFecha)}
                              disabled={savingArqueo}
                            >
                              {savingArqueo ? 'Guardando...' : 'Guardar arqueo'}
                            </button>
                            <button
                              type="button"
                              className="btn-secondary px-3 py-2 text-sm"
                              onClick={() => void eliminarArqueo(arqueoFiltroFecha)}
                              disabled={savingArqueo}
                            >
                              Eliminar arqueo
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="card space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Historial</p>
                    <h3 className="text-xl font-semibold text-primary-dark dark:text-white">Arqueos por mes</h3>
                  </div>
                </div>
                <div className="space-y-3">
                  {loadingListadoArqueos ? (
                    <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando listado...</p>
                  ) : Object.keys(arqueosPorMes).length === 0 ? (
                    <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Aún no hay arqueos guardados.</p>
                  ) : (
                    Object.entries(arqueosPorMes)
                      .sort(([a], [b]) => b.localeCompare(a))
                      .map(([mesKey, items]) => (
                        <details key={mesKey} className="group rounded-xl border border-primary/15 bg-white dark:border-dark-border dark:bg-dark-card" open={false}>
                          <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-primary-dark dark:text-white">
                            <span className="text-lg font-semibold">
                              {formatMes(mesKey)} ({items.length})
                            </span>
                            <span className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Ver arqueos</span>
                          </summary>
                          <div className="divide-y divide-primary/10 dark:divide-dark-border">
                            {items.map((row) => (
                              <div
                                key={row.fecha}
                                className="flex flex-wrap items-center gap-3 px-4 py-3 text-primary-dark dark:text-white"
                              >
                                <div className="flex-1">
                                  <p className="text-sm font-semibold">{formatDateDisplay(row.fecha)}</p>
                                  <p className="text-xs text-primary-dark/70 dark:text-dark-text-secondary">
                                    Total contado {formatCurrency(row.total)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  className="btn-secondary px-3 py-2 text-sm"
                                  onClick={() => {
                                    setArqueoFiltroFecha(row.fecha);
                                    void fetchArqueo(row.fecha);
                                  }}
                                >
                                  Ver / editar
                                </button>
                              </div>
                            ))}
                          </div>
                        </details>
                      ))
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {showAddModal &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Agregar cliente</h3>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form className="space-y-4" onSubmit={(e) => void handleAgregar(e)}>
                <div className="space-y-1">
                  <label className="label-field">Nombre</label>
                  <input
                    className="input-field"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ej: ABREGU"
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button type="button" className="btn-secondary" onClick={() => setShowAddModal(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn-primary" disabled={submitting}>
                    {submitting ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      }

      {showCadeteModal &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                  {editingCadeteId ? 'Editar cadete' : 'Agregar cadete'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowCadeteModal(false);
                    setEditingCadeteId(null);
                    setCadeteNombre('');
                  }}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="label-field">Nombre</label>
                  <input
                    className="input-field"
                    value={cadeteNombre}
                    onChange={(e) => setCadeteNombre(e.target.value)}
                    placeholder="Ej: Juan Perez"
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setShowCadeteModal(false);
                      setEditingCadeteId(null);
                      setCadeteNombre('');
                    }}
                  >
                    Cancelar
                  </button>
                  <button type="button" className="btn-primary" onClick={() => void handleGuardarCadete()} disabled={savingCadete}>
                    {savingCadete ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      }

      {deleteCadeteTarget &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Eliminar cadete</h3>
                <button
                  type="button"
                  onClick={() => setDeleteCadeteTarget(null)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                ¿Eliminar al cadete {deleteCadeteTarget.nombre}? Esta acción no se puede deshacer.
              </p>
              <div className="flex justify-end gap-3">
                <button type="button" className="btn-secondary" onClick={() => setDeleteCadeteTarget(null)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => void handleEliminarCadete(deleteCadeteTarget.id)}
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        )
      }

      {showPrearmModal &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="space-y-1">
                  <p className="text-sm uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Prearmar mes siguiente
                  </p>
                  <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                    {prearmClienteNombre || 'Selecciona cliente'} · {prearmMesLabel}
                  </h3>
                </div>
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={closePrearmModal}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {!productosOrdenados.length ? (
                <p className="text-sm text-primary-dark/80 dark:text-dark-text-secondary">
                  No hay productos de reventa cargados. Cargá precios primero.
                </p>
              ) : (
                <>
                  <div className="mb-3 flex justify-end">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={addPrearmItemRow}
                      disabled={prearmandoMes}
                    >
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
                              (item.cantidad === '' ? 0 : parseCantidad(item.cantidad));
                            return (
                              <tr key={index} className="border-t border-primary/10 dark:border-dark-border">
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
                                    max={999}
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
                                    className="inline-flex items-center gap-2 rounded-full border border-red-500 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 hover:border-red-600 dark:border-red-500/70 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/30"
                                    onClick={() => removePrearmItem(index)}
                                    disabled={prearmandoMes}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Eliminar
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-primary-dark dark:text-white">
                      Total estimado: {formatCurrency(prearmTotal)}
                    </p>
                    <div className="flex gap-2">
                      <button type="button" className="btn-secondary" onClick={closePrearmModal} disabled={prearmandoMes}>
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => void handleConfirmPrearm()}
                        disabled={prearmandoMes || !prearmClienteId}
                      >
                        {prearmandoMes ? 'Guardando...' : 'Guardar prearmado'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )
      }

      {showEntregasModal &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Entregas de {entregasClienteNombre}</h3>
                  <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Pedidos entregados. Podés eliminarlos.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEntregasModal(false)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {loadingEntregas ? (
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando entregas...</p>
              ) : entregasCliente.length === 0 ? (
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Sin entregas registradas.</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-primary/15 bg-white dark:border-dark-border dark:bg-dark-card">
                  <table className="w-full text-sm">
                    <thead className="bg-primary/5 text-primary-dark dark:bg-dark-hover dark:text-white">
                      <tr>
                        <th className="px-4 py-2 text-left font-semibold">Fecha</th>
                        <th className="px-4 py-2 text-left font-semibold">Total</th>
                        <th className="px-4 py-2 text-left font-semibold">Pago</th>
                        <th className="px-4 py-2 text-right font-semibold">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entregasCliente.map((ent) => (
                        <tr key={ent.id} className="border-t border-primary/10 text-primary-dark dark:border-dark-border dark:text-white">
                          <td className="px-4 py-2">{formatDateDisplay(ent.fecha)}</td>
                          <td className="px-4 py-2">{formatCurrency(ent.total)}</td>
                          <td className="px-4 py-2">
                            {(() => {
                              const diff = ent.diff ?? 0;
                              const abs = Math.abs(diff);
                              if (abs < 0.01) return 'Pago exacto';
                              return diff > 0 ? `Pago de mas ${formatCurrency(abs)}` : `Pago de menos ${formatCurrency(abs)}`;
                            })()}
                          </td>
                          <td className="px-4 py-2 text-right">
                            <button
                              type="button"
                              className="inline-flex items-center gap-2 rounded-full border border-red-500 bg-white px-3 py-1.5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                              onClick={() => void eliminarEntrega(ent.id, ent.fecha)}
                            >
                              <Trash2 className="h-4 w-4" />
                              Eliminar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )
      }

      {showSaldoModal &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Ajustar saldo</h3>
                  <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">{saldoClienteNombre}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSaldoModal(false)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-primary-dark dark:text-dark-text">Fecha del ajuste</label>
                    <input
                      type="date"
                      className="input-field"
                      value={saldoFecha}
                      onChange={(e) => setSaldoFecha(e.target.value)}
                    />
                  </div>
                  <div className="flex items-center justify-between text-sm font-semibold text-primary-dark dark:text-dark-text">
                    <span>Monto</span>
                    {saldoSigno && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          saldoSigno === 'favor'
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-100'
                            : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-100'
                        }`}
                      >
                        {saldoSigno === 'favor' ? 'A favor' : 'En contra'}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      className={`flex-1 rounded-full border px-3 py-2 text-sm font-semibold transition ${
                        saldoSigno === 'favor'
                          ? 'border-green-600 bg-green-100 text-green-800 shadow-inner dark:border-green-500 dark:bg-green-900/50 dark:text-green-100'
                          : 'border-green-500 bg-green-50 text-green-700 hover:bg-green-100 dark:border-green-700 dark:bg-green-900/30 dark:text-green-200 dark:hover:bg-green-900/50'
                      }`}
                      onClick={() => {
                        setSaldoSigno('favor');
                        const val = Math.abs(Number(saldoMonto)) || '';
                        setSaldoMonto(val === '' ? '' : String(val));
                      }}
                    >
                      + A favor
                    </button>
                    <button
                      type="button"
                      className={`flex-1 rounded-full border px-3 py-2 text-sm font-semibold transition ${
                        saldoSigno === 'contra'
                          ? 'border-red-600 bg-red-100 text-red-800 shadow-inner dark:border-red-500 dark:bg-red-900/50 dark:text-red-100'
                          : 'border-red-500 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-700 dark:bg-red-900/30 dark:text-red-200 dark:hover:bg-red-900/50'
                      }`}
                      onClick={() => {
                        setSaldoSigno('contra');
                        const val = Math.abs(Number(saldoMonto)) || '';
                        setSaldoMonto(val === '' ? '' : String(val));
                      }}
                    >
                      - En contra
                    </button>
                  </div>
                  {saldoSigno && (
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 shadow-inner ${
                        saldoSigno === 'favor'
                          ? 'border-green-500 bg-green-50/80 dark:border-green-600 dark:bg-green-900/30'
                          : 'border-red-500 bg-red-50/80 dark:border-red-600 dark:bg-red-900/30'
                      }`}
                    >
                      <span
                        className={`text-lg font-semibold ${
                          saldoSigno === 'favor' ? 'text-green-700 dark:text-green-100' : 'text-red-700 dark:text-red-100'
                        }`}
                      >
                        {saldoSigno === 'favor' ? '+' : '-'}
                      </span>
                      <input
                        type="number"
                        step="1"
                        className="flex-1 bg-transparent text-primary-dark outline-none dark:text-white"
                        value={saldoMonto}
                        onChange={(e) => setSaldoMonto(e.target.value)}
                        placeholder="Ingresa el monto"
                      />
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-semibold text-primary-dark dark:text-dark-text">Nota</label>
                  <textarea
                    className="input-field"
                    value={saldoNota}
                    onChange={(e) => setSaldoNota(e.target.value)}
                    placeholder="Opcional"
                  />
                </div>
              </div>

              <div className="mt-4 flex justify-end gap-3">
                <button type="button" className="btn-secondary" onClick={() => setShowSaldoModal(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn-primary" onClick={() => void registrarAjusteManual()}>
                  Guardar ajuste
                </button>
              </div>
            </div>
          </div>
        )
      }

      {showEntregaModal &&
        renderPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-lg p-4" role="dialog" aria-modal="true">
            <div className="w-full max-w-5xl rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="space-y-1">
                  <p className="text-sm uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">Entregar pedido</p>
                  <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                    {pedidoClienteId ? 'Editar y entregar' : 'Selecciona cliente'}
                  </h3>
                </div>
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={() => setShowEntregaModal(false)}
                  className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-3 mb-3">
                <div className="space-y-1">
                  <label className="label-field">Fecha</label>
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
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white shadow transition hover:brightness-95 disabled:opacity-50"
                    onClick={addPedidoItemRow}
                    disabled={!puedeEditarPedido}
                  >
                    Agregar producto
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
                          <tr
                            key={index}
                            className={`border-t border-primary/10 dark:border-dark-border ${
                              pulseIndex === index ? 'animate-green-pulse' : ''
                            }`}
                          >
                            <td className="px-4 py-2">
                          <select
                                className="input-field"
                                value={item.producto_id}
                                onChange={(e) => updatePedidoItem(index, 'producto_id', e.target.value)}
                                disabled={!puedeEditarPedido}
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
                                max={999}
                                step={0.01}
                                className="input-field"
                                value={item.cantidad}
                                onChange={(e) => updatePedidoItem(index, 'cantidad', e.target.value)}
                                disabled={!puedeEditarPedido}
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
                                  className="inline-flex items-center gap-2 rounded-full border border-red-500 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 hover:border-red-600 disabled:opacity-50 dark:border-red-500/70 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/30"
                                  onClick={() => removePedidoItem(index)}
                                  disabled={!puedeEditarPedido}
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

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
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
                    onClick={() => setConfirmEntregaOpen(true)}
                    disabled={savingPedido || loadingPedido || !pedidoClienteId || !puedeEditarPedido}
                  >
                    {savingPedido ? 'Guardando...' : 'Confirmar pedido'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      }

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
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Registrar pago</h3>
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
                  El pago puede ser menor, igual o mayor al total. Registramos la diferencia.
                </p>

                <div className="space-y-3 rounded-lg border border-primary/20 bg-primary-light/5 p-3 dark:border-dark-border dark:bg-dark-hover/30">
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-primary-dark dark:text-dark-text">Cadete</label>
                    <select className="input-field" value={entregaCadeteId} onChange={(e) => setEntregaCadeteId(e.target.value)}>
                      <option value="">Sin cadete</option>
                      {cadetes
                        .slice()
                        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                        .map((cadete) => (
                          <option key={cadete.id} value={cadete.id}>
                            {cadete.nombre}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-primary-dark dark:text-dark-text">Monto pagado ahora</label>
                    <input
                      type="number"
                      step="1"
                      min={0}
                      className="input-field"
                      value={pagoEntregaMonto}
                      onChange={(e) => setPagoEntregaMonto(e.target.value)}
                      placeholder="0"
                    />
                  </div>

                  <div className="grid gap-2 rounded-md border border-primary/15 bg-white/60 p-3 text-sm text-primary-dark shadow-sm dark:border-dark-border dark:bg-dark-card">
                    <div className="flex items-center justify-between">
                      <span>Total del pedido</span>
                      <span className="font-semibold">{formatCurrency(totalPedidoPanel)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button type="button" className="btn-secondary" onClick={() => setConfirmEntregaOpen(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn-primary" onClick={() => void confirmarEntrega()}>
                  Registrar pago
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
