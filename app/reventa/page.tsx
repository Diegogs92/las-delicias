'use client';

import { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { ChevronDown, Printer, Repeat, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import SkeletonLoader from '@/components/SkeletonLoader';

// Hooks
import { useClientes } from './hooks/useClientes';
import { useProductos } from './hooks/useProductos';
import { useCadetes } from './hooks/useCadetes';
import { useSaldos } from './hooks/useSaldos';
import { formatDate, formatDateDisplay } from './lib/dates';

// Componentes
import { ClientesTab, type ClientesTabHandle } from './components/tabs/ClientesTab';
import { PedidosTab } from './components/tabs/PedidosTab';
import { CadetesTab } from './components/tabs/CadetesTab';
import { EgresosTab } from './components/tabs/EgresosTab';
import { RendicionesTab } from './components/tabs/RendicionesTab';
import { ArqueosTab } from './components/tabs/ArqueosTab';

type ActiveTab =
  | 'resumen'
  | 'clientes'
  | 'cantina'
  | 'fanzolato'
  | 'mensuales'
  | 'pedidos'
  | 'cadetes'
  | 'egresos'
  | 'rendiciones'
  | 'arqueos'
  | 'reportes';

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export default function ReventaPage() {
  const { isDeveloper, isAdmin, role } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  // State
  const [activeTab, setActiveTab] = useState<ActiveTab>('resumen');
  const [reportesVista, setReportesVista] = useState<'semanal' | 'mensual'>('semanal');
  const [showReportesDropdown, setShowReportesDropdown] = useState(false);
  const reportesDropdownRef = useRef<HTMLDivElement | null>(null);
  type ClientesResumenAction = {
    tipo: 'prearmado-editar' | 'prearmado-entregar' | 'prearmado-eliminar' | 'pedido-entregar';
    clienteId: string;
  };
  const clientesTabRef = useRef<ClientesTabHandle | null>(null);
  const resumenRefreshTimeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const [pendingClientesAction, setPendingClientesAction] = useState<ClientesResumenAction | null>(null);

  // Hooks de datos
  const clientesHook = useClientes();
  const productosHook = useProductos();
  const cadetesHook = useCadetes();
  const saldosHook = useSaldos();
  const refetchClientes = clientesHook.refetch;
  const refetchSaldos = saldosHook.refetch;
  const [resumenLoading, setResumenLoading] = useState(false);
  const [resumenError, setResumenError] = useState<string | null>(null);
  const [resumenCounts, setResumenCounts] = useState({
    prearmadosHoy: 0,
    pedidosHoy: 0,
    entregadosHoy: 0,
  });
  const [reportesLoading, setReportesLoading] = useState(false);
  const [reportesError, setReportesError] = useState<string | null>(null);
  const now = new Date();
  const [printMonth, setPrintMonth] = useState(now.getMonth());
  const [printYear, setPrintYear] = useState(now.getFullYear());
  const [printingReventa, setPrintingReventa] = useState(false);
  const [reportesSemana, setReportesSemana] = useState<{
    ventasLocal: number;
    ventasCadetes: number;
    egresosCadetes: number;
    ventasPorCadete: Array<{ id: string; nombre: string; total: number; pedidos: number }>;
    egresosPorCadete: Array<{ id: string; nombre: string; total: number; movimientos: number }>;
  }>({
    ventasLocal: 0,
    ventasCadetes: 0,
    egresosCadetes: 0,
    ventasPorCadete: [],
    egresosPorCadete: [],
  });
  const [reportesMensualLoading, setReportesMensualLoading] = useState(false);
  const [reportesMensualError, setReportesMensualError] = useState<string | null>(null);
  const [reporteMensualResumen, setReporteMensualResumen] = useState<{
    totalVendidoProductos: number;
    totalVendidoDinero: number;
    egresosTotales: number;
    mercaderiaEntregadaProductos: number;
    mercaderiaEntregadaDinero: number;
    mercaderiaDevueltaProductos: number;
    mercaderiaDevueltaDinero: number;
    egresosPorConcepto: Array<{ concepto: string; total: number }>;
  }>({
    totalVendidoProductos: 0,
    totalVendidoDinero: 0,
    egresosTotales: 0,
    mercaderiaEntregadaProductos: 0,
    mercaderiaEntregadaDinero: 0,
    mercaderiaDevueltaProductos: 0,
    mercaderiaDevueltaDinero: 0,
    egresosPorConcepto: [],
  });
  const [resumenDetalle, setResumenDetalle] = useState<
    | null
    | {
      tipo: 'prearmados' | 'pedidos' | 'entregados' | 'deudas';
      titulo: string;
    }
  >(null);
  const [detallePedido, setDetallePedido] = useState<{
    titulo: string;
    subtitulo: string;
    items: Array<{
      nombre: string;
      cantidad: number;
      unidad: string;
      observaciones: string;
    }>;
  } | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const [detalleLoading, setDetalleLoading] = useState(false);
  const [detalleError, setDetalleError] = useState<string | null>(null);
  const [resumenListas, setResumenListas] = useState<{
    prearmados: Array<{ clienteId: string; nombre: string }>;
    pedidos: Array<{
      id: string;
      pedidoReventa?: number | null;
      clienteId: string;
      nombre: string;
      entregado: boolean;
      cadeteId?: string | null;
    }>;
    entregados: Array<{
      id: string;
      pedidoReventa?: number | null;
      clienteId: string;
      nombre: string;
      cadeteId?: string | null;
    }>;
  }>({
    prearmados: [],
    pedidos: [],
    entregados: [],
  });

  const hoy = useMemo(() => formatDate(new Date()), []);
  const hoyDisplay = useMemo(() => formatDateDisplay(hoy), [hoy]);
  const buildWeekValue = (date: Date) => {
    const target = new Date(date);
    const day = (target.getDay() + 6) % 7;
    target.setDate(target.getDate() - day + 3);
    const firstThursday = new Date(target.getFullYear(), 0, 4);
    const firstThursdayDay = (firstThursday.getDay() + 6) % 7;
    firstThursday.setDate(firstThursday.getDate() - firstThursdayDay + 3);
    const weekNumber = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000));
    return `${target.getFullYear()}-W${String(weekNumber).padStart(2, '0')}`;
  };
  const getRangeFromWeekValue = (weekValue: string) => {
    const match = /^(\d{4})-W(\d{2})$/.exec(weekValue);
    if (!match) return null;
    const year = Number(match[1]);
    const week = Number(match[2]);
    if (!year || !week) return null;
    const simple = new Date(year, 0, 1 + (week - 1) * 7);
    const dayOfWeek = simple.getDay();
    const isoMonday = new Date(simple);
    const diff = dayOfWeek <= 4 ? 1 - dayOfWeek : 8 - dayOfWeek;
    isoMonday.setDate(simple.getDate() + diff);
    const isoSunday = new Date(isoMonday);
    isoSunday.setDate(isoMonday.getDate() + 6);
    return { desde: formatDate(isoMonday), hasta: formatDate(isoSunday) };
  };
  const [reportesSemanaSeleccion, setReportesSemanaSeleccion] = useState(() => buildWeekValue(new Date()));
  const semanaRango = useMemo(
    () => getRangeFromWeekValue(reportesSemanaSeleccion),
    [reportesSemanaSeleccion],
  );
  const semanaInicio = semanaRango?.desde ?? hoy;
  const semanaFin = semanaRango?.hasta ?? hoy;
  const semanaInicioDisplay = useMemo(() => formatDateDisplay(semanaInicio), [semanaInicio]);
  const semanaFinDisplay = useMemo(() => formatDateDisplay(semanaFin), [semanaFin]);
  const hoyDiaSemana = useMemo(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 7 : jsDay;
  }, []);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const cargarResumen = useCallback(async () => {
    setResumenLoading(true);
    setResumenError(null);
    try {
      const [prearmadosRes, pedidosRes, entregadosRes] = await Promise.all([
        (supabase as any)
          .from('reventa_plantillas')
          .select('cliente_id, cliente:reventa_clientes(nombre)')
          .eq('day_of_week', hoyDiaSemana),
        (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, pedido_reventa, cliente_id, entregado, cadete_id, cliente:reventa_clientes(nombre)')
          .eq('fecha_entrega', hoy),
        (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, pedido_reventa, cliente_id, cadete_id, cliente:reventa_clientes(nombre)')
          .eq('fecha_entrega', hoy)
          .eq('entregado', true),
      ]);

      if (prearmadosRes.error) throw prearmadosRes.error;
      if (pedidosRes.error) throw pedidosRes.error;
      if (entregadosRes.error) throw entregadosRes.error;

      if (!isMountedRef.current) return;
      const prearmados = (prearmadosRes.data ?? [])
        .map((row: any) => ({
          clienteId: row.cliente_id,
          nombre: row.cliente?.nombre ?? 'Cliente',
        }))
        .sort((a: { nombre: string }, b: { nombre: string }) =>
          a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
        );
      const pedidos = (pedidosRes.data ?? [])
        .map((row: any) => ({
          id: row.id,
          pedidoReventa: row.pedido_reventa ?? null,
          clienteId: row.cliente_id,
          nombre: row.cliente?.nombre ?? 'Cliente',
          entregado: Boolean(row.entregado),
          cadeteId: row.cadete_id ?? null,
        }))
        .sort((a: { nombre: string }, b: { nombre: string }) =>
          a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
        );
      const entregados = (entregadosRes.data ?? [])
        .map((row: any) => ({
          id: row.id,
          pedidoReventa: row.pedido_reventa ?? null,
          clienteId: row.cliente_id,
          nombre: row.cliente?.nombre ?? 'Cliente',
          cadeteId: row.cadete_id ?? null,
        }))
        .sort((a: { nombre: string }, b: { nombre: string }) =>
          a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
        );

      setResumenCounts({
        prearmadosHoy: prearmados.length,
        pedidosHoy: pedidos.length,
        entregadosHoy: entregados.length,
      });
      setResumenListas({
        prearmados,
        pedidos,
        entregados,
      });
    } catch (err) {
      console.error('Error cargando resumen de reventa:', err);
      if (isMountedRef.current) setResumenError('No se pudo cargar el resumen.');
    } finally {
      if (isMountedRef.current) setResumenLoading(false);
    }
  }, [hoy, hoyDiaSemana]);

  const triggerResumenRefresh = useCallback(() => {
    if (resumenRefreshTimeoutRef.current) {
      window.clearTimeout(resumenRefreshTimeoutRef.current);
    }
    resumenRefreshTimeoutRef.current = window.setTimeout(() => {
      void cargarResumen();
      void refetchSaldos();
      void refetchClientes();
    }, 200);
  }, [cargarResumen, refetchSaldos, refetchClientes]);

  useEffect(() => {
    void cargarResumen();
  }, [cargarResumen]);

  useEffect(() => {
    const channel = (supabase as any)
      .channel('reventa-resumen-updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_pedidos_dia' },
        triggerResumenRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_plantillas' },
        triggerResumenRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_pagos_ajustes' },
        triggerResumenRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_clientes' },
        triggerResumenRefresh,
      )
      .subscribe();

    return () => {
      if (resumenRefreshTimeoutRef.current) {
        window.clearTimeout(resumenRefreshTimeoutRef.current);
        resumenRefreshTimeoutRef.current = null;
      }
      (supabase as any).removeChannel(channel);
    };
  }, [triggerResumenRefresh]);

  const clientesConDeuda = useMemo(() => {
    const map = saldosHook.saldosMap;
    return clientesHook.clientes
      .map((cliente) => ({
        id: cliente.id,
        nombre: cliente.nombre,
        saldo: Number(map[cliente.id] ?? 0),
      }))
      .filter((cliente) => cliente.saldo < -0.01)
      .sort((a, b) => a.saldo - b.saldo);
  }, [clientesHook.clientes, saldosHook.saldosMap]);

  const topDeudas = useMemo(
    () => clientesConDeuda.filter((cliente) => cliente.nombre.toUpperCase() !== 'PICHY').slice(0, 5),
    [clientesConDeuda],
  );
  const topDeudasReporte = useMemo(
    () => clientesConDeuda.filter((cliente) => cliente.nombre.toUpperCase() !== 'PICHY').slice(0, 10),
    [clientesConDeuda],
  );

  const getCadeteNombre = useCallback(
    (cadeteId?: string | null) => {
      if (!cadeteId) return 'Local';
      return cadetesHook.cadetes.find((cadete) => cadete.id === cadeteId)?.nombre ?? 'Cadete';
    },
    [cadetesHook.cadetes],
  );

  const calcularTotalPedido = useCallback((pedido: any) => {
    const totalItems = (pedido.items ?? []).reduce(
      (acc: number, item: any) =>
        acc + Number(item.cantidad ?? 0) * Number(item.reventa_productos?.precio ?? 0),
      0,
    );
    const totalPromos = (pedido.promos ?? []).reduce((acc: number, promo: any) => {
      const cantidad = Number(promo.cantidad ?? 0);
      const precioPromo = Number(promo.promocion?.precio ?? promo.promociones?.precio ?? 0);
      return acc + cantidad * precioPromo;
    }, 0);
    return totalItems + totalPromos;
  }, []);

  const cargarReportesSemana = useCallback(async () => {
    setReportesLoading(true);
    setReportesError(null);
    try {
      const baseSelect =
        'id, fecha_entrega, entregado, cadete_id, items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';
      const withPagosSelect =
        'id, fecha_entrega, entregado, cadete_id, monto_pagado, items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';

      let { data: pedidosData, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect)
        .gte('fecha_entrega', semanaInicio)
        .lte('fecha_entrega', semanaFin)
        .eq('entregado', true);

      if (pedidosError) {
        const message = (pedidosError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const fallback = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select(baseSelect)
            .gte('fecha_entrega', semanaInicio)
        .lte('fecha_entrega', semanaFin)
            .eq('entregado', true);
          pedidosError = fallback.error;
          pedidosData = fallback.data;
        }
      }

      if (pedidosError) throw pedidosError;

      const ventasCadetesMap = new Map<string, { total: number; pedidos: number }>();
      let ventasLocal = 0;
      let ventasCadetes = 0;

      (pedidosData ?? []).forEach((pedido: any) => {
        const totalPedido = calcularTotalPedido(pedido);
        const montoPagadoRaw = pedido.monto_pagado;
        const montoFinal =
          montoPagadoRaw === null || montoPagadoRaw === undefined ? totalPedido : Number(montoPagadoRaw);

        if (pedido.cadete_id) {
          const current = ventasCadetesMap.get(pedido.cadete_id) ?? { total: 0, pedidos: 0 };
          const next = {
            total: current.total + montoFinal,
            pedidos: current.pedidos + 1,
          };
          ventasCadetesMap.set(pedido.cadete_id, next);
          ventasCadetes += montoFinal;
        } else {
          ventasLocal += montoFinal;
        }
      });

      let { data: egresosData, error: egresosError } = await (supabase as any)
        .from('reventa_egresos')
        .select('id, fecha, cadete_id, monto, monto_entregado')
        .not('cadete_id', 'is', null)
        .gte('fecha', semanaInicio)
        .lte('fecha', semanaFin);

      if (egresosError) {
        const message = (egresosError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_entregado')) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, cadete_id, monto')
            .not('cadete_id', 'is', null)
            .gte('fecha', semanaInicio)
            .lte('fecha', semanaFin);
          egresosError = fallback.error;
          egresosData = fallback.data;
        }
      }

      if (egresosError) throw egresosError;

      if ((egresosData ?? []).length === 0) {
        const createdStart = `${semanaInicio}T00:00:00`;
        const createdEnd = `${semanaFin}T23:59:59`;
        let { data: egresosCreatedData, error: egresosCreatedError } = await (supabase as any)
          .from('reventa_egresos')
          .select('id, fecha, cadete_id, monto, monto_entregado, created_at')
          .not('cadete_id', 'is', null)
          .gte('created_at', createdStart)
          .lte('created_at', createdEnd);

        if (egresosCreatedError) {
          const message = (egresosCreatedError as any)?.message ?? '';
          if (message.toLowerCase().includes('monto_entregado')) {
            const fallback = await (supabase as any)
              .from('reventa_egresos')
              .select('id, fecha, cadete_id, monto, created_at')
              .not('cadete_id', 'is', null)
              .gte('created_at', createdStart)
              .lte('created_at', createdEnd);
            egresosCreatedError = fallback.error;
            egresosCreatedData = fallback.data;
          }
        }

        if (egresosCreatedError) throw egresosCreatedError;
        egresosData = egresosCreatedData;
      }

      const egresosCadetesMap = new Map<string, { total: number; movimientos: number }>();
      let egresosCadetes = 0;

      (egresosData ?? []).forEach((egreso: any) => {
        if (!egreso.cadete_id) return;
        const monto = Number(egreso.monto ?? 0);
        const realizado = egreso.egreso_realizado === true || (egreso.egreso_realizado == null && monto > 0);
        if (!realizado) return;
        const current = egresosCadetesMap.get(egreso.cadete_id) ?? { total: 0, movimientos: 0 };
        const next = {
          total: current.total + monto,
          movimientos: current.movimientos + 1,
        };
        egresosCadetesMap.set(egreso.cadete_id, next);
        egresosCadetes += monto;
      });

      const ventasPorCadete = Array.from(ventasCadetesMap.entries())
        .map(([id, info]) => ({
          id,
          nombre: getCadeteNombre(id),
          total: info.total,
          pedidos: info.pedidos,
        }))
        .sort((a, b) => b.total - a.total);

      const egresosPorCadete = Array.from(egresosCadetesMap.entries())
        .map(([id, info]) => ({
          id,
          nombre: getCadeteNombre(id),
          total: info.total,
          movimientos: info.movimientos,
        }))
        .sort((a, b) => b.total - a.total);

      setReportesSemana({
        ventasLocal,
        ventasCadetes,
        egresosCadetes,
        ventasPorCadete,
        egresosPorCadete,
      });
    } catch (err) {
      console.error('Error cargando reportes semanales:', err);
      setReportesError('No se pudieron cargar los reportes.');
    } finally {
      setReportesLoading(false);
    }
  }, [calcularTotalPedido, getCadeteNombre, semanaFin, semanaInicio]);

  const getMonthRange = useCallback((year: number, month: number) => {
    const from = new Date(year, month, 1);
    const to = new Date(year, month + 1, 0);
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { from: iso(from), to: iso(to) };
  }, []);

  const buildReventaResumenPeriodo = useCallback(async (from: string, to: string) => {
    const pedidoSelect =
      'id, fecha_entrega, entregado, monto_pagado, items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';

    const { data: pedidosData, error: pedidosError } = await (supabase as any)
      .from('reventa_pedidos_dia')
      .select(pedidoSelect)
      .gte('fecha_entrega', from)
      .lte('fecha_entrega', to);

    if (pedidosError) throw pedidosError;

    const { data: devolucionesData, error: devolucionesError } = await (supabase as any)
      .from('reventa_pedido_movimientos')
      .select('id, fecha_entrega, tipo, cantidad, precio_unitario, subtotal')
      .eq('tipo', 'devolucion')
      .gte('fecha_entrega', from)
      .lte('fecha_entrega', to);

    if (devolucionesError) throw devolucionesError;

    let { data: egresosData, error: egresosError } = await (supabase as any)
      .from('reventa_egresos')
      .select('id, fecha, concepto, monto, egreso_realizado')
      .gte('fecha', from)
      .lte('fecha', to);

    if (egresosError) {
      const fallback = await (supabase as any)
        .from('reventa_egresos')
        .select('id, fecha, concepto, monto')
        .gte('fecha', from)
        .lte('fecha', to);
      egresosError = fallback.error;
      egresosData = fallback.data;
    }

    if (egresosError) throw egresosError;

    const { data: salonPedidosData, error: salonPedidosError } = await (supabase as any)
      .from('reventa_pedidos_salon')
      .select('id, fecha, items:reventa_pedido_salon_items(cantidad, precio)')
      .gte('fecha', from)
      .lte('fecha', to);

    if (salonPedidosError) throw salonPedidosError;

    const pedidos = (pedidosData ?? []) as any[];
    const devoluciones = (devolucionesData ?? []) as any[];
    const egresos = (egresosData ?? []) as any[];
    const salonPedidos = (salonPedidosData ?? []) as any[];

    let totalVendidoProductos = 0;
    let totalVendidoDinero = 0;
    let mercaderiaEntregadaProductos = 0;
    let mercaderiaEntregadaDinero = 0;

    pedidos.forEach((pedido) => {
      const qtyItems = (pedido.items ?? []).reduce((acc: number, item: any) => acc + Number(item.cantidad ?? 0), 0);
      const qtyPromos = (pedido.promos ?? []).reduce((acc: number, promo: any) => acc + Number(promo.cantidad ?? 0), 0);
      const productos = qtyItems + qtyPromos;
      const dineroCalculado = calcularTotalPedido(pedido);
      const dinero = Number(pedido.monto_pagado ?? dineroCalculado);

      totalVendidoProductos += productos;
      totalVendidoDinero += dinero;

      if (pedido.entregado) {
        mercaderiaEntregadaProductos += productos;
        mercaderiaEntregadaDinero += dinero;
      }
    });

    salonPedidos.forEach((pedido) => {
      const items = Array.isArray(pedido.items) ? pedido.items : [];
      const productos = items.reduce((acc: number, item: any) => acc + Number(item.cantidad ?? 0), 0);
      const dinero = items.reduce(
        (acc: number, item: any) => acc + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
        0
      );
      mercaderiaEntregadaProductos += productos;
      mercaderiaEntregadaDinero += dinero;
    });

    const mercaderiaDevueltaProductos = devoluciones.reduce(
      (acc: number, item: any) => acc + Number(item.cantidad ?? 0),
      0
    );
    const mercaderiaDevueltaDinero = devoluciones.reduce((acc: number, item: any) => {
      const subtotal = Number(item.subtotal ?? Number(item.precio_unitario ?? 0) * Number(item.cantidad ?? 0));
      return acc + (Number.isFinite(subtotal) ? subtotal : 0);
    }, 0);

    const egresosPorConceptoMap = new Map<string, number>();
    let egresosTotales = 0;
    egresos.forEach((egreso) => {
      const realizado = egreso.egreso_realizado === true || egreso.egreso_realizado == null;
      if (!realizado) return;
      const monto = Number(egreso.monto ?? 0);
      if (!Number.isFinite(monto) || monto === 0) return;
      const concepto = String(egreso.concepto ?? 'Sin concepto').trim() || 'Sin concepto';
      egresosPorConceptoMap.set(concepto, (egresosPorConceptoMap.get(concepto) ?? 0) + monto);
      egresosTotales += monto;
    });

    const egresosPorConcepto = Array.from(egresosPorConceptoMap.entries())
      .map(([concepto, total]) => ({ concepto, total }))
      .sort((a, b) => b.total - a.total);

    return {
      summary: {
        totalVendidoProductos,
        totalVendidoDinero,
        egresosTotales,
        mercaderiaEntregadaProductos,
        mercaderiaEntregadaDinero,
        mercaderiaDevueltaProductos,
        mercaderiaDevueltaDinero,
      },
      egresosPorConcepto,
    };
  }, [calcularTotalPedido]);

  const handlePrintReventaReport = useCallback(async (mode: 'semanal' | 'mensual') => {
    if (printingReventa) return;
    setPrintingReventa(true);
    try {
      const range = mode === 'mensual'
        ? getMonthRange(printYear, printMonth)
        : { from: semanaInicio, to: semanaFin };
      const { summary, egresosPorConcepto } = await buildReventaResumenPeriodo(range.from, range.to);
      const period = mode === 'mensual'
        ? `${MONTH_NAMES[printMonth]} ${printYear}`
        : `${semanaInicioDisplay} - ${semanaFinDisplay}`;
      const generatedAt = new Date().toLocaleString('es-AR');

      const response = await fetch('/api/reportes/reventa/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          period,
          generatedAt,
          summary,
          egresosPorConcepto,
        }),
      });

      if (!response.ok) throw new Error('No se pudo generar el PDF de reventa.');

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.setAttribute('aria-hidden', 'true');
      iframe.src = url;
      document.body.appendChild(iframe);

      const cleanup = () => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        URL.revokeObjectURL(url);
      };

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          setTimeout(cleanup, 4000);
        }
      };
      setTimeout(cleanup, 30000);
    } catch (err) {
      console.error('Error printing reporte de reventa:', err);
      showToast('No se pudo generar el reporte de reventa.', 'error');
    } finally {
      setPrintingReventa(false);
    }
  }, [buildReventaResumenPeriodo, getMonthRange, printMonth, printYear, printingReventa, semanaFin, semanaFinDisplay, semanaInicio, semanaInicioDisplay, showToast]);

  const cargarReporteMensual = useCallback(async () => {
    setReportesMensualLoading(true);
    setReportesMensualError(null);
    try {
      const { from, to } = getMonthRange(printYear, printMonth);
      const { summary, egresosPorConcepto } = await buildReventaResumenPeriodo(from, to);
      setReporteMensualResumen({
        ...summary,
        egresosPorConcepto,
      });
    } catch (error) {
      console.error('Error cargando reporte mensual:', error);
      setReportesMensualError('No se pudo cargar el reporte mensual.');
    } finally {
      setReportesMensualLoading(false);
    }
  }, [buildReventaResumenPeriodo, getMonthRange, printMonth, printYear]);

  const openDetallePrearmado = async (clienteId: string, nombre: string) => {
    setDetalleLoading(true);
    setDetalleError(null);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_plantillas')
        .select('id, day_of_week, reventa_plantilla_items(producto_id, cantidad, observaciones, unidad, reventa_productos(nombre))')
        .eq('cliente_id', clienteId)
        .eq('day_of_week', hoyDiaSemana)
        .maybeSingle();

      let plantilla = data;
      let plantillaError = error;
      if (!plantilla && !plantillaError) {
        const fallback = await (supabase as any)
          .from('reventa_plantillas')
          .select('id, day_of_week, reventa_plantilla_items(producto_id, cantidad, observaciones, unidad, reventa_productos(nombre))')
          .eq('cliente_id', clienteId)
          .eq('day_of_week', 0)
          .maybeSingle();
        plantilla = fallback.data;
        plantillaError = fallback.error;
      }
      if (plantillaError) throw plantillaError;

      const items = (plantilla?.reventa_plantilla_items ?? []).map((item: any) => ({
        nombre: item.reventa_productos?.nombre ?? 'Producto',
        cantidad: Number(item.cantidad ?? 0),
        unidad: item.unidad ?? 'un',
        observaciones: item.observaciones ?? '',
      }));

      setDetallePedido({
        titulo: 'Prearmado de hoy',
        subtitulo: nombre,
        items,
      });
    } catch (err) {
      console.error('Error cargando prearmado del dia:', err);
      setDetalleError('No se pudo cargar el prearmado.');
    } finally {
      setDetalleLoading(false);
    }
  };

  const openDetallePedido = async (pedidoId: string, nombre: string, pedidoReventa?: number | null) => {
    setDetalleLoading(true);
    setDetalleError(null);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pedido_items')
        .select('cantidad, observaciones, unidad, reventa_productos(nombre)')
        .eq('pedido_id', pedidoId);

      if (error) throw error;

      const items = (data ?? []).map((item: any) => ({
        nombre: item.reventa_productos?.nombre ?? 'Producto',
        cantidad: Number(item.cantidad ?? 0),
        unidad: item.unidad ?? 'un',
        observaciones: item.observaciones ?? '',
      }));

      const titulo = pedidoReventa ? `Pedido R${pedidoReventa}` : `Pedido ${pedidoId.slice(0, 6).toUpperCase()}`;
      setDetallePedido({
        titulo,
        subtitulo: nombre,
        items,
      });
    } catch (err) {
      console.error('Error cargando pedido:', err);
      setDetalleError('No se pudo cargar el pedido.');
    } finally {
      setDetalleLoading(false);
    }
  };

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const triggerClientesAction = (action: ClientesResumenAction) => {
    setPendingClientesAction(action);
    setResumenDetalle(null);
    setActiveTab('clientes');
  };

  useEffect(() => {
    if (activeTab !== 'clientes' || !pendingClientesAction || !clientesTabRef.current) return;

    const { tipo, clienteId } = pendingClientesAction;
    if (tipo === 'prearmado-editar') {
      clientesTabRef.current.openPrearmado(clienteId);
    } else if (tipo === 'prearmado-entregar') {
      clientesTabRef.current.openEntrega(clienteId, 'entrega');
    } else if (tipo === 'prearmado-eliminar') {
      void clientesTabRef.current.openEliminarPrearmado(clienteId);
    } else if (tipo === 'pedido-entregar') {
      clientesTabRef.current.openEntrega(clienteId, 'entrega');
    }

    setPendingClientesAction(null);
  }, [activeTab, pendingClientesAction]);

  useEffect(() => {
    if (activeTab !== 'reportes') return;
    void cargarReportesSemana();
  }, [activeTab, cargarReportesSemana]);

  useEffect(() => {
    if (activeTab !== 'reportes') return;
    void cargarReporteMensual();
  }, [activeTab, cargarReporteMensual]);

  useEffect(() => {
    if (activeTab !== 'reportes') {
      setShowReportesDropdown(false);
    }
  }, [activeTab]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!reportesDropdownRef.current) return;
      if (!reportesDropdownRef.current.contains(event.target as Node)) {
        setShowReportesDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const tab = searchParams.get('tab')?.toLowerCase();
    if (!tab) return;
    if (tab === 'reportes') {
      router.replace('/reportes');
      return;
    }
    const allowedTabs: ActiveTab[] = [
      'resumen',
      'clientes',
      'cantina',
      'fanzolato',
      'mensuales',
      'pedidos',
      'cadetes',
      'egresos',
      'rendiciones',
      'arqueos',
    ];
    if (allowedTabs.includes(tab as ActiveTab)) {
      setActiveTab(tab as ActiveTab);
    }
  }, [router, searchParams]);

  // Solo usuarios autenticados con rol valido pueden acceder
  if (!role) {
    return (
      <div className="app-module module-reventa max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <X className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Acceso restringido
          </h1>
          <p className="text-slate-700 dark:text-dark-text-secondary">
            No tenés permisos para acceder a esta sección.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module module-reventa mx-auto max-w-7xl space-y-6">
      <ToastContainer />
      {/* Header con pestañas */}
      <div className="module-hero space-y-2">
        <div className="flex items-center gap-2">
          <Repeat className="h-5 w-5 text-primary dark:text-dark-accent" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            Reventa
          </h1>
        </div>

        <div className="mx-auto w-full rounded-xl border border-slate-200 bg-white/80 p-2 dark:border-slate-700 dark:bg-slate-900/70">
          <div className="module-subnav">
            {[
              { key: 'resumen', label: 'Resumen' },
              { key: 'clientes', label: 'Clientes' },
              { key: 'cantina', label: 'Cantina' },
              { key: 'fanzolato', label: 'Fanzolato' },
              { key: 'mensuales', label: 'Clientes mensuales' },
              { key: 'cadetes', label: 'Cadetes' },
              { key: 'pedidos', label: 'Pedidos entregados en local' },
              { key: 'egresos', label: 'Egresos' },
              { key: 'rendiciones', label: 'Rendiciones' },
              { key: 'arqueos', label: 'Arqueo de caja' },
            ].map((tab) => {
              if (tab.key === 'reportes') {
                return (
                  <div key={tab.key} ref={reportesDropdownRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('reportes');
                        setShowReportesDropdown((prev) => !prev);
                      }}
                      className={`module-tab inline-flex items-center gap-1.5 ${activeTab === tab.key ? 'module-tab-active' : ''}`}
                    >
                      {tab.label}
                      <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showReportesDropdown ? 'rotate-180' : ''}`} />
                    </button>
                    {showReportesDropdown && (
                      <div className="absolute left-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                        {[
                          { key: 'semanal', label: 'Semanal' },
                          { key: 'mensual', label: 'Mensual' },
                        ].map((opt) => (
                          <button
                            key={`reportes-vista-${opt.key}`}
                            type="button"
                            onClick={() => {
                              setReportesVista(opt.key as 'semanal' | 'mensual');
                              setActiveTab('reportes');
                              setShowReportesDropdown(false);
                            }}
                            className={`w-full px-3 py-2 text-left text-sm transition ${
                              reportesVista === opt.key
                                ? 'bg-primary/10 font-semibold text-primary'
                                : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key as ActiveTab)}
                  className={`module-tab ${activeTab === tab.key ? 'module-tab-active' : ''}`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Contenido de pestañas */}
      <div className="min-h-[360px] sm:min-h-[520px]">
        {activeTab === 'resumen' && (
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Panorama del dia</h2>
              <span className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                {hoyDisplay}
              </span>
            </div>

            {resumenError ? (
              <p className="text-sm text-red-600 dark:text-red-300">{resumenError}</p>
            ) : resumenLoading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[...Array(4)].map((_, index) => (
                  <SkeletonLoader key={`resumen-skeleton-${index}`} type="metric" />
                ))}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  className="rounded-lg border border-primary/15 bg-primary/5 p-4 text-left transition-colors duration-150 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'prearmados', titulo: 'Prearmados de hoy' })
                  }
                >
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Prearmados hoy
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {resumenCounts.prearmadosHoy}
                  </p>
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-primary/15 bg-primary/5 p-4 text-left transition-colors duration-150 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'pedidos', titulo: 'Pedidos creados hoy' })
                  }
                >
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Pedidos creados
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {resumenCounts.pedidosHoy}
                  </p>
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-primary/15 bg-primary/5 p-4 text-left transition-colors duration-150 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'entregados', titulo: 'Pedidos entregados hoy' })
                  }
                >
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Entregados hoy
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {resumenCounts.entregadosHoy}
                  </p>
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-primary/15 bg-primary/5 p-4 text-left transition-colors duration-150 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'deudas', titulo: 'Clientes con deuda' })
                  }
                >
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Clientes con deuda
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {clientesConDeuda.length}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-500 dark:text-dark-text-secondary">
                    Total <span className="text-[10px] opacity-75">(excl. PICHY)</span>: <span className="text-red-600 dark:text-red-400">
                      {formatCurrency(
                        clientesConDeuda
                          .filter(c => c.nombre.toUpperCase() !== 'PICHY')
                          .reduce((acc, curr) => acc + Math.abs(curr.saldo), 0)
                      )}
                    </span>
                  </p>
                </button>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
              <div className="bg-primary/5 px-4 py-2 text-sm font-semibold text-slate-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                Clientes con deuda (top 5)
              </div>
              {clientesConDeuda.length === 0 ? (
                <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                  No hay clientes con deuda registrada.
                </p>
              ) : (
                <table className="min-w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-slate-700 dark:text-white">
                      <th className="px-4 py-2 font-semibold">Cliente</th>
                      <th className="px-4 py-2 font-semibold text-right">Deuda</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topDeudas.map((cliente) => (
                      <tr key={cliente.id} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">{cliente.nombre}</td>
                        <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-300">
                          {formatCurrency(Math.abs(cliente.saldo))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}
        {activeTab === 'reportes' && (
          <>
          {reportesVista === 'semanal' && (
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                Ventas de la semana
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                <span>{semanaInicioDisplay} - {semanaFinDisplay}</span>
                <input
                  type="week"
                  value={reportesSemanaSeleccion}
                  onChange={(e) => setReportesSemanaSeleccion(e.target.value)}
                  className="rounded-full border border-primary/30 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition focus:border-primary focus:outline-none dark:border-dark-border dark:bg-dark-card dark:text-white"
                  aria-label="Seleccionar semana"
                />
                <button
                  type="button"
                  onClick={() => void handlePrintReventaReport('semanal')}
                  className="btn-secondary btn-sm inline-flex items-center gap-2"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir reporte
                </button>
              </div>
            </div>

            {reportesError ? (
              <p className="text-sm text-red-600 dark:text-red-300">{reportesError}</p>
            ) : reportesLoading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[...Array(4)].map((_, index) => (
                  <SkeletonLoader key={`reportes-skeleton-${index}`} type="metric" />
                ))}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left dark:border-dark-border dark:bg-dark-hover">
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Ventas en local
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {formatCurrency(reportesSemana.ventasLocal)}
                  </p>
                </div>
                <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left dark:border-dark-border dark:bg-dark-hover">
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Ventas por cadete
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {formatCurrency(reportesSemana.ventasCadetes)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
                    {reportesSemana.ventasPorCadete.length} cadetes con ventas
                  </p>
                </div>
                <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left dark:border-dark-border dark:bg-dark-hover">
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Egresos cadetes
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {formatCurrency(reportesSemana.egresosCadetes)}
                  </p>
                </div>
                <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left dark:border-dark-border dark:bg-dark-hover">
                  <p className="text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                    Deudores
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {topDeudasReporte.length}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-500 dark:text-dark-text-secondary">
                    Total <span className="text-[10px] opacity-75">(excl. PICHY)</span>: <span className="text-red-600 dark:text-red-400">
                      {formatCurrency(
                        topDeudasReporte.reduce((acc, curr) => acc + Math.abs(curr.saldo), 0)
                      )}
                    </span>
                  </p>
                </div>
              </div>
            )}

            {!reportesLoading && !reportesError && (
              <div className="grid gap-4 lg:grid-cols-3">
                <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
                  <div className="bg-primary/5 px-4 py-2 text-sm font-semibold text-slate-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                    Ventas por cadete
                  </div>
                  {reportesSemana.ventasPorCadete.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                      No hay ventas por cadete esta semana.
                    </p>
                  ) : (
                    <table className="min-w-full text-sm">
                      <thead className="bg-primary/5 dark:bg-dark-hover">
                        <tr className="text-left text-slate-700 dark:text-white">
                          <th className="px-4 py-2 font-semibold">Cadete</th>
                          <th className="px-4 py-2 font-semibold">Pedidos</th>
                          <th className="px-4 py-2 text-right font-semibold">Ventas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportesSemana.ventasPorCadete.map((cadete) => (
                          <tr key={cadete.id} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">{cadete.nombre}</td>
                            <td className="px-4 py-2 text-slate-600 dark:text-dark-text-secondary">{cadete.pedidos}</td>
                            <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">
                              {formatCurrency(cadete.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
                  <div className="bg-primary/5 px-4 py-2 text-sm font-semibold text-slate-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                    Egresos por cadete
                  </div>
                  {reportesSemana.egresosPorCadete.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                      No hay egresos de cadetes esta semana.
                    </p>
                  ) : (
                    <table className="min-w-full text-sm">
                      <thead className="bg-primary/5 dark:bg-dark-hover">
                        <tr className="text-left text-slate-700 dark:text-white">
                          <th className="px-4 py-2 font-semibold">Cadete</th>
                          <th className="px-4 py-2 font-semibold">Movimientos</th>
                          <th className="px-4 py-2 text-right font-semibold">Egresos</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportesSemana.egresosPorCadete.map((cadete) => (
                          <tr key={cadete.id} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">{cadete.nombre}</td>
                            <td className="px-4 py-2 text-slate-600 dark:text-dark-text-secondary">{cadete.movimientos}</td>
                            <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">
                              {formatCurrency(cadete.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
                  <div className="bg-primary/5 px-4 py-2 text-sm font-semibold text-slate-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                    Deudores
                  </div>
                  {topDeudasReporte.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                      No hay clientes con deuda registrada.
                    </p>
                  ) : (
                    <table className="min-w-full text-sm">
                      <thead className="bg-primary/5 dark:bg-dark-hover">
                        <tr className="text-left text-slate-700 dark:text-white">
                          <th className="px-4 py-2 font-semibold">Cliente</th>
                          <th className="px-4 py-2 text-right font-semibold">Deuda</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topDeudasReporte.map((cliente) => (
                          <tr key={cliente.id} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">{cliente.nombre}</td>
                            <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-300">
                              {formatCurrency(Math.abs(cliente.saldo))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </section>
          )}

          {reportesVista === 'mensual' && (
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                Reporte mensual
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-500 dark:text-dark-text-secondary">
                <select
                  value={printMonth}
                  onChange={(e) => setPrintMonth(Number(e.target.value))}
                  className="rounded-lg border border-primary/30 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-primary focus:outline-none dark:border-dark-border dark:bg-dark-card dark:text-white"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={`reportes-month-${name}`} value={idx}>{name}</option>
                  ))}
                </select>
                <select
                  value={printYear}
                  onChange={(e) => setPrintYear(Number(e.target.value))}
                  className="rounded-lg border border-primary/30 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-primary focus:outline-none dark:border-dark-border dark:bg-dark-card dark:text-white"
                >
                  {Array.from({ length: 8 }, (_, idx) => new Date().getFullYear() - 3 + idx).map((year) => (
                    <option key={`reportes-year-${year}`} value={year}>{year}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handlePrintReventaReport('mensual')}
                  className="btn-secondary btn-sm inline-flex items-center gap-2"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir reporte
                </button>
              </div>
            </div>

            {reportesMensualError ? (
              <p className="text-sm text-red-600 dark:text-red-300">{reportesMensualError}</p>
            ) : reportesMensualLoading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[...Array(4)].map((_, index) => (
                  <SkeletonLoader key={`reportes-mensual-skeleton-${index}`} type="metric" />
                ))}
              </div>
            ) : (
              <>
                <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
                  <div className="bg-primary/5 px-4 py-2 text-sm font-semibold text-slate-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                    Reventa
                  </div>
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-slate-700 dark:text-white">
                        <th className="px-4 py-2 font-semibold">Concepto</th>
                        <th className="px-4 py-2 font-semibold text-right">Productos</th>
                        <th className="px-4 py-2 font-semibold text-right">Dinero</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">Total vendido</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{Math.ceil(Number(reporteMensualResumen.totalVendidoProductos || 0)).toLocaleString('es-AR')}</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{formatCurrency(reporteMensualResumen.totalVendidoDinero)}</td>
                      </tr>
                      <tr className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">Egresos totales</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">-</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{formatCurrency(reporteMensualResumen.egresosTotales)}</td>
                      </tr>
                      <tr className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">Mercaderia entregada</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{Math.ceil(Number(reporteMensualResumen.mercaderiaEntregadaProductos || 0)).toLocaleString('es-AR')}</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{formatCurrency(reporteMensualResumen.mercaderiaEntregadaDinero)}</td>
                      </tr>
                      <tr className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">Mercaderia devuelta</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{Math.ceil(Number(reporteMensualResumen.mercaderiaDevueltaProductos || 0)).toLocaleString('es-AR')}</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{formatCurrency(reporteMensualResumen.mercaderiaDevueltaDinero)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
                  <div className="bg-primary/5 px-4 py-2 text-sm font-semibold text-slate-500 dark:bg-dark-hover dark:text-dark-text-secondary">
                    Egresos
                  </div>
                  {reporteMensualResumen.egresosPorConcepto.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                      Sin egresos en el periodo.
                    </p>
                  ) : (
                    <table className="min-w-full text-sm">
                      <thead className="bg-primary/5 dark:bg-dark-hover">
                        <tr className="text-left text-slate-700 dark:text-white">
                          <th className="px-4 py-2 font-semibold">Concepto</th>
                          <th className="px-4 py-2 text-right font-semibold">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reporteMensualResumen.egresosPorConcepto.map((item) => (
                          <tr key={`reportes-egreso-${item.concepto}`} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">{item.concepto}</td>
                            <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-white">{formatCurrency(item.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </section>
          )}
          </>
        )}
        {activeTab === 'clientes' && (
          <ClientesTab
            ref={clientesTabRef}
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'cantina' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            mode="cantina"
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'fanzolato' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            mode="fanzolato"
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'mensuales' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            mode="mensuales"
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'pedidos' && (
          <PedidosTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            tipo="local"
            showToast={showToast}
          />
        )}

        {activeTab === 'cadetes' && (
          <CadetesTab
            cadetesHook={cadetesHook}
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            showToast={showToast}
          />
        )}

        {activeTab === 'egresos' && (
          <EgresosTab
            cadetesHook={cadetesHook}
            showToast={showToast}
          />
        )}

        {activeTab === 'rendiciones' && (
          <RendicionesTab
            cadetesHook={cadetesHook}
            showToast={showToast}
          />
        )}

        {activeTab === 'arqueos' && (
          <ArqueosTab
            showToast={showToast}
          />
        )}
      </div>

      {resumenDetalle && portalReady && createPortal(
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden rounded-lg bg-white p-5 shadow-2xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{resumenDetalle.titulo}</h3>
              </div>
              <button
                type="button"
                onClick={() => setResumenDetalle(null)}
                className="rounded-md p-2 text-slate-500 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            {resumenDetalle.tipo === 'prearmados' && (
              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {resumenListas.prearmados.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                    No hay prearmados para hoy.
                  </p>
                ) : (
                  <table className="min-w-full border-separate border-spacing-0 text-sm">
                    <thead className="bg-white dark:bg-dark-card">
                      <tr className="text-left text-slate-700 dark:text-white">
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Cliente</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 text-right font-semibold shadow-sm dark:bg-dark-card">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenListas.prearmados.map((item) => (
                        <tr key={item.clienteId} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              className="text-left font-medium text-slate-700 transition hover:text-primary dark:text-white"
                              onClick={() => void openDetallePrearmado(item.clienteId, item.nombre)}
                            >
                              {item.nombre}
                            </button>
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                className="rounded-md border border-primary/20 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition hover:border-primary/50 hover:bg-primary/5 dark:border-dark-border dark:bg-dark-card dark:text-white"
                                onClick={() => triggerClientesAction({ tipo: 'prearmado-editar', clienteId: item.clienteId })}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="rounded-md border border-primary/20 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition hover:border-primary/50 hover:bg-primary/5 dark:border-dark-border dark:bg-dark-card dark:text-white"
                                onClick={() => triggerClientesAction({ tipo: 'prearmado-entregar', clienteId: item.clienteId })}
                              >
                                Entregar
                              </button>
                              <button
                                type="button"
                                className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-red-600 transition hover:border-red-400 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:bg-dark-card dark:text-red-300 dark:hover:bg-red-900/30"
                                onClick={() => triggerClientesAction({ tipo: 'prearmado-eliminar', clienteId: item.clienteId })}
                              >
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
            )}

            {resumenDetalle.tipo === 'pedidos' && (
              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {resumenListas.pedidos.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                    No hay pedidos creados hoy.
                  </p>
                ) : (
                  <table className="min-w-full border-separate border-spacing-0 text-sm">
                    <thead className="bg-white dark:bg-dark-card">
                      <tr className="text-left text-slate-700 dark:text-white">
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Pedido</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Cliente</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Estado</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Modo</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 text-right font-semibold shadow-sm dark:bg-dark-card">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenListas.pedidos.map((item) => {
                        const cadeteNombre = item.cadeteId
                          ? cadetesHook.cadetes.find((cadete) => cadete.id === item.cadeteId)?.nombre ?? 'Cadete'
                          : item.entregado
                            ? 'Local'
                            : 'Sin definir';
                        const entregaDisabled = item.entregado;
                        return (
                          <tr key={item.id} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2">
                              <button
                                type="button"
                                className="font-semibold text-slate-700 transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.pedidoReventa ? `R${item.pedidoReventa}` : item.id.slice(0, 6).toUpperCase()}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-slate-700 dark:text-white">
                              <button
                                type="button"
                                className="text-left text-slate-700 transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.nombre}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-slate-500 dark:text-dark-text-secondary">
                              {item.entregado ? 'Entregado' : 'Pendiente'}
                            </td>
                            <td className="px-4 py-2 text-slate-500 dark:text-dark-text-secondary">
                              {cadeteNombre}
                            </td>
                            <td className="px-4 py-2">
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  className={`rounded-md border px-2 py-1 text-xs font-semibold transition ${entregaDisabled
                                    ? 'border-primary/10 bg-primary/5 text-slate-400 dark:border-dark-border dark:bg-dark-hover dark:text-dark-text-secondary'
                                    : 'border-primary/20 bg-white text-slate-700 hover:border-primary/50 hover:bg-primary/5 dark:border-dark-border dark:bg-dark-card dark:text-white'
                                    }`}
                                  onClick={() => triggerClientesAction({ tipo: 'pedido-entregar', clienteId: item.clienteId })}
                                  disabled={entregaDisabled}
                                >
                                  {entregaDisabled ? 'Entregado' : 'Entregar'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {resumenDetalle.tipo === 'entregados' && (
              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {resumenListas.entregados.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                    No hay pedidos entregados hoy.
                  </p>
                ) : (
                  <table className="min-w-full border-separate border-spacing-0 text-sm">
                    <thead className="bg-white dark:bg-dark-card">
                      <tr className="text-left text-slate-700 dark:text-white">
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Pedido</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Cliente</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Modo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenListas.entregados.map((item) => {
                        const cadeteNombre = item.cadeteId
                          ? cadetesHook.cadetes.find((cadete) => cadete.id === item.cadeteId)?.nombre ?? 'Cadete'
                          : 'Local';
                        return (
                          <tr key={item.id} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2">
                              <button
                                type="button"
                                className="font-semibold text-slate-700 transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.pedidoReventa ? `R${item.pedidoReventa}` : item.id.slice(0, 6).toUpperCase()}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-slate-700 dark:text-white">
                              <button
                                type="button"
                                className="text-left text-slate-700 transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.nombre}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-slate-500 dark:text-dark-text-secondary">
                              {cadeteNombre}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {resumenDetalle.tipo === 'deudas' && (
              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {clientesConDeuda.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500 dark:text-dark-text-secondary">
                    No hay clientes con deuda registrada.
                  </p>
                ) : (
                  <table className="min-w-full border-separate border-spacing-0 text-sm">
                    <thead className="bg-white dark:bg-dark-card">
                      <tr className="text-left text-slate-700 dark:text-white">
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 font-semibold shadow-sm dark:bg-dark-card">Cliente</th>
                        <th className="sticky top-0 z-10 bg-white px-4 py-2 text-right font-semibold shadow-sm dark:bg-dark-card">Deuda</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientesConDeuda.map((cliente) => (
                        <tr key={cliente.id} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">{cliente.nombre}</td>
                          <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-300">
                            {formatCurrency(Math.abs(cliente.saldo))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

      {detallePedido && portalReady && createPortal(
        <div className="fixed inset-0 z-[100010] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl rounded-lg bg-white p-5 shadow-2xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{detallePedido.titulo}</h3>
                <p className="text-sm text-slate-500 dark:text-dark-text-secondary">{detallePedido.subtitulo}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetallePedido(null)}
                className="rounded-md p-2 text-slate-500 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            {detalleError ? (
              <p className="text-sm text-red-600 dark:text-red-300">{detalleError}</p>
            ) : detalleLoading ? (
              <p className="text-sm text-slate-500 dark:text-dark-text-secondary">Cargando...</p>
            ) : detallePedido.items.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-dark-text-secondary">Sin productos.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
                <table className="min-w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-slate-700 dark:text-white">
                      <th className="px-4 py-2 font-semibold">Producto</th>
                      <th className="px-4 py-2 font-semibold">Cantidad</th>
                      <th className="px-4 py-2 font-semibold">Unidad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detallePedido.items.map((item, index) => (
                      <tr key={`${item.nombre}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-slate-700 dark:text-white">{item.nombre}</td>
                        <td className="px-4 py-2 text-slate-700 dark:text-white">{item.cantidad}</td>
                        <td className="px-4 py-2 text-slate-700 dark:text-white">
                          {item.unidad === 'paq' ? 'Paquetes' : item.unidad}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

