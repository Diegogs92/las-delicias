'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDate, formatDateDisplay } from '../../lib/dates';
import { formatCurrency, formatNumberInput, parseNumberInput, stripNonDigits } from '@/lib/format';
import type { ReventaCadete } from '@/types/database';

interface EgresosTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface Egreso {
  id: string;
  fecha: string;
  cadete_id: string | null;
  egreso_reventa?: number | null;
  egreso_realizado?: boolean | null;
  concepto: string;
  monto: number;
  monto_entregado?: number | null;
  observaciones?: string | null;
  created_at: string;
}

const CONCEPTOS = ['Insumos Casa Central', 'Insumos Cantina', 'Impuestos/Servicios', 'Otros egresos'];
const NORMALIZE_CONCEPTO = (concepto: string) =>
  concepto === 'Insumos Reventa' ? 'Insumos Cantina' : concepto;

export function EgresosTab({ cadetesHook, showToast }: EgresosTabProps) {
  const { cadetes } = cadetesHook;
  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [cadeteId, setCadeteId] = useState('');
  const [concepto, setConcepto] = useState(CONCEPTOS[0]);
  const [montoEntregado, setMontoEntregado] = useState('');
  const [montoGastado, setMontoGastado] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [egresos, setEgresos] = useState<Egreso[]>([]);
  const [loading, setLoading] = useState(false);
  const [eliminarTarget, setEliminarTarget] = useState<Egreso | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [mostrarModal, setMostrarModal] = useState(false);
  const [gastoModalOpen, setGastoModalOpen] = useState(false);
  const [gastoTarget, setGastoTarget] = useState<Egreso | null>(null);
  const [gastoMonto, setGastoMonto] = useState('');
  const [gastoSaving, setGastoSaving] = useState(false);

  const cargarEgresos = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_egresos')
        .select('*')
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setEgresos(data ?? []);
    } catch (err) {
      console.error('Error cargando egresos:', err);
      showToast('Error al cargar egresos', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void cargarEgresos();
  }, [cargarEgresos]);

  useEffect(() => {
    if (!mostrarModal) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMostrarModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mostrarModal]);

  const handleAgregarEgreso = async () => {
    if (!isValidDateString(fecha)) {
      showToast('Fecha invalida', 'error');
      return;
    }
    if (!cadeteId) {
      showToast('Selecciona un cadete', 'error');
      return;
    }

    const montoEntregadoNum = parseNumberInput(montoEntregado);

    if (!montoEntregadoNum || montoEntregadoNum <= 0) {
      showToast('Monto entregado invalido', 'error');
      return;
    }

    const insertEgreso = async (
      conceptoValue: string,
      withObservaciones: boolean,
      observacionField: 'observaciones' | 'observacion'
    ) => {
      const payload: Record<string, any> = {
        fecha,
        cadete_id: cadeteId || null,
        concepto: conceptoValue,
        monto: 0,
        monto_entregado: montoEntregadoNum,
        egreso_realizado: false,
      };

      if (withObservaciones && observaciones.trim()) {
        payload[observacionField] = observaciones.trim();
      }

      return (supabase as any)
        .from('reventa_egresos')
        .insert(payload);
    };

    try {
      let withObservaciones = true;
      let { error } = await insertEgreso(concepto, withObservaciones, 'observaciones');
      const errorMessage = (error as any)?.message ?? '';

      if (error && errorMessage.toLowerCase().includes('observaciones')) {
        const retry = await insertEgreso(concepto, withObservaciones, 'observacion');
        error = retry.error;
        const retryMessage = (error as any)?.message ?? '';
        if (error && retryMessage.toLowerCase().includes('observacion')) {
          withObservaciones = false;
          const retryFallback = await insertEgreso(concepto, false, 'observaciones');
          error = retryFallback.error;
        }
      }

      if (error && concepto === 'Insumos Reventa') {
        const retry = await insertEgreso('Insumos Cantina', withObservaciones, 'observaciones');
        error = retry.error;
        const retryMessage = (error as any)?.message ?? '';
        if (error && withObservaciones && retryMessage.toLowerCase().includes('observaciones')) {
          const fallback = await insertEgreso('Insumos Cantina', withObservaciones, 'observacion');
          error = fallback.error;
          const fallbackMessage = (error as any)?.message ?? '';
          if (error && fallbackMessage.toLowerCase().includes('observacion')) {
            withObservaciones = false;
            const retryFallback = await insertEgreso('Insumos Cantina', false, 'observaciones');
            error = retryFallback.error;
          }
        }
      }

      if (error) throw error;

      showToast('Egreso registrado', 'success');
      setMontoGastado('');
      setMontoEntregado('');
      setObservaciones('');
      await cargarEgresos();
      setMostrarModal(false);
    } catch (err) {
      console.error('Error creando egreso:', err);
      const mensaje = (err as any)?.message ?? 'Error al registrar egreso';
      showToast(mensaje, 'error');
    }
  };

  const handleEliminarEgreso = async (id: string) => {
    try {
      setEliminando(true);
      const { error } = await (supabase as any).from('reventa_egresos').delete().eq('id', id);

      if (error) throw error;

      showToast('Egreso eliminado', 'success');
      setEliminarTarget(null);
      await cargarEgresos();
    } catch (err) {
      console.error('Error eliminando egreso:', err);
      showToast('Error al eliminar egreso', 'error');
    } finally {
      setEliminando(false);
    }
  };

  const gastoPreview = useMemo(() => {
    if (!gastoTarget) return null;
    const monto = parseNumberInput(gastoMonto);
    if (!Number.isFinite(monto) || monto < 0) {
      return null;
    }
    const entregado = Number((gastoTarget as any).monto_entregado ?? 0);
    const diferencia = entregado - monto;
    return {
      diferencia,
      estado: Math.abs(diferencia) < 0.01 ? 'completo' : diferencia > 0 ? 'devuelve' : 'reintegro',
    };
  }, [gastoMonto, gastoTarget]);

  const handleAbrirGasto = (egreso: Egreso) => {
    setGastoTarget(egreso);
    setGastoMonto('');
    setGastoModalOpen(true);
  };

  const handleConfirmarGasto = async () => {
    if (!gastoTarget) return;
    const monto = parseNumberInput(gastoMonto);
    if (!Number.isFinite(monto) || monto < 0) {
      showToast('Monto gastado invalido', 'error');
      return;
    }

    setGastoSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_egresos')
        .update({
          monto,
          egreso_realizado: true,
        })
        .eq('id', gastoTarget.id);

      if (error) throw error;
      showToast('Gasto registrado.', 'success');
      setGastoModalOpen(false);
      setGastoTarget(null);
      await cargarEgresos();
    } catch (err) {
      console.error('Error registrando gasto:', err);
      showToast('No se pudo registrar el gasto.', 'error');
    } finally {
      setGastoSaving(false);
    }
  };

  const egresosFiltrados = useMemo(() => {
    if (!fechaFiltro) return egresos;
    if (!isValidDateString(fechaFiltro)) return egresos;
    return egresos.filter((egreso) => egreso.fecha === fechaFiltro);
  }, [egresos, fechaFiltro, isValidDateString]);

  const egresosRealizados = egresosFiltrados.filter((egreso) =>
    Boolean((egreso as any).egreso_realizado)
  );
  const totalEgresos = egresosRealizados.reduce((acc, e) => acc + Number(e.monto ?? 0), 0);
  const totalEntregado = egresosRealizados.reduce(
    (acc, e) => acc + Number((e as any).monto_entregado ?? e.monto ?? 0),
    0
  );
  const totalDiferencia = totalEntregado - totalEgresos;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
            Egresos
          </p>
          <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
            Registrar egreso
          </h2>
        </div>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={() => setMostrarModal(true)}
        >
          <Plus size={16} />
          Registrar egreso
        </button>
      </div>

      <div className="card space-y-4">
        <div className="flex flex-wrap items-start gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
              Historial de egresos
            </p>
            <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
              {fechaFiltro ? `Egresos del ${formatDateDisplay(fechaFiltro)}` : 'Todos los egresos'}
            </h3>
          </div>
          <div className="ml-auto flex flex-col items-end gap-4">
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
        <div className="flex justify-end">
          <div className="text-right">
            <div className="text-lg font-bold text-primary-dark dark:text-white">
              Total gastado: {formatCurrency(totalEgresos)}
            </div>
            {Math.abs(totalDiferencia) > 0.01 && (
              <div className="text-sm font-semibold text-primary-dark/70 dark:text-white/70">
                Devuelto:{' '}
                <span
                  className={`${
                    totalDiferencia >= 0
                      ? 'text-green-600 dark:text-green-300'
                      : 'text-red-600 dark:text-red-300'
                  }`}
                >
                  {formatCurrency(totalDiferencia)}
                </span>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando...</p>
        ) : egresosFiltrados.length === 0 ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            {fechaFiltro
              ? 'No hay egresos registrados para esta fecha.'
              : 'No hay egresos registrados.'}
          </p>
        ) : (
          <div className="space-y-2">
            {egresosFiltrados.map((egreso) => {
              const cadete = cadetes.find((c) => c.id === egreso.cadete_id);
              const observacion =
                ((egreso as any).observaciones as string | null | undefined) ??
                ((egreso as any).observacion as string | null | undefined);
              const observacionTexto = typeof observacion === 'string' ? observacion.trim() : '';
              const montoGastadoItem = Number(egreso.monto ?? 0);
              const montoEntregadoItem = Number((egreso as any).monto_entregado ?? egreso.monto ?? 0);
              const diferencia = montoEntregadoItem - montoGastadoItem;
              const realizado = Boolean((egreso as any).egreso_realizado);

              return (
                <div
                  key={egreso.id}
                  className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-primary-dark dark:text-white">
                        {NORMALIZE_CONCEPTO(egreso.concepto)}
                        {observacionTexto ? ` (${observacionTexto})` : ''}
                      </span>
                      {egreso.egreso_reventa ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary-dark dark:text-white">
                          E{egreso.egreso_reventa}
                          {observacionTexto ? ` - ${observacionTexto}` : ''}
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          realizado
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                        }`}
                      >
                        {realizado ? 'Realizado' : 'Pendiente'}
                      </span>
                      {cadete && (
                        <span className="text-sm text-primary-dark/60 dark:text-white/60">
                          Cadete: {cadete.nombre}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-primary-dark/70 dark:text-white/70">
                      <span>Entregado: {formatCurrency(montoEntregadoItem)}</span>
                      <span>Gastado: {formatCurrency(montoGastadoItem)}</span>
                      {realizado && Math.abs(diferencia) > 0.01 && (
                        <span>
                          {diferencia > 0 ? 'Devuelve' : 'Reintegro'}:{' '}
                          {formatCurrency(Math.abs(diferencia))}
                        </span>
                      )}
                      
                    </div>
                    {observacionTexto && (
                      <div className="mt-1 text-sm text-primary-dark/60 dark:text-white/60">
                        Observaciones: {observacionTexto}
                      </div>
                    )}
                  </div>
                  <div className="font-semibold text-primary-dark dark:text-white">
                    {formatCurrency(montoGastadoItem)}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEliminarTarget(egreso)}
                    className="rounded p-1 hover:bg-red-100"
                  >
                    <Trash2 size={16} className="text-red-600" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {gastoModalOpen && gastoTarget && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                Registrar gasto
              </h3>
              <button
                type="button"
                onClick={() => {
                  setGastoModalOpen(false);
                  setGastoTarget(null);
                }}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-3 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              <div>
                <span className="font-semibold text-primary-dark dark:text-white">Concepto:</span>{' '}
                {NORMALIZE_CONCEPTO(gastoTarget.concepto)}
              </div>
              <div>
                <span className="font-semibold text-primary-dark dark:text-white">Fecha:</span>{' '}
                {formatDateDisplay(gastoTarget.fecha)}
              </div>
              <div>
                <span className="font-semibold text-primary-dark dark:text-white">Monto entregado:</span>{' '}
                {formatCurrency((gastoTarget as any).monto_entregado ?? 0)}
              </div>
              {gastoTarget.egreso_reventa ? (
                <div>
                  <span className="font-semibold text-primary-dark dark:text-white">Egreso:</span>{' '}
                  E{gastoTarget.egreso_reventa}
                </div>
              ) : null}
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-white">
                Monto gastado
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field w-full"
                value={formatNumberInput(gastoMonto)}
                onChange={(e) => setGastoMonto(stripNonDigits(e.target.value))}
                placeholder="0"
                autoFocus
              />
            </div>

            {gastoPreview && (
              <div
                className={`mt-3 rounded-md border p-3 text-sm ${
                  gastoPreview.estado === 'completo'
                    ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300'
                    : gastoPreview.estado === 'devuelve'
                      ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300'
                      : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300'
                }`}
              >
                {gastoPreview.estado === 'completo' && <div className="font-semibold">Sin devolucion</div>}
                {gastoPreview.estado === 'devuelve' && (
                  <div className="font-semibold">Devuelve: {formatCurrency(gastoPreview.diferencia)}</div>
                )}
                {gastoPreview.estado === 'reintegro' && (
                  <div className="font-semibold">Reintegro: {formatCurrency(Math.abs(gastoPreview.diferencia))}</div>
                )}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setGastoModalOpen(false);
                  setGastoTarget(null);
                }}
                disabled={gastoSaving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleConfirmarGasto()}
                disabled={gastoSaving || !gastoPreview}
              >
                {gastoSaving ? 'Registrando...' : 'Registrar gasto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {eliminarTarget && (
        <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-primary-dark dark:text-white">
                Eliminar egreso
              </h3>
              <button
                type="button"
                onClick={() => setEliminarTarget(null)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>
            <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              Eliminar este egreso?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setEliminarTarget(null)}
                disabled={eliminando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void handleEliminarEgreso(eliminarTarget.id)}
                disabled={eliminando}
              >
                {eliminando ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarModal && (
        <div
          className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 p-4"
          onClick={() => setMostrarModal(false)}
        >
          <div
            className="w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.4em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Egresos
                </p>
                <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
                  Registrar egreso
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModal(false)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-sm font-medium text-primary-dark dark:text-white">Fecha</label>
                <input
                  type="date"
                  className="input-field"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                />
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="label-field">Cadete</label>
                  <select
                    className="input-field w-full"
                    value={cadeteId}
                    onChange={(e) => setCadeteId(e.target.value)}
                  >
                    <option value="">Sin cadete</option>
                    {cadetes.map((cadete) => (
                      <option key={cadete.id} value={cadete.id}>
                        {cadete.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label-field">Concepto</label>
                  <select
                    className="input-field w-full"
                    value={concepto}
                    onChange={(e) => setConcepto(e.target.value)}
                  >
                    {CONCEPTOS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label-field">Monto entregado</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className="input-field w-full"
                    value={formatNumberInput(montoEntregado)}
                    onChange={(e) => setMontoEntregado(stripNonDigits(e.target.value))}
                    placeholder="0"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="label-field">Observaciones</label>
                  <input
                    type="text"
                    className="input-field w-full"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Detalle del egreso"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setMostrarModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-primary flex items-center gap-2"
                  onClick={() => void handleAgregarEgreso()}
                >
                  <Plus size={16} />
                  Registrar egreso
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
