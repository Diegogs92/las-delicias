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

interface RendicionesTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface PedidoEntregado {
  id: string;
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

const NORMALIZE_CONCEPTO = (concepto: string) =>
  concepto === 'Insumos Reventa' ? 'Insumos Cantina' : concepto;

export function RendicionesTab({ cadetesHook, showToast }: RendicionesTabProps) {
  const { cadetes } = cadetesHook;
  const rendicionesHook = useRendicionesCadetes();

  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [totalCobrado, setTotalCobrado] = useState(0);
  const [totalEgresos, setTotalEgresos] = useState(0);
  const [loadingResumen, setLoadingResumen] = useState(false);
  const [pedidosAll, setPedidosAll] = useState<PedidoEntregado[]>([]);
  const [egresosAll, setEgresosAll] = useState<EgresoDia[]>([]);
  const [loadingLista, setLoadingLista] = useState(false);
  const [montoRendirPorCadete, setMontoRendirPorCadete] = useState<Record<string, number>>({});
  const [arqueoRegistrado, setArqueoRegistrado] = useState<boolean | null>(null);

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
        return { ...pedido, totalPedido: itemsTotal };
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

      const totalEgresos = (egresosData ?? []).reduce((acc: number, row: any) => acc + Number(row.monto ?? 0), 0);
      const totalDevoluciones = (egresosData ?? []).reduce((acc: number, row: any) => {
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
        const monto = Number(egreso.monto ?? 0);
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
      const withPagosSelect =
        'id, fecha_entrega, entregado, cliente_id, cadete_id, cliente:reventa_clientes(nombre), monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const baseSelect =
        'id, fecha_entrega, entregado, cliente_id, cadete_id, cliente:reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const fallbackSelect =
        'id, fecha_entrega, entregado, cliente_id, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';

      let { data: pedidosData, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect)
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
            .eq('entregado', true);
          pedidosError = fallback.error;
          pedidosData = fallback.data;
        }
      }

      if (pedidosError) throw pedidosError;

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
        fecha_entrega: pedido.fecha_entrega ?? null,
        cliente_id: pedido.cliente_id,
        cadete_id: pedido.cadete_id,
        cliente_nombre: pedido.cliente?.nombre ?? clientesMap[pedido.cliente_id] ?? 'Cliente',
        monto_pagado: pedido.monto_pagado ?? null,
        saldo_previo: pedido.saldo_previo ?? null,
        items: pedido.items ?? [],
      }));

      let { data: egresosData, error: egresosError } = await (supabase as any)
        .from('reventa_egresos')
        .select('id, fecha, concepto, cadete_id, monto, monto_entregado, observaciones');

      if (egresosError) {
        const message = (egresosError as any)?.message ?? '';
        if (message.toLowerCase().includes('observaciones')) {
          const retry = await (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, concepto, cadete_id, monto, monto_entregado');
          egresosError = retry.error;
          egresosData = retry.data;
        }

        if (egresosError && message.toLowerCase().includes('monto_entregado')) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('id, fecha, concepto, cadete_id, monto');
          egresosError = fallback.error;
          egresosData = fallback.data;
        }
      }

      if (egresosError) throw egresosError;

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

  const pedidosPorFecha = useMemo(() => {
    const map = new Map<string, Array<PedidoEntregado & { totalPedido: number }>>();
    pedidosConTotalesAll.forEach((pedido) => {
      const fechaEntrega = pedido.fecha_entrega;
      if (!fechaEntrega) return;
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

  const fechasListado = useMemo(() => {
    const fechasSet = new Set<string>();
    pedidosPorFecha.forEach((_, fechaKey) => fechasSet.add(fechaKey));
    egresosPorFecha.forEach((_, fechaKey) => fechasSet.add(fechaKey));
    const all = Array.from(fechasSet).sort((a, b) => b.localeCompare(a));
    if (!fechaFiltro) return all;
    if (!isValidDateString(fechaFiltro)) return all;
    return all.filter((fechaKey) => fechaKey === fechaFiltro);
  }, [pedidosPorFecha, egresosPorFecha, fechaFiltro, isValidDateString]);
  const cadetesMap = useMemo(() => {
    return cadetes.reduce((acc: Record<string, string>, cadete) => {
      acc[cadete.id] = cadete.nombre;
      return acc;
    }, {});
  }, [cadetes]);

  return (
    <div className="space-y-6">
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Rendiciones del dia
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              Historial de rendiciones
            </h2>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-primary-dark dark:text-white">Fecha</label>
            <input
              type="date"
              className="input-field"
              value={fecha}
              onChange={(e) => handleChangeFecha(e.target.value)}
            />
          </div>
        </div>

        <div className="rounded-lg border border-primary/15 bg-primary/5 p-3 text-sm text-primary-dark dark:border-dark-border dark:bg-dark-bg dark:text-dark-text">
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
              {formatCurrency(totalCobrado - totalEgresos)}
            </span>
          </div>
          {loadingResumen && (
            <p className="mt-2 text-xs text-primary-dark/60 dark:text-dark-text-secondary">
              Actualizando resumen...
            </p>
          )}
        </div>
      </div>

      <div className="card space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="text-sm uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                Historial de rendiciones
              </p>
              <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                {fechaFiltro
                  ? `Rendiciones del ${formatDateDisplay(fechaFiltro)}`
                  : 'Todas las rendiciones'}
              </h3>
            </div>
          <div className="ml-auto flex flex-wrap items-start gap-6">
            <div className="space-y-1">
              <label className="text-sm font-medium text-primary-dark dark:text-white">Fecha</label>
              <input
                type="date"
                className="input-field"
                value={fechaFiltro}
                onChange={(e) => setFechaFiltro(e.target.value)}
              />
              <button
                type="button"
                className="mt-2 text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                onClick={() => setFechaFiltro('')}
              >
                Ver todas
              </button>
            </div>
          </div>
        </div>

        {loadingLista ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando rendiciones...
          </p>
        ) : fechasListado.length === 0 ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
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
                    <h4 className="text-lg font-semibold text-primary-dark dark:text-white">
                      {formatDateDisplay(fechaKey)}
                    </h4>
                    <div className="text-sm text-primary-dark/70 dark:text-white/70">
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
                            <h5 className="text-sm font-semibold text-primary-dark dark:text-white">
                              {cadeteNombre}
                            </h5>
                            <span className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                              {formatNumber(pedidosGrupo.length)} pedidos - {formatNumber(egresosGrupo.length)} egresos
                            </span>
                          </div>
                          <div className="grid gap-4 lg:grid-cols-2">
                            <div className="space-y-2">
                              <p className="text-sm font-semibold text-primary-dark dark:text-white">
                                Pedidos entregados
                              </p>
                              {pedidosGrupo.length === 0 ? (
                                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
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
                                        <span className="font-semibold text-primary-dark dark:text-white">
                                          {pedido.cliente_nombre}
                                        </span>
                                        <span className="text-primary-dark/60 dark:text-white/60">
                                          Total: {formatCurrency(pedido.totalPedido)}
                                        </span>
                                      </div>
                                      <div className="text-right text-primary-dark dark:text-white">
                                        {esEspecial || montoPagado === null || montoPagado === undefined ? (
                                          <span className="text-primary-dark/60 dark:text-white/60">Sin cobro</span>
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
                              <p className="text-sm font-semibold text-primary-dark dark:text-white">Egresos</p>
                              {egresosGrupo.length === 0 ? (
                                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                                  No hay egresos registrados.
                                </p>
                              ) : (
                                egresosGrupo.map((egreso) => {
                                  const montoGastado = Number(egreso.monto ?? 0);
                                  const montoEntregado = Number(egreso.monto_entregado ?? egreso.monto ?? 0);
                                  const diferencia = montoEntregado - montoGastado;
                                  return (
                                    <div
                                      key={egreso.id}
                                      className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-bg"
                                    >
                                      <div className="flex flex-col">
                                        <span className="font-semibold text-primary-dark dark:text-white">
                                          {NORMALIZE_CONCEPTO(egreso.concepto)}
                                        </span>
                                        <div className="text-primary-dark/60 dark:text-white/60">
                                          Entregado: {formatCurrency(montoEntregado)} - Gastado: {formatCurrency(montoGastado)}
                                          {Math.abs(diferencia) > 0.01 ? (
                                            <>
                                              {' - '}
                                              <span
                                                className={
                                                  diferencia > 0
                                                    ? 'text-emerald-700 dark:text-emerald-300'
                                                    : 'text-amber-700 dark:text-amber-300'
                                                }
                                              >
                                                {diferencia > 0 ? 'Devuelve' : 'Reintegro'}: {formatCurrency(Math.abs(diferencia))}
                                              </span>
                                            </>
                                          ) : (
                                            ''
                                          )}
                                        </div>
                                        {egreso.observaciones && (
                                          <div className="text-primary-dark/60 dark:text-white/60">
                                            {egreso.observaciones}
                                          </div>
                                        )}
                                      </div>
                                      <div className="text-right text-primary-dark dark:text-white">
                                        <span className="font-semibold">
                                          {diferencia >= 0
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

      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
          arqueoRegistrado
            ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-800/50 dark:bg-green-900/30 dark:text-green-100'
            : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/50 dark:bg-amber-900/30 dark:text-amber-100'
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
              : 'border border-amber-300 bg-white text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/60'
          }`}
        >
          {arqueoRegistrado ? 'Revisar arqueo' : 'Realizar arqueo'}
        </Link>
      </div>
    </div>
  );
}
