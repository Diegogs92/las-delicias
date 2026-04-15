'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { formatDate, formatDateDisplay } from '../../lib/dates';
import { formatCurrency, formatNumber } from '@/lib/format';
import { useRendicionesCadetes } from '../../hooks/useRendicionesCadetes';
import type { ReventaCadete } from '@/types/database';

const SPECIAL_CLIENTE_NAMES = ['FANZOLATO', 'CANTINA'];
const normalizeClienteNombre = (value: string) => value.trim().toLowerCase();
const SPECIAL_CLIENTE_SET = new Set(SPECIAL_CLIENTE_NAMES.map(normalizeClienteNombre));
const isSpecialCliente = (nombre: string) => SPECIAL_CLIENTE_SET.has(normalizeClienteNombre(nombre));
const getEgresoGastado = (egreso: {
  cadete_id?: string | null;
  monto?: number | null;
  monto_entregado?: number | null;
}) => {
  const monto = Number(egreso.monto ?? 0);
  if (egreso.cadete_id) return monto;
  const entregado = Number(egreso.monto_entregado ?? 0);
  return monto > 0 ? monto : entregado;
};
const getEgresoEntregado = (egreso: {
  cadete_id?: string | null;
  monto?: number | null;
  monto_entregado?: number | null;
}) => {
  if (!egreso.cadete_id) return getEgresoGastado(egreso);
  return Number(egreso.monto_entregado ?? egreso.monto ?? 0);
};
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

interface RendicionesTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface PedidoEntregado {
  id: string;
  pedido_reventa?: number | null;
  fecha_entrega?: string | null;
  entregado?: boolean | null;
  cliente_id: string;
  cadete_id?: string | null;
  cliente_nombre: string;
  monto_pagado?: number | null;
  saldo_previo?: number | null;
  items: Array<{
    cantidad: number;
    reventa_productos: { precio: number };
  }>;
  promos: Array<{
    cantidad: number;
    promocion: { precio: number } | null;
  }>;
}

interface EgresoDia {
  id: string;
  fecha?: string | null;
  concepto: string;
  cadete_id: string | null;
  monto: number;
  monto_entregado?: number | null;
  observaciones?: string | null;
}

interface SalonClienteResumen {
  cliente_id: string;
  nombre: string;
  totalPedido: number;
  totalPagado: number;
}

const NORMALIZE_CONCEPTO = (concepto: string) =>
  concepto === 'Insumos Reventa' ? 'Insumos Cantina' : concepto;

