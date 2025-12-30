'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDate, formatDateDisplay } from '../../lib/dates';
import { formatCurrency } from '@/lib/format';
import { useRendicionesCadetes } from '../../hooks/useRendicionesCadetes';
import type { ReventaCadete } from '@/types/database';

interface RendicionesTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export function RendicionesTab({ cadetesHook, showToast }: RendicionesTabProps) {
  const { cadetes } = cadetesHook;
  const rendicionesHook = useRendicionesCadetes();

  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [totalCobrado, setTotalCobrado] = useState(0);
  const [totalEgresos, setTotalEgresos] = useState(0);
  const [totalDiferenciaAdelantos, setTotalDiferenciaAdelantos] = useState(0);
  const [loadingResumen, setLoadingResumen] = useState(false);

  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const handleChangeFecha = (nuevaFecha: string) => {
    setFecha(nuevaFecha);
    void rendicionesHook.refetch(nuevaFecha);
  };

  const cargarResumen = useCallback(async () => {
    if (!isValidDateString(fecha)) {
      setTotalCobrado(0);
      setTotalEgresos(0);
      setTotalDiferenciaAdelantos(0);
      return;
    }

    setLoadingResumen(true);
    try {
      const withPagosSelect =
        'id, monto_pagado, saldo_previo, items:reventa_pedido_items(cantidad, reventa_productos(precio))';
      const baseSelect =
        'id, items:reventa_pedido_items(cantidad, reventa_productos(precio))';

      let { data: pedidosData, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select(withPagosSelect)
        .eq('fecha_entrega', fecha)
        .eq('entregado', true);

      if (pedidosError) {
        const message = (pedidosError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_pagado') || message.toLowerCase().includes('saldo_previo')) {
          const fallback = await (supabase as any)
            .from('reventa_pedidos_dia')
            .select(baseSelect)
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
        const recibido =
          pedido.monto_pagado !== undefined && pedido.monto_pagado !== null
            ? Number(pedido.monto_pagado ?? 0)
            : totalEsperado;
        return acc + recibido;
      }, 0);

      const { data: egresosData, error: egresosError } = await (supabase as any)
        .from('reventa_egresos')
        .select('monto, monto_entregado')
        .eq('fecha', fecha);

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

      setTotalCobrado(totalPedidos);
      setTotalEgresos(totalEgresosDia);
      setTotalDiferenciaAdelantos(totalDiferenciaAdelantos);
    } catch (err) {
      console.error('Error cargando resumen de rendiciones:', err);
      showToast('Error al cargar resumen de rendiciones', 'error');
    } finally {
      setLoadingResumen(false);
    }
  }, [fecha, isValidDateString, showToast]);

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

            {rendicionesFiltradas.map((rendicion) => {
              const cadete = cadetes.find((c) => c.id === rendicion.cadete_id);
              const esExacto = Math.abs(rendicion.diferencia) < 0.01;
              const sobra = rendicion.diferencia > 0;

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
                      <span className="text-primary-dark/70 dark:text-white/70">Monto esperado:</span>
                      <span className="font-semibold text-primary-dark dark:text-white">
                        {formatCurrency(rendicion.monto_esperado)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-primary-dark/70 dark:text-white/70">Monto rendido:</span>
                      <span className="font-semibold text-primary-dark dark:text-white">
                        {formatCurrency(rendicion.monto_rendido)}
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
                          {formatCurrency(rendicion.diferencia)}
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
