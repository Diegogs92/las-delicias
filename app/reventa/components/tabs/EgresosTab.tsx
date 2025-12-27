'use client';

import { useState, useCallback, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDate, formatDateDisplay } from '../../lib/dates';
import { formatCurrency } from '@/lib/format';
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
  concepto: string;
  monto: number;
  observaciones?: string | null;
  created_at: string;
}

const CONCEPTOS = ['Insumos Casa Central', 'Insumos Reventa', 'Otros egresos'];
const NORMALIZE_CONCEPTO = (concepto: string) =>
  concepto === 'Insumos Cantina' ? 'Insumos Reventa' : concepto;

export function EgresosTab({ cadetesHook, showToast }: EgresosTabProps) {
  const { cadetes } = cadetesHook;
  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);

  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const [cadeteId, setCadeteId] = useState('');
  const [concepto, setConcepto] = useState(CONCEPTOS[0]);
  const [monto, setMonto] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [egresos, setEgresos] = useState<Egreso[]>([]);
  const [loading, setLoading] = useState(false);

  const cargarEgresos = useCallback(async () => {
    if (!isValidDateString(fecha)) {
      setEgresos([]);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_egresos')
        .select('*')
        .eq('fecha', fecha)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setEgresos(data ?? []);
    } catch (err) {
      console.error('Error cargando egresos:', err);
      showToast('Error al cargar egresos', 'error');
    } finally {
      setLoading(false);
    }
  }, [fecha, showToast, isValidDateString]);

  useEffect(() => {
    void cargarEgresos();
  }, [cargarEgresos]);

  const handleAgregarEgreso = async () => {
    if (!isValidDateString(fecha)) {
      showToast('Fecha invalida', 'error');
      return;
    }

    const montoNum = Number(monto.replace(',', '.'));
    if (!montoNum || montoNum <= 0) {
      showToast('Monto invalido', 'error');
      return;
    }

    const insertEgreso = async (conceptoValue: string, withObservaciones: boolean) => {
      const payload: Record<string, any> = {
        fecha,
        cadete_id: cadeteId || null,
        concepto: conceptoValue,
        monto: montoNum,
      };

      if (withObservaciones && observaciones.trim()) {
        payload.observaciones = observaciones.trim();
      }

      return (supabase as any)
        .from('reventa_egresos')
        .insert(payload);
    };

    try {
      let withObservaciones = true;
      let { error } = await insertEgreso(concepto, withObservaciones);
      const errorMessage = (error as any)?.message ?? '';

      if (error && errorMessage.toLowerCase().includes('observaciones')) {
        withObservaciones = false;
        const retry = await insertEgreso(concepto, false);
        error = retry.error;
      }

      if (error && concepto === 'Insumos Reventa') {
        const retry = await insertEgreso('Insumos Cantina', withObservaciones);
        error = retry.error;
        const retryMessage = (error as any)?.message ?? '';
        if (error && withObservaciones && retryMessage.toLowerCase().includes('observaciones')) {
          withObservaciones = false;
          const retryFallback = await insertEgreso('Insumos Cantina', false);
          error = retryFallback.error;
        }
      }

      if (error) throw error;

      showToast('Egreso registrado', 'success');
      setMonto('');
      setObservaciones('');
      await cargarEgresos();
    } catch (err) {
      console.error('Error creando egreso:', err);
      const mensaje = (err as any)?.message ?? 'Error al registrar egreso';
      showToast(mensaje, 'error');
    }
  };

  const handleEliminarEgreso = async (id: string) => {
    if (!confirm('Eliminar este egreso?')) return;

    try {
      const { error } = await (supabase as any).from('reventa_egresos').delete().eq('id', id);

      if (error) throw error;

      showToast('Egreso eliminado', 'success');
      await cargarEgresos();
    } catch (err) {
      console.error('Error eliminando egreso:', err);
      showToast('Error al eliminar egreso', 'error');
    }
  };

  const totalEgresos = egresos.reduce((acc, e) => acc + Number(e.monto), 0);

  return (
    <div className="space-y-6">
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Egresos
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              Registrar egreso
            </h2>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-primary-dark dark:text-white">Fecha</label>
            <input
              type="date"
              className="input-field"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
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
            <label className="label-field">Monto</label>
            <input
              type="number"
              step="0.01"
              className="input-field w-full"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0"
            />
          </div>

          <div>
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

        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={() => void handleAgregarEgreso()}
        >
          <Plus size={16} />
          Registrar egreso
        </button>
      </div>

      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-semibold text-primary-dark dark:text-white">
            Egresos del {formatDateDisplay(fecha)}
          </h3>
          <div className="text-lg font-bold text-primary-dark dark:text-white">
            Total: {formatCurrency(totalEgresos)}
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando...</p>
        ) : egresos.length === 0 ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            No hay egresos registrados para esta fecha.
          </p>
        ) : (
          <div className="space-y-2">
            {egresos.map((egreso) => {
              const cadete = cadetes.find((c) => c.id === egreso.cadete_id);
              const observacion = (egreso as any).observaciones as string | null | undefined;

              return (
                <div
                  key={egreso.id}
                  className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-primary-dark dark:text-white">
                        {NORMALIZE_CONCEPTO(egreso.concepto)}
                      </span>
                      {cadete && (
                        <span className="text-sm text-primary-dark/60 dark:text-white/60">
                          Cadete: {cadete.nombre}
                        </span>
                      )}
                    </div>
                    {observacion && (
                      <div className="mt-1 text-sm text-primary-dark/60 dark:text-white/60">
                        {observacion}
                      </div>
                    )}
                  </div>
                  <div className="font-semibold text-primary-dark dark:text-white">
                    {formatCurrency(egreso.monto)}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleEliminarEgreso(egreso.id)}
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
    </div>
  );
}