export function RendicionesTab({ cadetesHook, showToast }: RendicionesTabProps) {
  const { cadetes } = cadetesHook;
  const rendicionesHook = useRendicionesCadetes();

  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [pedidoFiltro, setPedidoFiltro] = useState('');
  const [rendicionesTab, setRendicionesTab] = useState<'diarias' | 'mensuales'>('diarias');
  const [totalCobrado, setTotalCobrado] = useState(0);
  const [totalEgresos, setTotalEgresos] = useState(0);
  const [loadingResumen, setLoadingResumen] = useState(false);
  const [pedidosAll, setPedidosAll] = useState<PedidoEntregado[]>([]);
  const [egresosAll, setEgresosAll] = useState<EgresoDia[]>([]);
  const [loadingLista, setLoadingLista] = useState(false);
  const [montoRendirPorCadete, setMontoRendirPorCadete] = useState<Record<string, number>>({});
  const [arqueoRegistrado, setArqueoRegistrado] = useState<boolean | null>(null);
  const [salonMonth, setSalonMonth] = useState(() => formatMonthInput(new Date()));
  const [salonLoading, setSalonLoading] = useState(false);
  const [salonResumen, setSalonResumen] = useState<SalonClienteResumen[]>([]);

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const handleChangeFecha = (nuevaFecha: string) => {
    setFecha(nuevaFecha);
    void rendicionesHook.refetch(nuevaFecha);
  };

  const pedidosConTotalesAll = useMemo(
    () =>
      pedidosAll.map((pedido) => {
        const itemsTotal = (pedido.items ?? []).reduce(
          (sum, item) => sum + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
          0
        );
        const promosTotal = (pedido.promos ?? []).reduce(
          (sum, promo) => sum + promo.cantidad * Number(promo.promocion?.precio ?? 0),
          0
        );
        return { ...pedido, totalPedido: itemsTotal + promosTotal };
      }),
    [pedidosAll]
  );

  const cargarResumen = useCallback(async () => {
    if (!isValidDateString(fecha)) {
      setTotalCobrado(0);
      setTotalEgresos(0);
      setMontoRendirPorCadete({});
      setArqueoRegistrado(null);
      return;
    }

    setLoadingResumen(true);
    try {
      const withPagosSelect =
        'id, fecha_entrega, entregado, cliente_id, cadete_id, cliente:reventa_clientes(nombre), monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const baseSelect =
        'id, fecha_entrega, entregado, cliente_id, cadete_id, cliente:reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const fallbackSelect =
        'id, fecha_entrega, entregado, cliente_id, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';

      let { data: pedidosData, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect)
        .eq('fecha_entrega', fecha)
        .eq('entregado', true);

      if (pedidosError) {
        const message = (pedidosError as any)?.message ?? '';
        if (
          message.toLowerCase().includes('monto_pagado') ||
          message.toLowerCase().includes('saldo_previo') ||
          message.toLowerCase().includes('reventa_clientes') ||
          message.toLowerCase().includes('relationship')
        ) {
          const fallback = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select(
              message.toLowerCase().includes('reventa_clientes') || message.toLowerCase().includes('relationship')
                ? fallbackSelect
                : baseSelect
            )
            .eq('fecha_entrega', fecha)
            .eq('entregado', true);
          pedidosError = fallback.error;
          pedidosData = fallback.data;
        }
      }

      if (pedidosError) throw pedidosError;

      const pedidosFiltrados = (pedidosData ?? []).filter((pedido: any) => pedido.entregado === true);

      const totalPedidos = pedidosFiltrados.reduce(
        (acc: number, pedido: any) => acc + Number(pedido.monto_pagado ?? 0),
        0
      );

      let { data: egresosData, error: egresosError } = await (supabase as any)
        .from('reventa_egresos')
        .select('id, concepto, cadete_id, monto, monto_entregado, observaciones')
        .eq('fecha', fecha);

      if (egresosError) {
        const message = (egresosError as any)?.message ?? '';
        if (message.toLowerCase().includes('observaciones')) {
          const retry = await (supabase as any)
            .from('reventa_egresos')
            .select('id, concepto, cadete_id, monto, monto_entregado')
            .eq('fecha', fecha);
          egresosError = retry.error;
          egresosData = retry.data;
        }

        if (egresosError && message.toLowerCase().includes('monto_entregado')) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('id, concepto, cadete_id, monto')
            .eq('fecha', fecha);
          egresosError = fallback.error;
          egresosData = fallback.data;
        }
      }

      if (egresosError) throw egresosError;

      const { data: arqueoData, error: arqueoError } = await (supabase as any)
        .from('reventa_arqueos')
        .select('id')
        .eq('fecha', fecha)
        .maybeSingle();

      if (arqueoError && arqueoError.code !== 'PGRST116') {
        console.error('Error cargando arqueo de caja:', arqueoError);
        setArqueoRegistrado(null);
      } else {
        setArqueoRegistrado(Boolean(arqueoData?.id));
      }

      const totalEgresos = (egresosData ?? []).reduce(
        (acc: number, row: any) => acc + getEgresoGastado(row),
        0
      );
      const totalDevoluciones = (egresosData ?? []).reduce((acc: number, row: any) => {
        if (!row.cadete_id) return acc;
        const entregado = Number(row.monto_entregado ?? row.monto ?? 0);
        const gastado = Number(row.monto ?? 0);
        const devuelto = entregado - gastado;
        return devuelto > 0 ? acc + devuelto : acc;
      }, 0);

      const pagosPorCadete: Record<string, number> = {};
      pedidosFiltrados.forEach((pedido: any) => {
        const cadeteId = pedido.cadete_id;
        if (!cadeteId) return;
        const recibido = Number(pedido.monto_pagado ?? 0);
        pagosPorCadete[cadeteId] = (pagosPorCadete[cadeteId] ?? 0) + recibido;
      });

      const egresosPorCadete: Record<string, number> = {};
      (egresosData ?? []).forEach((egreso: any) => {
        const cadeteId = egreso.cadete_id;
        if (!cadeteId) return;
        const monto = getEgresoGastado(egreso);
        egresosPorCadete[cadeteId] = (egresosPorCadete[cadeteId] ?? 0) + monto;
      });

      const devolucionesPorCadete: Record<string, number> = {};
      (egresosData ?? []).forEach((egreso: any) => {
        const cadeteId = egreso.cadete_id;
        if (!cadeteId) return;
        const entregado = Number(egreso.monto_entregado ?? egreso.monto ?? 0);
        const gastado = Number(egreso.monto ?? 0);
        const devuelto = entregado - gastado;
        if (devuelto > 0) {
          devolucionesPorCadete[cadeteId] = (devolucionesPorCadete[cadeteId] ?? 0) + devuelto;
        }
      });

      const montoRendirPorCadete: Record<string, number> = {};
      const cadeteIds = new Set<string>();
      Object.keys(pagosPorCadete).forEach((id) => cadeteIds.add(id));
      Object.keys(egresosPorCadete).forEach((id) => cadeteIds.add(id));
      Object.keys(devolucionesPorCadete).forEach((id) => cadeteIds.add(id));
      (rendicionesHook.rendiciones ?? []).forEach((rendicion: any) => {
        if (rendicion.cadete_id) cadeteIds.add(rendicion.cadete_id);
      });

      cadeteIds.forEach((cadeteId) => {
        const pagos = pagosPorCadete[cadeteId] ?? 0;
        const egreso = egresosPorCadete[cadeteId] ?? 0;
        const devuelto = devolucionesPorCadete[cadeteId] ?? 0;
        montoRendirPorCadete[cadeteId] = pagos - egreso + devuelto;
      });

      setMontoRendirPorCadete(montoRendirPorCadete);
      setTotalCobrado(totalPedidos + totalDevoluciones);
      setTotalEgresos(totalEgresos);
    } catch (err) {
      console.error('Error cargando resumen de rendiciones:', err);
      showToast('Error al cargar resumen de rendiciones', 'error');
    } finally {
      setLoadingResumen(false);
    }
  }, [fecha, isValidDateString, rendicionesHook.rendiciones, showToast]);

  useEffect(() => {
    void cargarResumen();
  }, [cargarResumen]);

  const cargarLista = useCallback(async () => {
    setLoadingLista(true);
    try {
      const withPagosAndPromosSelect =
        'id, pedido_reventa, fecha_entrega, entregado, cliente_id, cadete_id, cliente:reventa_clientes(nombre), monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio)), promos:reventa_pedido_promociones(cantidad, promocion:promociones(precio))';
      const withPagosSelect =
        'id, pedido_reventa, fecha_entrega, entregado, cliente_id, cadete_id, cliente:reventa_clientes(nombre), monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const fallbackSelect =
        'id, pedido_reventa, fecha_entrega, entregado, cliente_id, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';

      const PAGE_SIZE = 1000;
      let selectToUse = withPagosAndPromosSelect;
      let pedidosData: any[] = [];
      let offset = 0;
      let keepGoing = true;

      while (keepGoing) {
        let { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select(selectToUse)
          .eq('entregado', true)
          .order('fecha_entrega', { ascending: false, nullsFirst: false })
          .order('pedido_reventa', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1);

        if (error) {
          const message = (error as any)?.message ?? '';
          if (
            selectToUse === withPagosAndPromosSelect &&
            (message.toLowerCase().includes('promociones') || message.toLowerCase().includes('promos'))
          ) {
            selectToUse = withPagosSelect;
            continue;
          }
          if (
            selectToUse !== fallbackSelect &&
            (message.toLowerCase().includes('monto_pagado') ||
              message.toLowerCase().includes('saldo_previo') ||
              message.toLowerCase().includes('reventa_clientes') ||
              message.toLowerCase().includes('relationship'))
          ) {
            selectToUse = fallbackSelect;
            continue;
          }
          throw error;
        }

        const batch = data ?? [];
        pedidosData = pedidosData.concat(batch);
        if (batch.length < PAGE_SIZE) {
          keepGoing = false;
        } else {
          offset += PAGE_SIZE;
        }
      }

      const pedidosFiltrados = (pedidosData ?? []).filter((pedido: any) => pedido.entregado === true);

      let clientesMap: Record<string, string> = {};
      const needsClienteLookup = pedidosFiltrados.some((pedido: any) => !pedido.cliente?.nombre);
      if (needsClienteLookup) {
        const clienteIds = Array.from(
          new Set(pedidosFiltrados.map((pedido: any) => pedido.cliente_id).filter(Boolean))
        );
        if (clienteIds.length) {
          const { data: clientesData, error: clientesError } = await (supabase as any)
            .from('reventa_clientes')
            .select('id, nombre')
            .in('id', clienteIds);
          if (clientesError) throw clientesError;
          clientesMap = (clientesData ?? []).reduce((acc: Record<string, string>, cliente: any) => {
            acc[cliente.id] = cliente.nombre;
            return acc;
          }, {});
        }
      }

      const pedidosParsed = pedidosFiltrados.map((pedido: any) => ({
        id: pedido.id,
        pedido_reventa: pedido.pedido_reventa ?? null,
        fecha_entrega: pedido.fecha_entrega ?? null,
        cliente_id: pedido.cliente_id,
        cadete_id: pedido.cadete_id,
        cliente_nombre: pedido.cliente?.nombre ?? clientesMap[pedido.cliente_id] ?? 'Cliente',
        monto_pagado: pedido.monto_pagado ?? null,
        saldo_previo: pedido.saldo_previo ?? null,
        items: pedido.items ?? [],
        promos: pedido.promos ?? [],
      }));

      const egresosFullSelect = 'id, fecha, concepto, cadete_id, monto, monto_entregado, observaciones';
      const egresosNoObsSelect = 'id, fecha, concepto, cadete_id, monto, monto_entregado';
      const egresosMinimalSelect = 'id, fecha, concepto, cadete_id, monto';

      let egresosSelect = egresosFullSelect;
      let egresosData: any[] = [];
      let egresosOffset = 0;
      let egresosKeepGoing = true;

      while (egresosKeepGoing) {
        const { data, error } = await (supabase as any)
          .from('reventa_egresos')
          .select(egresosSelect)
          .order('fecha', { ascending: false, nullsFirst: false })
          .range(egresosOffset, egresosOffset + 999);

        if (error) {
          const message = (error as any)?.message ?? '';
          if (egresosSelect === egresosFullSelect && message.toLowerCase().includes('observaciones')) {
            egresosSelect = egresosNoObsSelect;
            continue;
          }
          if (egresosSelect !== egresosMinimalSelect && message.toLowerCase().includes('monto_entregado')) {
            egresosSelect = egresosMinimalSelect;
            continue;
          }
          throw error;
        }

        const batch = data ?? [];
        egresosData = egresosData.concat(batch);
        if (batch.length < 1000) {
          egresosKeepGoing = false;
        } else {
          egresosOffset += 1000;
        }
      }

      setPedidosAll(pedidosParsed);
      setEgresosAll(egresosData ?? []);
    } catch (err) {
      console.error('Error cargando listado de rendiciones:', err);
      showToast('Error al cargar rendiciones', 'error');
    } finally {
      setLoadingLista(false);
    }
  }, [showToast]);

  useEffect(() => {
    void cargarLista();
  }, [cargarLista]);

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

  const cargarSalonRendiciones = useCallback(async () => {
    if (!salonMonthRange) return;
    setSalonLoading(true);
    try {
      const { data: clientesSalon, error: clientesError } = await (supabase as any)
        .from('reventa_clientes_salon')
        .select('id, nombre')
        .order('created_at', { ascending: false });
      if (clientesError) throw clientesError;

      const clientes = (clientesSalon ?? [])
        .map((row: any) => ({
          cliente_id: row.id,
          nombre: row?.nombre ?? 'Cliente',
        }))
        .filter((row: any) => row.cliente_id);

      const [pedidosRes, pagosRes] = await Promise.all([
        (supabase as any)
          .from('reventa_pedidos_salon')
          .select('salon_cliente_id, fecha, items:reventa_pedido_salon_items(cantidad, precio)')
          .gte('fecha', salonMonthRange.start)
          .lte('fecha', salonMonthRange.end),
        (supabase as any)
          .from('reventa_pagos_salon')
          .select('salon_cliente_id, monto_pagado')
          .eq('mes', salonMonthDate),
      ]);

      if (pedidosRes.error) throw pedidosRes.error;
      if (pagosRes.error) throw pagosRes.error;

      const pedidosMap: Record<string, number> = {};
      (pedidosRes.data ?? []).forEach((pedido: any) => {
        if (!pedido?.salon_cliente_id) return;
        const total = (pedido.items ?? []).reduce(
          (acc: number, item: any) => acc + Number(item.cantidad ?? 0) * Number(item.precio ?? 0),
          0
        );
        pedidosMap[pedido.salon_cliente_id] = (pedidosMap[pedido.salon_cliente_id] ?? 0) + total;
      });

      const pagosMap: Record<string, number> = {};
      (pagosRes.data ?? []).forEach((pago: any) => {
        if (!pago?.salon_cliente_id) return;
        pagosMap[pago.salon_cliente_id] = Number(pago.monto_pagado ?? 0);
      });

      const resumen = clientes.map((cliente: any) => ({
        cliente_id: cliente.cliente_id,
        nombre: cliente.nombre,
        totalPedido: pedidosMap[cliente.cliente_id] ?? 0,
        totalPagado: pagosMap[cliente.cliente_id] ?? 0,
      }));

      setSalonResumen(resumen);
    } catch (err) {
      console.error('Error cargando rendiciones mensuales:', err);
      showToast('No se pudieron cargar las rendiciones mensuales.', 'error');
    } finally {
      setSalonLoading(false);
    }
  }, [salonMonthDate, salonMonthRange, showToast]);

  useEffect(() => {
    void cargarSalonRendiciones();
  }, [cargarSalonRendiciones]);

  const pedidosPorFecha = useMemo(() => {
    const map = new Map<string, Array<PedidoEntregado & { totalPedido: number }>>();
    pedidosConTotalesAll.forEach((pedido) => {
      const fechaEntrega = pedido.fecha_entrega ?? 'sin-fecha';
      const bucket = map.get(fechaEntrega) ?? [];
      bucket.push(pedido);
      map.set(fechaEntrega, bucket);
    });
    return map;
  }, [pedidosConTotalesAll]);

  const egresosPorFecha = useMemo(() => {
    const map = new Map<string, EgresoDia[]>();
    egresosAll.forEach((egreso) => {
      const fechaEgreso = egreso.fecha;
      if (!fechaEgreso) return;
      const bucket = map.get(fechaEgreso) ?? [];
      bucket.push(egreso);
      map.set(fechaEgreso, bucket);
    });
    return map;
  }, [egresosAll]);

  const pedidoFiltroNorm = pedidoFiltro.trim().toLowerCase().replace(/^r/i, '');

  const fechasListado = useMemo(() => {
    const fechasSet = new Set<string>();
    pedidosPorFecha.forEach((_, fechaKey) => fechasSet.add(fechaKey));
    egresosPorFecha.forEach((_, fechaKey) => fechasSet.add(fechaKey));
    // 'sin-fecha' va al final, el resto ordenado descendente
    let all = Array.from(fechasSet)
      .filter((k) => k !== 'sin-fecha')
      .sort((a, b) => b.localeCompare(a));
    if (pedidosPorFecha.has('sin-fecha')) all.push('sin-fecha');
    if (fechaFiltro && isValidDateString(fechaFiltro)) {
      all = all.filter((fechaKey) => fechaKey === fechaFiltro);
    }
    if (pedidoFiltroNorm) {
      all = all.filter((fechaKey) => {
        const pedidos = pedidosPorFecha.get(fechaKey) ?? [];
        return pedidos.some((p) =>
          String(p.pedido_reventa ?? '').includes(pedidoFiltroNorm)
        );
      });
    }
    return all;
  }, [pedidosPorFecha, egresosPorFecha, fechaFiltro, pedidoFiltroNorm, isValidDateString]);
  const cadetesMap = useMemo(() => {
    return cadetes.reduce((acc: Record<string, string>, cadete) => {
      acc[cadete.id] = cadete.nombre;
      return acc;
    }, {});
  }, [cadetes]);
  const totalRendir = totalCobrado - totalEgresos;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-[0.45em] text-slate-500 dark:text-dark-text-secondary">
            Rendiciones
          </p>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
            Rendición de cadetes
          </h2>
          <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
            Controla ingresos, egresos y cierres de caja.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {rendicionesTab === 'diarias' && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Fecha</label>
              <input
                type="date"
                className="input-field"
                value={fecha}
                onChange={(e) => handleChangeFecha(e.target.value)}
              />
            </div>
          )}
          {rendicionesTab === 'mensuales' && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Mes</label>
              <input
                type="month"
                className="input-field"
                value={salonMonth}
                onChange={(e) => setSalonMonth(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'diarias', label: 'Rendiciones diarias' },
          { key: 'mensuales', label: 'Rendiciones mensuales' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setRendicionesTab(tab.key as 'diarias' | 'mensuales')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-150 ${
              rendicionesTab === tab.key
                ? 'bg-primary text-white'
                : 'border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {rendicionesTab === 'diarias' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
                Total cobrado
              </p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                {formatCurrency(totalCobrado)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
                Cobros registrados a cadetes.
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
                Total egresos
              </p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                {formatCurrency(totalEgresos)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
                Gastos asignados al día.
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
                Total a rendir
              </p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                {formatCurrency(totalRendir)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
                Diferencia entre cobros y egresos.
              </p>
            </div>
          </div>

          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.5em] text-slate-500 dark:text-dark-text-secondary">
                  Rendiciones del día
                </p>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                  Historial de rendiciones
                </h3>
              </div>
              {loadingResumen && (
                <p className="text-xs text-slate-500 dark:text-dark-text-secondary">
                  Actualizando resumen...
                </p>
              )}
            </div>

            <div className="rounded-lg border border-primary/15 bg-primary/5 p-3 text-sm text-slate-900 dark:border-dark-border dark:bg-dark-bg dark:text-dark-text">
              <div className="flex items-center justify-between">
                <span>ENTRADA</span>
                <span className="font-semibold text-green-600 dark:text-green-300">
                  {formatCurrency(totalCobrado)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span>SALIDA</span>
                <span className="font-semibold text-red-600 dark:text-red-300">
                  {formatCurrency(totalEgresos)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-primary/10 pt-2 dark:border-dark-border">
                <span className="font-semibold">Total a rendir</span>
                <span className="font-semibold">
                  {formatCurrency(totalRendir)}
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {rendicionesTab === 'mensuales' && (
        <div className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
              Rendiciones mensuales
            </p>
            <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
              Clientes con precio de salón
            </h3>
          </div>
        </div>

        <div className="rounded-lg border border-primary/15 bg-primary/5 p-3 text-sm text-slate-900 dark:border-dark-border dark:bg-dark-bg dark:text-dark-text">
          <div className="flex items-center justify-between">
            <span>Total pedido</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatCurrency(salonResumen.reduce((acc, row) => acc + row.totalPedido, 0))}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>Total pagado</span>
            <span className="font-semibold text-green-600 dark:text-green-300">
              {formatCurrency(salonResumen.reduce((acc, row) => acc + row.totalPagado, 0))}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-primary/10 pt-2 dark:border-dark-border">
            <span className="font-semibold">Pendiente</span>
            <span className="font-semibold">
              {formatCurrency(
                salonResumen.reduce((acc, row) => acc + (row.totalPedido - row.totalPagado), 0)
              )}
            </span>
          </div>
          {salonLoading && (
            <p className="mt-2 text-xs text-slate-500 dark:text-dark-text-secondary">
              Actualizando resumen...
            </p>
          )}
        </div>

        {salonLoading ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">Cargando...</p>
        ) : salonResumen.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
            No hay rendiciones mensuales para {formatMonthLabel(salonMonth)}.
          </p>
        ) : (
          <div className="space-y-2">
            {salonResumen.map((row) => {
              const diferencia = row.totalPedido - row.totalPagado;
              return (
                <div
                  key={row.cliente_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/15 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {row.nombre}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-dark-text-secondary">
                      Total pedido: {formatCurrency(row.totalPedido)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-dark-text-secondary">
                      Pagado: {formatCurrency(row.totalPagado)}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold ${
                      diferencia > 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-green-600 dark:text-green-400'
                    }`}
                  >
                    {diferencia > 0 ? 'Falta' : 'Al dia'}: {formatCurrency(Math.abs(diferencia))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      )}

      {rendicionesTab === 'diarias' && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="text-sm uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
                Historial de rendiciones
              </p>
              <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                {fechaFiltro
                  ? `Rendiciones del ${formatDateDisplay(fechaFiltro)}`
                  : 'Todas las rendiciones'}
              </h3>
            </div>
            <div className="ml-auto flex flex-wrap items-start gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-slate-900 dark:text-white">N° de pedido</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="R2555..."
                  value={pedidoFiltro}
                  onChange={(e) => setPedidoFiltro(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-slate-900 dark:text-white">Filtrar por día</label>
                <input
                  type="date"
                  className="input-field"
                  value={fechaFiltro}
                  onChange={(e) => setFechaFiltro(e.target.value)}
                />
                {fechaFiltro && (
                  <button
                    type="button"
                    className="mt-2 text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                    onClick={() => setFechaFiltro('')}
                  >
                    Ver todas
                  </button>
                )}
              </div>
            </div>
          </div>

        {loadingLista ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
            Cargando rendiciones...
          </p>
        ) : fechasListado.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
            {fechaFiltro
              ? 'No hay rendiciones registradas para esta fecha.'
              : 'No hay rendiciones registradas.'}
          </p>
        ) : (
          <div className="space-y-4">
            {fechasListado.map((fechaKey) => {
              const pedidosFecha = pedidosPorFecha.get(fechaKey) ?? [];
              const egresosFecha = egresosPorFecha.get(fechaKey) ?? [];

              const gruposIds = new Set<string>();
              pedidosFecha.forEach((pedido) => {
                gruposIds.add(pedido.cadete_id ?? 'local');
              });
              egresosFecha.forEach((egreso) => {
                gruposIds.add(egreso.cadete_id ?? 'local');
              });
              const grupos = Array.from(gruposIds).sort((a, b) => {
                if (a === 'local') return 1;
                if (b === 'local') return -1;
                const nameA = cadetesMap[a] ?? '';
                const nameB = cadetesMap[b] ?? '';
                return nameA.localeCompare(nameB, 'es');
              });
              return (
                <div
                  key={fechaKey}
                  className="rounded-xl border border-primary/15 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {fechaKey === 'sin-fecha' ? 'Sin fecha de entrega' : formatDateDisplay(fechaKey)}
                    </h4>
                    <div className="text-sm text-slate-600 dark:text-white/70">
                      {formatNumber(pedidosFecha.length)} pedidos - {formatNumber(egresosFecha.length)} egresos
                    </div>
                  </div>
                  <div className="mt-4 space-y-4">
                    {grupos.map((grupoId) => {
                      const pedidosGrupo = pedidosFecha.filter(
                        (pedido) => (pedido.cadete_id ?? 'local') === grupoId
                      );
                      const egresosGrupo = egresosFecha.filter(
                        (egreso) => (egreso.cadete_id ?? 'local') === grupoId
                      );
                      const cadeteNombre =
                        grupoId === 'local' ? 'Entrega en local' : cadetesMap[grupoId] ?? 'Cadete';

                      return (
                        <div
                          key={`${fechaKey}-${grupoId}`}
                          className="rounded-lg border border-primary/10 bg-primary/5 p-3 dark:border-dark-border dark:bg-dark-bg"
                        >
                          <div className="mb-3 flex items-center justify-between">
                            <h5 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {cadeteNombre}
                            </h5>
                            <span className="text-xs text-slate-500 dark:text-dark-text-secondary">
                              {formatNumber(pedidosGrupo.length)} pedidos - {formatNumber(egresosGrupo.length)} egresos
                            </span>
                          </div>
                          <div className="grid gap-4 lg:grid-cols-2">
                            <div className="space-y-2">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                Pedidos entregados
                              </p>
                              {pedidosGrupo.length === 0 ? (
                                <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
                                  No hay pedidos entregados.
                                </p>
                              ) : (
                                pedidosGrupo.map((pedido) => {
                                  const esEspecial = isSpecialCliente(pedido.cliente_nombre);
                                  const montoPagado = pedido.monto_pagado;
                                  return (
                                    <div
                                      key={pedido.id}
                                      className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-bg"
                                    >
                                      <div className="flex flex-col">
                                        <div className="flex items-center gap-2">
                                          <span className="font-semibold text-slate-900 dark:text-white">
                                            {pedido.cliente_nombre}
                                          </span>
                                          {pedido.pedido_reventa && (
                                            <span className="text-xs text-slate-400 dark:text-white/40">
                                              R{pedido.pedido_reventa}
                                            </span>
                                          )}
                                        </div>
                                        <span className="text-slate-500 dark:text-white/60">
                                          Total: {formatCurrency(pedido.totalPedido)}
                                        </span>
                                      </div>
                                      <div className="text-right text-slate-900 dark:text-white">
                                        {esEspecial || montoPagado === null || montoPagado === undefined ? (
                                          <span className="text-slate-500 dark:text-white/60">Sin cobro</span>
                                        ) : (
                                          <span className="font-semibold">
                                            Pago: {formatCurrency(montoPagado)}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                            <div className="space-y-2">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">Egresos</p>
                              {egresosGrupo.length === 0 ? (
                                <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
                                  No hay egresos registrados.
                                </p>
                              ) : (
                                egresosGrupo.map((egreso) => {
                                  const isLocal = !egreso.cadete_id;
                                  const montoGastado = getEgresoGastado(egreso);
                                  const montoEntregado = getEgresoEntregado(egreso);
                                  const diferencia = isLocal ? 0 : montoEntregado - montoGastado;
                                  return (
                                    <div
                                      key={egreso.id}
                                      className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-bg"
                                    >
                                      <div className="flex flex-col">
                                        <span className="font-semibold text-slate-900 dark:text-white">
                                          {NORMALIZE_CONCEPTO(egreso.concepto)}
                                        </span>
                                        <div className="text-slate-500 dark:text-white/60">
                                          {isLocal ? (
                                            <>Gastado: {formatCurrency(montoGastado)}</>
                                          ) : (
                                            <>
                                              Entregado: {formatCurrency(montoEntregado)} - Gastado: {formatCurrency(montoGastado)}
                                              {Math.abs(diferencia) > 0.01 ? (
                                                <>
                                                  {' - '}
                                                  <span
                                                    className={
                                                      diferencia > 0
                                                        ? 'text-emerald-700 dark:text-emerald-300'
                                                        : 'text-slate-900 dark:text-white'
                                                    }
                                                  >
                                                    {diferencia > 0 ? 'Devuelve' : 'Reintegro'}: {formatCurrency(Math.abs(diferencia))}
                                                  </span>
                                                </>
                                              ) : (
                                                ''
                                              )}
                                            </>
                                          )}
                                        </div>
                                        {egreso.observaciones && (
                                          <div className="text-slate-500 dark:text-white/60">
                                            {egreso.observaciones}
                                          </div>
                                        )}
                                      </div>
                                      <div className="text-right text-slate-900 dark:text-white">
                                        <span className="font-semibold">
                                          {isLocal
                                            ? formatCurrency(montoGastado)
                                            : diferencia >= 0
                                              ? formatCurrency(diferencia)
                                              : `-${formatCurrency(Math.abs(diferencia))}`}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      )}

      {rendicionesTab === 'diarias' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
            arqueoRegistrado
              ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-800/50 dark:bg-green-900/30 dark:text-green-100'
              : 'border-amber-200 bg-amber-50 text-slate-900 dark:border-amber-800/50 dark:bg-amber-900/30 dark:text-white'
          }`}
        >
          <span>
            {arqueoRegistrado
              ? `Arqueo de caja realizado para ${formatDateDisplay(fecha)}.`
              : `Arqueo de caja pendiente para ${formatDateDisplay(fecha)}.`}
          </span>
          <Link
            href={`/reventa?tab=arqueos&fecha=${fecha}`}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              arqueoRegistrado
                ? 'border border-green-300 bg-white text-green-800 hover:bg-green-100 dark:border-green-700 dark:bg-green-900/40 dark:text-green-100 dark:hover:bg-green-900/60'
                : 'border border-amber-300 bg-white text-slate-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/40 dark:text-white dark:hover:bg-amber-900/60'
            }`}
          >
            {arqueoRegistrado ? 'Revisar arqueo' : 'Realizar arqueo'}
          </Link>
        </div>
      )}
    </div>
  );
}

