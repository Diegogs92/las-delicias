'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bell, Check, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useEmployeePanel } from '@/contexts/EmployeePanelContext';
import type { Recordatorio } from '@/types/database';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';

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

const formatHoraDisplay = (hora?: string | null) => {
  if (!hora) return '00:00';
  const normalized = hora.trim();
  return normalized.length >= 5 ? normalized.slice(0, 5) : normalized;
};

const formatFechaHoraDisplay = (fecha?: string | null, hora?: string | null) => {
  if (!fecha) return `-- -- ---- ${formatHoraDisplay(hora)}`;
  const [year, month, day] = fecha.split('-');
  if (!year || !month || !day) return `${fecha} ${formatHoraDisplay(hora)}`;
  return `${day}-${month}-${year} ${formatHoraDisplay(hora)}`;
};

export default function RecordatoriosFloating({ inline = false }: { inline?: boolean }) {
  const pathname = usePathname();
  const { employeeId, isAdmin } = useAuth();
  if (pathname === '/tienda-virtual' || pathname === '/tienda') return null;
  const { isPanelOpen } = useEmployeePanel();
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
  const [confirmarId, setConfirmarId] = useState<string | null>(null);
  const isPublicStoreRoute = pathname === '/tienda-virtual';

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
  const hayRecordatorios = recordatorios.length > 0;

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
      void fetchRecordatorios();
      showToast('Recordatorio guardado.', 'success');
    } catch (err) {
      console.error('Error guardando recordatorio:', err);
      showToast('No se pudo guardar el recordatorio.', 'error');
    } finally {
      setSaving(false);
    }
  }, [titulo, fecha, hora, nota, employeeId, showToast, fetchRecordatorios]);

  const eliminar = useCallback(async (id: string) => {
    try {
      const { error } = await (supabase as any).from('recordatorios').delete().eq('id', id);
      if (error) throw error;
      void fetchRecordatorios();
    } catch (err) {
      console.error('Error eliminando recordatorio:', err);
    }
  }, [fetchRecordatorios]);

  if (isPublicStoreRoute) return null;

  return (
    <>
      <div
        className={
          inline
            ? 'relative flex items-center gap-2'
            : `pointer-events-none fixed top-1/2 z-40 -translate-y-1/2 flex flex-col items-end gap-2 transition-all ${isPanelOpen ? 'right-[calc(50%+20px)] lg:right-[540px]' : 'right-4'}`
        }
      >
        {crearExpandido ? (
          <div className={`${inline ? 'absolute right-0 top-full z-50 mt-2' : 'pointer-events-auto'} w-72 rounded-lg border border-amber-200 bg-amber-50/95 p-3 shadow-xl backdrop-blur-xl dark:border-amber-900/40 dark:bg-amber-900/30`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-100">Recordatorios</h3>
              <button
                type="button"
                className="rounded-full border border-amber-200 bg-white/80 p-1.5 text-amber-700 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200 dark:hover:bg-amber-800/40"
                onClick={() => setCrearExpandido(false)}
                aria-label="Minimizar recordatorios"
              >
                <div className="relative">
                  <Bell className="h-4 w-4" />
                  <Plus className="absolute -right-1.5 -top-1.5 h-3 w-3 rounded-full bg-amber-200 p-0.5 text-amber-800" />
                </div>
              </button>
            </div>
            <div className="mt-2 space-y-2">
              <input
                type="text"
                className="input-field text-sm"
                placeholder="Recordatorio..."
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  className="input-field w-full min-w-0 text-sm"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                />
                <input
                  type="time"
                  className="input-field w-full min-w-0 text-sm"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                />
              </div>
              <textarea
                className="input-field min-h-[60px] text-sm"
                placeholder="Nota opcional"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
              <button
                type="button"
                className="btn-primary w-full text-xs"
                onClick={() => void guardar()}
                disabled={!titulo.trim() || !fecha || saving}
              >
                <Plus className="mr-2 inline-block h-3.5 w-3.5" />
                {saving ? 'Guardando...' : 'Crear recordatorio'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={`pointer-events-auto inline-flex ${inline ? 'h-9 w-9 rounded-lg shadow-sm' : 'h-11 w-11 sm:h-12 sm:w-12 rounded-full shadow-lg'} items-center justify-center border backdrop-blur-xl transition ${hayRecordatorios
              ? 'border-amber-300/80 bg-amber-50/95 text-amber-700 hover:bg-amber-100 dark:border-amber-700/50 dark:bg-amber-900/30 dark:text-amber-200 dark:hover:bg-amber-800/40'
              : 'border-slate-300/70 bg-white/58 text-slate-500 hover:border-amber-300/80 hover:bg-amber-50/85 hover:text-amber-700 dark:border-white/20 dark:bg-white/10 dark:text-slate-200 dark:hover:border-amber-500/50 dark:hover:bg-amber-900/30 dark:hover:text-amber-200'
              }`}
            onClick={() => {
              setCrearExpandido(true);
              if (inline) setListaExpandida(false);
            }}
            aria-label="Abrir recordatorios"
          >
            <div className="relative">
              <Bell className="h-5 w-5" />
              <Plus className="absolute -right-2 -top-2 h-3.5 w-3.5 rounded-full bg-amber-200 p-0.5 text-amber-800" />
            </div>
          </button>
        )}

        {listaExpandida ? (
          <div className={`${inline ? 'absolute right-0 top-full z-50 mt-2' : 'pointer-events-auto'} w-72 rounded-lg border border-emerald-200 bg-emerald-50/95 p-3 shadow-xl backdrop-blur-xl dark:border-emerald-900/40 dark:bg-emerald-900/30`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-100">Recordatorios activos</h3>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200 dark:hover:bg-emerald-800/40"
                onClick={() => setListaExpandida(false)}
                aria-label="Minimizar recordatorios activos"
              >
                <Bell className="h-3.5 w-3.5" />
                {formatNumber(recordatorios.length)}
              </button>
            </div>
            <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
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
                      className={`rounded-xl border p-2.5 ${vencido
                        ? 'border-rose-200 bg-rose-50 dark:border-rose-900/40 dark:bg-rose-900/20'
                        : 'border-emerald-200 bg-white/70 dark:border-emerald-800/40 dark:bg-emerald-900/20'
                        }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">{item.titulo}</p>
                          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-200/70">
                            {formatFechaHoraDisplay(item.fecha, item.hora)}
                          </p>
                        </div>
                        {puedeEliminar && (
                          <button
                            type="button"
                            className="rounded-full border border-emerald-200 p-1 text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:text-emerald-200 dark:hover:bg-emerald-800/40"
                            onClick={() => setConfirmarId(item.id)}
                            aria-label="Marcar como listo"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {item.nota && (
                        <p className="mt-1.5 text-xs text-emerald-800/80 dark:text-emerald-200/80">{item.nota}</p>
                      )}
                      {vencido && (
                        <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-700 dark:text-rose-300">
                          Vencido
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={`pointer-events-auto inline-flex ${inline ? 'h-9 w-9 rounded-lg shadow-sm' : 'h-11 w-11 sm:h-12 sm:w-12 rounded-full shadow-lg'} flex-col items-center justify-center border text-[10px] font-semibold backdrop-blur-xl transition ${hayRecordatorios
              ? 'border-emerald-300/80 bg-emerald-50/95 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700/50 dark:bg-emerald-900/30 dark:text-emerald-200 dark:hover:bg-emerald-800/40'
              : 'border-slate-300/70 bg-white/58 text-slate-500 hover:border-emerald-300/80 hover:bg-emerald-50/85 hover:text-emerald-700 dark:border-white/20 dark:bg-white/10 dark:text-slate-200 dark:hover:border-emerald-500/50 dark:hover:bg-emerald-900/30 dark:hover:text-emerald-200'
              }`}
            onClick={() => {
              setListaExpandida(true);
              if (inline) setCrearExpandido(false);
            }}
            aria-label="Abrir recordatorios activos"
          >
            <Bell className="h-4 w-4" />
            <span className="leading-none">{formatNumber(recordatorios.length)}</span>
          </button>
        )}
      </div>
      {confirmarId && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[10000] flex min-h-screen items-center justify-center bg-black/60 px-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setConfirmarId(null);
              }
            }}
          >
            <div
              className="w-full max-w-xs rounded-lg bg-white p-4 shadow-2xl dark:bg-dark-card"
              role="dialog"
              aria-modal="true"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-primary-dark/60 dark:text-dark-text-secondary">
                Recordatorio
              </p>
              <h3 className="mt-2 text-lg font-bold text-primary-dark dark:text-white">
                Marcar como listo
              </h3>
              <p className="mt-2 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                Esto eliminará el recordatorio de la lista.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmarId(null)}
                  className="rounded-full border border-primary/20 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.25em] text-primary-dark transition hover:bg-primary/10 dark:border-white/10 dark:text-white dark:hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = confirmarId;
                    setConfirmarId(null);
                    void eliminar(targetId);
                  }}
                  className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.25em] text-white transition hover:bg-emerald-700"
                >
                  Marcar listo
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
      <ToastContainer />
    </>
  );
}
