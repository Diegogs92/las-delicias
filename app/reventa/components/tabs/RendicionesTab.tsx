'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDate, formatDateDisplay } from '../../lib/dates';
import { formatCurrency } from '@/lib/format';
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
  concepto: string;
  cadete_id: string | null;
  monto: number;
  monto_entregado?: number | null;
  observaciones?: string | null;
}

const NORMALIZE_CONCEPTO = (concepto: string) =>
  concepto === 'Insumos Cantina' ? 'Insumos Reventa' : concepto;

export function RendicionesTab({ cadetesHook, showToast }: RendicionesTabProps) {
  const { cadetes } = cadetesHook;
  const rendicionesHook = useRendicionesCadetes();

  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [totalCobrado, setTotalCobrado] = useState(0);
  const [totalEgresos, setTotalEgresos] = useState(0);
  const [totalDiferenciaAdelantos, setTotalDiferenciaAdelantos] = useState(0);
  const [loadingResumen, setLoadingResumen] = useState(false);
  const [pedidosEntregados, setPedidosEntregados] = useState<PedidoEntregado[]>([]);
  const [egresosDia, setEgresosDia] = useState<EgresoDia[]>([]);
  const [montoRendirPorCadete, setMontoRendirPorCadete] = useState<Record<string, number>>({});

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const handleChangeFecha = (nuevaFecha: string) => {
    setFecha(nuevaFecha);
    void rendicionesHook.refetch(nuevaFecha);
  };

  const pedidosConTotales = useMemo(
    () =>
      pedidosEntregados.map((pedido) => {
        const itemsTotal = (pedido.items ?? []).reduce(
          (sum, item) => sum + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
          0
        );
        return { ...pedido, totalPedido: itemsTotal };
      }),
    [pedidosEntregados]
  );

  const cargarResumen = useCallback(async () => {
    if (!isValidDateString(fecha)) {
      setTotalCobrado(0);
      setTotalEgresos(0);
      setTotalDiferenciaAdelantos(0);
      setPedidosEntregados([]);
      setEgresosDia([]);
      setMontoRendirPorCadete({});
      return;
    }

    setLoadingResumen(true);
    try {
      const withPagosSelect =
        'id, cliente_id, cadete_id, cliente:reventa_clientes(nombre), monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const baseSelect =
        'id, cliente_id, cadete_id, cliente:reventa_clientes(nombre), items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const fallbackSelect =
        'id, cliente_id, cadete_id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';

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

      const totalPedidos = (pedidosData ?? []).reduce((acc: number, pedido: any) => {
        const itemsTotal = (pedido.items ?? []).reduce(
          (sum: number, item: any) => sum + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
          0
        );
        const saldoPrevio = Number(pedido.saldo_previo ?? 0);
        const totalEsperado = itemsTotal - saldoPrevio;
        const tieneMontoPagado = pedido.monto_pagado !== undefined;
        const recibido = tieneMontoPagado ? Number(pedido.monto_pagado ?? 0) : totalEsperado;
        return acc + recibido;
      }, 0);

      let clientesMap: Record<string, string> = {};
      const needsClienteLookup = (pedidosData ?? []).some((pedido: any) => !pedido.cliente?.nombre);
      if (needsClienteLookup) {
        const clienteIds = Array.from(
          new Set((pedidosData ?? []).map((pedido: any) => pedido.cliente_id).filter(Boolean))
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

      let { data: egresosData, error: egresosError } = await (supabase as any)
        .from('reventa_egresos')
        .select('id, concepto, cadete_id, monto, monto_entregado, observaciones')
        .eq('fecha', fecha);

      if (egresosError) {
        const message = (egresosError as any)?.message ?? '';
        if (message.toLowerCase().includes('observaciones') || message.toLowerCase().includes('monto_entregado')) {
          const fallback = await (supabase as any)
            .from('reventa_egresos')
            .select('id, concepto, cadete_id, monto')
            .eq('fecha', fecha);
          egresosError = fallback.error;
          egresosData = fallback.data;
        }
      }

      if (egresosError) throw egresosError;

      const totalEgresosDia = (egresosData ?? []).reduce(
        (acc: number, row: any) => acc + Number(row.monto ?? 0),
        0
      );
      const totalDiferenciaAdelantos = (egresosData ?? []).reduce(
        (acc: number, row: any) =>
          acc + (Number(row.monto_entregado ?? row.monto ?? 0) - Number(row.monto ?? 0)),
        0
      );

      const pedidosParsed = (pedidosData ?? []).map((pedido: any) => ({
        id: pedido.id,
        cliente_id: pedido.cliente_id,
        cadete_id: pedido.cadete_id,
        cliente_nombre: pedido.cliente?.nombre ?? clientesMap[pedido.cliente_id] ?? 'Cliente',
        monto_pagado: pedido.monto_pagado ?? null,
        saldo_previo: pedido.saldo_previo ?? null,
        items: pedido.items ?? [],
      }));

      const pagosPorCadete: Record<string, number> = {};
      (pedidosData ?? []).forEach((pedido: any) => {
        const cadeteId = pedido.cadete_id;
        if (!cadeteId) return;
        const itemsTotal = (pedido.items ?? []).reduce(
          (sum: number, item: any) => sum + item.cantidad * Number(item.reventa_productos?.precio ?? 0),
          0
        );
        const saldoPrevio = Number(pedido.saldo_previo ?? 0);
        const totalEsperado = itemsTotal - saldoPrevio;
        const tieneMontoPagado = pedido.monto_pagado !== undefined;
        const recibido = tieneMontoPagado ? Number(pedido.monto_pagado ?? 0) : totalEsperado;
        pagosPorCadete[cadeteId] = (pagosPorCadete[cadeteId] ?? 0) + recibido;
      });

      const egresosPorCadete: Record<string, { monto: number; diferencia: number }> = {};
      (egresosData ?? []).forEach((egreso: any) => {
        const cadeteId = egreso.cadete_id;
        if (!cadeteId) return;
        const monto = Number(egreso.monto ?? 0);
        const montoEntregado = Number(egreso.monto_entregado ?? egreso.monto ?? 0);
        const diferencia = montoEntregado - monto;
        const current = egresosPorCadete[cadeteId] ?? { monto: 0, diferencia: 0 };
        current.monto += monto;
        current.diferencia += diferencia;
        egresosPorCadete[cadeteId] = current;
      });

      const montoRendirPorCadete: Record<string, number> = {};
      const cadeteIds = new Set<string>();
      Object.keys(pagosPorCadete).forEach((id) => cadeteIds.add(id));
      Object.keys(egresosPorCadete).forEach((id) => cadeteIds.add(id));
      (rendicionesHook.rendiciones ?? []).forEach((rendicion: any) => {
        if (rendicion.cadete_id) cadeteIds.add(rendicion.cadete_id);
      });

      cadeteIds.forEach((cadeteId) => {
        const pagos = pagosPorCadete[cadeteId] ?? 0;
        const egreso = egresosPorCadete[cadeteId]?.monto ?? 0;
        const diferencia = egresosPorCadete[cadeteId]?.diferencia ?? 0;
        montoRendirPorCadete[cadeteId] = pagos - egreso + diferencia;
      });

      setPedidosEntregados(pedidosParsed);
      setEgresosDia(egresosData ?? []);
      setMontoRendirPorCadete(montoRendirPorCadete);
      setTotalCobrado(totalPedidos);
      setTotalEgresos(totalEgresosDia);
      setTotalDiferenciaAdelantos(totalDiferenciaAdelantos);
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

  const rendicionesFiltradas = rendicionesHook.rendiciones.filter((r) => r.fecha === fecha);

  return (
    <div className="space-y-6">
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Rendiciones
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
            <span>Recibido del dia</span>
            <span className="font-semibold">{formatCurrency(totalCobrado)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>Egresos del dia</span>
            <span className="font-semibold">- {formatCurrency(totalEgresos)}</span>
          </div>
          {Math.abs(totalDiferenciaAdelantos) > 0.01 && (
            <div className="mt-1 flex items-center justify-between">
              <span>Diferencia adelantos</span>
              <span className="font-semibold">
                {totalDiferenciaAdelantos > 0 ? '+' : ''}
                {formatCurrency(totalDiferenciaAdelantos)}
              </span>
            </div>
          )}
          <div className="mt-2 flex items-center justify-between border-t border-primary/10 pt-2 dark:border-dark-border">
            <span className="font-semibold">Total considerado</span>
            <span className="font-semibold">
              {formatCurrency(totalCobrado - totalEgresos + totalDiferenciaAdelantos)}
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
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
            Pedidos entregados del {formatDateDisplay(fecha)}
          </h3>
          <div className="text-sm text-primary-dark/70 dark:text-white/70">
            {pedidosConTotales.length} pedidos
          </div>
        </div>
        {loadingResumen ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando pedidos...
          </p>
        ) : pedidosConTotales.length === 0 ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            No hay pedidos entregados para {formatDateDisplay(fecha)}.
          </p>
        ) : (
          <div className="space-y-2">
            {pedidosConTotales.map((pedido) => {
              const esEspecial = isSpecialCliente(pedido.cliente_nombre);
              const montoPagado = pedido.monto_pagado;
              return (
                <div
                  key={pedido.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-card"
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
                      <span className="font-semibold">Pagó: {formatCurrency(montoPagado)}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
            Egresos del {formatDateDisplay(fecha)}
          </h3>
          <div className="text-sm text-primary-dark/70 dark:text-white/70">
            {egresosDia.length} egresos
          </div>
        </div>
        {loadingResumen ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando egresos...
          </p>
        ) : egresosDia.length === 0 ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            No hay egresos para {formatDateDisplay(fecha)}.
          </p>
        ) : (
          <div className="space-y-2">
            {egresosDia.map((egreso) => {
              const cadete = cadetes.find((c) => c.id === egreso.cadete_id);
              const montoGastado = Number(egreso.monto ?? 0);
              const montoEntregado = Number(egreso.monto_entregado ?? egreso.monto ?? 0);
              const diferencia = montoEntregado - montoGastado;
              return (
                <div
                  key={egreso.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-white p-3 text-sm dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-primary-dark dark:text-white">
                        {NORMALIZE_CONCEPTO(egreso.concepto)}
                      </span>
                      {cadete && (
                        <span className="text-primary-dark/60 dark:text-white/60">
                          Cadete: {cadete.nombre}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-primary-dark/70 dark:text-white/70">
                      <span>Entregado: {formatCurrency(montoEntregado)}</span>
                      <span>Gastado: {formatCurrency(montoGastado)}</span>
                      {Math.abs(diferencia) > 0.01 && (
                        <span>
                          {diferencia > 0 ? 'Devuelve' : 'Reintegro'}: {formatCurrency(Math.abs(diferencia))}
                        </span>
                      )}
                    </div>
                    {egreso.observaciones && (
                      <div className="mt-1 text-primary-dark/60 dark:text-white/60">
                        {egreso.observaciones}
                      </div>
                    )}
                  </div>
                  <div className="font-semibold text-primary-dark dark:text-white">
                    {formatCurrency(montoGastado)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card space-y-4">
        <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
          Rendiciones del {formatDateDisplay(fecha)}
        </h3>
        {rendicionesHook.loading ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Cargando rendiciones...
          </p>
        ) : rendicionesFiltradas.length === 0 ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            No hay rendiciones para {formatDateDisplay(fecha)}.
          </p>
        ) : (
          <div className="space-y-3">
            {rendicionesFiltradas.map((rendicion) => {
              const cadete = cadetes.find((c) => c.id === rendicion.cadete_id);
              const montoARendir =
                (rendicion.cadete_id ? montoRendirPorCadete[rendicion.cadete_id] : null) ??
                Number(rendicion.monto_rendido ?? 0);
              const diferencia = Number(rendicion.monto_rendido ?? 0) - montoARendir;
              const esExacto = Math.abs(diferencia) < 0.01;
              const sobra = diferencia > 0;

              return (
                <div
                  key={rendicion.id}
                  className="rounded-lg border border-primary/20 bg-white p-4 dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="mb-3 flex items-start justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                        {cadete?.nombre ?? 'Cadete eliminado'}
                      </h3>
                      <p className="text-sm text-primary-dark/60 dark:text-white/60">
                        {formatDateDisplay(rendicion.fecha)}
                      </p>
                    </div>
                    <div
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        esExacto
                          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                          : sobra
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                      }`}
                    >
                      {esExacto ? 'Exacto' : sobra ? 'Excedente' : 'Faltante'}
                    </div>
                  </div>

                  <div className="grid gap-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-primary-dark/70 dark:text-white/70">Monto a rendir:</span>
                      <span className="font-semibold text-primary-dark dark:text-white">
                        {formatCurrency(montoARendir)}
                      </span>
                    </div>
                    {!esExacto && (
                      <div className="flex justify-between border-t border-primary/10 pt-2 dark:border-dark-border">
                        <span className="text-primary-dark/70 dark:text-white/70">Diferencia:</span>
                        <span
                          className={`font-bold ${
                            sobra ? 'text-blue-600 dark:text-blue-400' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {sobra ? '+' : ''}
                          {formatCurrency(diferencia)}
                        </span>
                      </div>
                    )}
                    {rendicion.notas && (
                      <div className="mt-2 rounded bg-primary/5 p-2 text-primary-dark/80 dark:bg-dark-hover dark:text-white/80">
                        <span className="text-xs font-semibold uppercase text-primary-dark/60 dark:text-white/60">
                          Nota:
                        </span>{' '}
                        {rendicion.notas}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
