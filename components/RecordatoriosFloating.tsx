'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import type { Recordatorio } from '@/types/database';
import { useToast } from '@/hooks/useToast';

const toTimestamp = (fecha: string, hora: string) => {
  const value = `${fecha}T${hora || '00:00'}:00`;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const getDefaultFecha = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const getDefaultHora = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

export default function RecordatoriosFloating() {
  const { employeeId, isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([]);
  const [titulo, setTitulo] = useState('');
  const [fecha, setFecha] = useState(getDefaultFecha);
  const [hora, setHora] = useState(getDefaultHora);
  const [nota, setNota] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [crearExpandido, setCrearExpandido] = useState(false);
  const [listaExpandida, setListaExpandida] = useState(false);

  const fetchRecordatorios = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('recordatorios')
        .select('id, titulo, nota, fecha, hora, created_by, created_at')
        .order('fecha', { ascending: true })
        .order('hora', { ascending: true })
        .order('created_at', { ascending: true });

      if (error) throw error;
      setRecordatorios((data as Recordatorio[]) ?? []);
    } catch (err) {
      console.error('Error cargando recordatorios:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRecordatorios();
  }, [fetchRecordatorios]);

  useEffect(() => {
    const channel = supabase
      .channel('recordatorios-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recordatorios' }, () => {
        void fetchRecordatorios();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchRecordatorios]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  const recordatoriosOrdenados = useMemo(() => {
    return [...recordatorios].sort((a, b) => {
      const aTime = toTimestamp(a.fecha, a.hora);
      const bTime = toTimestamp(b.fecha, b.hora);
      return aTime - bTime;
    });
  }, [recordatorios]);

  const guardar = useCallback(async () => {
    if (!titulo.trim()) return;
    if (!fecha) return;

    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('recordatorios')
        .insert({
          titulo: titulo.trim(),
          nota: nota.trim() || null,
          fecha,
          hora: hora || '00:00',
          created_by: employeeId ?? null,
        });

      if (error) throw error;
      setTitulo('');
      setNota('');
      showToast('Recordatorio guardado.', 'success');
    } catch (err) {
      console.error('Error guardando recordatorio:', err);
      showToast('No se pudo guardar el recordatorio.', 'error');
    } finally {
      setSaving(false);
    }
  }, [titulo, fecha, hora, nota, employeeId, showToast]);

  const eliminar = useCallback(async (id: string) => {
    try {
      const { error } = await (supabase as any).from('recordatorios').delete().eq('id', id);
      if (error) throw error;
    } catch (err) {
      console.error('Error eliminando recordatorio:', err);
    }
  }, []);

  return (
    <>
      <div className="pointer-events-none fixed right-4 top-1/2 z-40 -translate-y-1/2 space-y-4">
        <div className="pointer-events-auto w-80 rounded-3xl border border-amber-200 bg-amber-50/95 p-4 shadow-2xl backdrop-blur-xl dark:border-amber-900/40 dark:bg-amber-900/30">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-amber-700 dark:text-amber-300">Widget</p>
              <h3 className="text-lg font-bold text-amber-900 dark:text-amber-100">Recordatorios</h3>
            </div>
            <button
              type="button"
              className="rounded-full border border-amber-200 bg-white/80 p-2 text-amber-700 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200 dark:hover:bg-amber-800/40"
              onClick={() => setCrearExpandido((prev) => !prev)}
              aria-label="Alternar recordatorios"
            >
              <Bell className="h-5 w-5" />
            </button>
          </div>
          {crearExpandido && (
            <div className="mt-3 space-y-2">
              <input
                type="text"
                className="input-field"
                placeholder="Recordatorio..."
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
              />
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <input
                  type="date"
                  className="input-field"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                />
                <input
                  type="time"
                  className="input-field"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                />
              </div>
              <textarea
                className="input-field min-h-[70px]"
                placeholder="Nota opcional"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
              <button
                type="button"
                className="btn-primary w-full text-sm"
                onClick={() => void guardar()}
                disabled={!titulo.trim() || !fecha || saving}
              >
                <Plus className="mr-2 inline-block h-4 w-4" />
                {saving ? 'Guardando...' : 'Crear recordatorio'}
              </button>
            </div>
          )}
        </div>

        <div className="pointer-events-auto w-80 rounded-3xl border border-emerald-200 bg-emerald-50/95 p-4 shadow-2xl backdrop-blur-xl dark:border-emerald-900/40 dark:bg-emerald-900/30">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-emerald-700 dark:text-emerald-300">Widget</p>
              <h3 className="text-lg font-bold text-emerald-900 dark:text-emerald-100">Recordatorios activos</h3>
            </div>
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200 dark:hover:bg-emerald-800/40"
              onClick={() => setListaExpandida((prev) => !prev)}
              aria-label="Alternar recordatorios activos"
            >
              <Bell className="h-4 w-4" />
              {formatNumber(recordatorios.length)}
            </button>
          </div>
          {listaExpandida && (
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {loading ? (
                <p className="text-sm text-emerald-800/70 dark:text-emerald-200/70">Cargando...</p>
              ) : recordatoriosOrdenados.length === 0 ? (
                <p className="text-sm text-emerald-800/70 dark:text-emerald-200/70">Sin recordatorios.</p>
              ) : (
                recordatoriosOrdenados.map((item) => {
                  const ts = toTimestamp(item.fecha, item.hora);
                  const vencido = ts > 0 && ts < now;
                  const puedeEliminar = isAdmin || (employeeId && item.created_by === employeeId);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-3 ${
                        vencido
                          ? 'border-rose-200 bg-rose-50 dark:border-rose-900/40 dark:bg-rose-900/20'
                          : 'border-emerald-200 bg-white/70 dark:border-emerald-800/40 dark:bg-emerald-900/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">{item.titulo}</p>
                          <p className="text-xs text-emerald-700/80 dark:text-emerald-200/70">
                            {item.fecha} · {item.hora}
                          </p>
                        </div>
                        {puedeEliminar && (
                          <button
                            type="button"
                            className="rounded-full border border-emerald-200 p-1 text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:text-emerald-200 dark:hover:bg-emerald-800/40"
                            onClick={() => void eliminar(item.id)}
                            aria-label="Eliminar recordatorio"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {item.nota && (
                        <p className="mt-2 text-xs text-emerald-800/80 dark:text-emerald-200/80">{item.nota}</p>
                      )}
                      {vencido && (
                        <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-rose-700 dark:text-rose-300">
                          Vencido
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
      <ToastContainer />
    </>
  );
}
