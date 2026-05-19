'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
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
const getEgresoMontos = (egreso: Egreso) => {
  const isLocal = !egreso.cadete_id;
  const montoGastadoRaw = Number(egreso.monto ?? 0);
  const montoEntregadoRaw = Number((egreso as any).monto_entregado ?? egreso.monto ?? 0);
  const montoLocal = montoGastadoRaw > 0 ? montoGastadoRaw : Number((egreso as any).monto_entregado ?? 0);
  const montoGastado = isLocal ? montoLocal : montoGastadoRaw;
  const montoEntregado = isLocal ? montoLocal : montoEntregadoRaw;
  const diferencia = isLocal ? 0 : montoEntregado - montoGastadoRaw;
  return { isLocal, montoGastado, montoEntregado, diferencia };
};

export function EgresosTab({ cadetesHook, showToast }: EgresosTabProps) {
  const { cadetes } = cadetesHook;
  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [conceptoFiltro, setConceptoFiltro] = useState('');
  const [cadeteFiltro, setCadeteFiltro] = useState('');
  const [observacionesFiltro, setObservacionesFiltro] = useState('');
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
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
    return () => setPortalReady(false);
  }, []);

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
    const montoEntregadoNum = parseNumberInput(montoEntregado);

    if (!montoEntregadoNum || montoEntregadoNum <= 0) {
      showToast('Monto entregado invalido', 'error');
      return;
    }

    const cadeteSeleccionado = cadetes.find((cadete) => cadete.id === cadeteId)
      ?? cadetes.find((cadete) => cadete.nombre === cadeteId);
    const cadeteIdFinal = cadeteSeleccionado?.id ?? cadeteId;
    if (cadeteId && !cadeteIdFinal) {
      showToast('Cadete invalido. Volve a seleccionar.', 'error');
      return;
    }

    const insertEgreso = async (
      conceptoValue: string,
      withObservaciones: boolean,
      observacionField: 'observaciones' | 'observacion'
    ) => {
      const esLocal = !cadeteIdFinal;
      const payload: Record<string, any> = {
        fecha,
        cadete_id: cadeteIdFinal || null,
        concepto: conceptoValue,
        monto: esLocal ? montoEntregadoNum : 0,
        monto_entregado: montoEntregadoNum,
        egreso_realizado: esLocal,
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
    let filtrados = egresos;

    if (fechaFiltro && isValidDateString(fechaFiltro)) {
      filtrados = filtrados.filter((egreso) => egreso.fecha === fechaFiltro);
    }

    if (conceptoFiltro) {
      filtrados = filtrados.filter(
        (egreso) => NORMALIZE_CONCEPTO(egreso.concepto) === conceptoFiltro
      );
    }

    if (cadeteFiltro === '__local__') {
      filtrados = filtrados.filter((egreso) => !egreso.cadete_id);
    } else if (cadeteFiltro) {
      filtrados = filtrados.filter((egreso) => egreso.cadete_id === cadeteFiltro);
    }

    if (observacionesFiltro.trim()) {
      const term = observacionesFiltro.trim().toLowerCase();
      filtrados = filtrados.filter((egreso) => {
        const obs =
          ((egreso as any).observaciones ?? (egreso as any).observacion ?? '')
            .toString()
            .toLowerCase();
        return obs.includes(term);
      });
    }

    return filtrados;
  }, [egresos, fechaFiltro, conceptoFiltro, cadeteFiltro, observacionesFiltro, isValidDateString]);

  const egresosRealizados = egresosFiltrados.filter((egreso) =>
    Boolean((egreso as any).egreso_realizado)
  );
  const totalEgresos = egresosRealizados.reduce(
    (acc, e) => acc + getEgresoMontos(e).montoGastado,
    0
  );
  const totalEntregado = egresosRealizados.reduce(
    (acc, e) => acc + getEgresoMontos(e).montoEntregado,
    0
  );
  const totalDiferencia = totalEntregado - totalEgresos;
  const diferenciaLabel = totalDiferencia >= 0 ? 'Devuelto' : 'Pendiente';
  const diferenciaTone =
    totalDiferencia >= 0
      ? 'text-emerald-600 dark:text-emerald-300'
      : 'text-red-600 dark:text-red-300';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-[0.45em] text-slate-500 dark:text-dark-text-secondary">
            Egresos
          </p>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
            Gastos y adelantos
          </h2>
          <p className="text-sm text-slate-500 dark:text-dark-text-secondary">
            Seguimiento de insumos, adelantos y egresos del día.
          </p>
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
            Total entregado
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {formatCurrency(totalEntregado)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            Monto asignado para egresos.
          </p>
        </div>
        <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
            Total gastado
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {formatCurrency(totalEgresos)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            Egresos registrados con comprobante.
          </p>
        </div>
        <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
            {diferenciaLabel}
          </p>
          <p className={`mt-2 text-2xl font-semibold ${diferenciaTone}`}>
            {formatCurrency(Math.abs(totalDiferencia))}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            Diferencia entre entregado y gastado.
          </p>
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
              Historial de egresos
            </p>
            <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
              {fechaFiltro ? `Egresos del ${formatDateDisplay(fechaFiltro)}` : 'Todos los egresos'}
            </h3>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Fecha</label>
              <div>
                <input
                  type="date"
                  className="input-field"
                  value={fechaFiltro}
                  onChange={(e) => setFechaFiltro(e.target.value)}
                />
                {fechaFiltro && (
                  <button
                    type="button"
                    className="mt-1 block text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                    onClick={() => setFechaFiltro('')}
                  >
                    Ver todas
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Concepto</label>
              <div>
                <select
                  className="input-field"
                  value={conceptoFiltro}
                  onChange={(e) => setConceptoFiltro(e.target.value)}
                >
                  <option value="">Todos</option>
                  {CONCEPTOS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {conceptoFiltro && (
                  <button
                    type="button"
                    className="mt-1 block text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                    onClick={() => setConceptoFiltro('')}
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Cadete</label>
              <div>
                <select
                  className="input-field"
                  value={cadeteFiltro}
                  onChange={(e) => setCadeteFiltro(e.target.value)}
                >
                  <option value="">Todos</option>
                  <option value="__local__">Sin cadete (local)</option>
                  {cadetes.map((cadete) => (
                    <option key={cadete.id} value={cadete.id}>{cadete.nombre}</option>
                  ))}
                </select>
                {cadeteFiltro && (
                  <button
                    type="button"
                    className="mt-1 block text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                    onClick={() => setCadeteFiltro('')}
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-900 dark:text-white">Observaciones</label>
              <div>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Buscar..."
                  value={observacionesFiltro}
                  onChange={(e) => setObservacionesFiltro(e.target.value)}
                />
                {observacionesFiltro && (
                  <button
                    type="button"
                    className="mt-1 block text-xs font-semibold text-primary hover:underline dark:text-primary-light"
                    onClick={() => setObservacionesFiltro('')}
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <div className="text-right">
            <div className="text-lg font-bold text-slate-900 dark:text-white">
              Total gastado: {formatCurrency(totalEgresos)}
            </div>
            {Math.abs(totalDiferencia) > 0.01 && (
              <div className="text-sm font-semibold text-slate-600 dark:text-white/70">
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
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">Cargando...</p>
        ) : egresosFiltrados.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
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
              const { isLocal, montoGastado, montoEntregado, diferencia } = getEgresoMontos(egreso);
              const realizado = Boolean((egreso as any).egreso_realizado);

              return (
                <div
                  key={egreso.id}
                  className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {NORMALIZE_CONCEPTO(egreso.concepto)}
                      </span>
                      {egreso.egreso_reventa ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-slate-900 dark:text-white">
                          E{egreso.egreso_reventa}
                          {observacionTexto ? ` - ${observacionTexto}` : ''}
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          isLocal || realizado
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                            : 'bg-amber-100 text-slate-900 dark:bg-amber-900/30 dark:text-white'
                        }`}
                      >
                        {isLocal ? 'Gastado' : realizado ? 'Realizado' : 'Pendiente'}
                      </span>
                      {isLocal ? (
                        <span className="text-sm text-slate-500 dark:text-white/60">Local</span>
                      ) : cadete ? (
                        <span className="text-sm text-slate-500 dark:text-white/60">
                          Cadete: {cadete.nombre}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-white/70">
                      {isLocal ? (
                        <span>Gastado: {formatCurrency(montoGastado)}</span>
                      ) : (
                        <>
                          <span>Entregado: {formatCurrency(montoEntregado)}</span>
                          <span>Gastado: {formatCurrency(montoGastado)}</span>
                          {realizado && Math.abs(diferencia) > 0.01 && (
                            <span>
                              {diferencia > 0 ? 'Devuelve' : 'Reintegro'}:{' '}
                              {formatCurrency(Math.abs(diferencia))}
                            </span>
                          )}
                        </>
                      )}
                      
                    </div>
                    {observacionTexto && (
                      <div className="mt-1 text-sm text-slate-500 dark:text-white/60">
                        Observaciones: {observacionTexto}
                      </div>
                    )}
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {formatCurrency(montoGastado)}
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

      {gastoModalOpen && gastoTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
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

            <div className="space-y-2 text-xs text-slate-600 dark:text-dark-text-secondary">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">Concepto:</span>
                <span>{NORMALIZE_CONCEPTO(gastoTarget.concepto)}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">Fecha:</span>
                <span>{formatDateDisplay(gastoTarget.fecha)}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">Entregado:</span>
                <span>{formatCurrency((gastoTarget as any).monto_entregado ?? 0)}</span>
              </div>
              {gastoTarget.egreso_reventa ? (
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">Egreso:</span>
                  <span>E{gastoTarget.egreso_reventa}</span>
                </div>
              ) : null}
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-slate-900 dark:text-white">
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
                className={`mt-2.5 rounded-md border p-2.5 text-xs ${
                  gastoPreview.estado === 'completo'
                    ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300'
                    : gastoPreview.estado === 'devuelve'
                      ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300'
                      : 'border-amber-300 bg-amber-50 text-slate-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-white'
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

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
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
                className="btn-primary text-sm"
                onClick={() => void handleConfirmarGasto()}
                disabled={gastoSaving || !gastoPreview}
              >
                {gastoSaving ? 'Registrando...' : 'Registrar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {eliminarTarget && portalReady && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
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
            <p className="text-xs text-slate-600 dark:text-dark-text-secondary">
              Eliminar este egreso?
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setEliminarTarget(null)}
                disabled={eliminando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn-danger btn-sm"
                onClick={() => void handleEliminarEgreso(eliminarTarget.id)}
                disabled={eliminando}
              >
                {eliminando ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {mostrarModal && portalReady && createPortal(
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setMostrarModal(false)}
        >
          <div
            className="w-full max-w-xl rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Registrar egreso
              </h3>
              <button
                type="button"
                onClick={() => setMostrarModal(false)}
                className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
              >
                X
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-900 dark:text-white">Fecha</label>
                <input
                  type="date"
                  className="input-field text-sm py-1.5"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                />
              </div>

              <div className="grid gap-2.5 md:grid-cols-2">
                <div>
                  <label className="label-field text-xs">Cadete</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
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
                  <label className="label-field text-xs">Concepto</label>
                  <select
                    className="input-field w-full text-sm py-1.5"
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
                  <label className="label-field text-xs">
                    {cadeteId ? 'Monto entregado' : 'Monto gastado'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className="input-field w-full text-sm"
                    value={formatNumberInput(montoEntregado)}
                    onChange={(e) => setMontoEntregado(stripNonDigits(e.target.value))}
                    placeholder="0"
                  />
                </div>

                <div className="md:col-span-1">
                  <label className="label-field text-xs">Observaciones</label>
                  <input
                    type="text"
                    className="input-field w-full text-sm"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Detalle del egreso"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="btn-secondary text-sm"
                  onClick={() => setMostrarModal(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-primary text-sm flex items-center gap-2"
                  onClick={() => void handleAgregarEgreso()}
                >
                  <Plus size={14} />
                  Registrar
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}



