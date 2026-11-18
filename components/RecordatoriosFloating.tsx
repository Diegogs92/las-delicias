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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * Superficie común de los dos paneles. Antes uno era ámbar y el otro
 * esmeralda: esos colores no significaban nada, sólo distinguían un panel del
 * otro. Los distingue el título. El color queda libre para lo que sí comunica
 * algo (un recordatorio vencido).
 */
const PANEL = 'w-72 rounded-lg border border-card-border bg-card p-3 shadow-popover';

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
  if (pathname === '/tienda-virtual' || pathname?.startsWith('/tienda-virtual/') || pathname === '/tienda') return null;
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
          <div className={`${inline ? 'absolute right-0 top-full z-50 mt-2' : 'pointer-events-auto'} ${PANEL}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Nuevo recordatorio</h3>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setCrearExpandido(false)}
                aria-label="Minimizar recordatorios"
              >
                <Bell />
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              <Input
                type="text"
                placeholder="Recordatorio…"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="date"
                  className="min-w-0"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                />
                <Input
                  type="time"
                  className="min-w-0"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                />
              </div>
              <Textarea
                className="min-h-15"
                placeholder="Nota opcional"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
              {/* Crear = acción afirmativa → verde. */}
              <Button
                type="button"
                variant="success"
                size="sm"
                className="w-full"
                onClick={() => void guardar()}
                disabled={!titulo.trim() || !fecha || saving}
              >
                <Plus />
                {saving ? 'Guardando…' : 'Crear recordatorio'}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className={`pointer-events-auto shadow-card ${inline ? '' : 'rounded-full'}`}
            onClick={() => {
              setCrearExpandido(true);
              if (inline) setListaExpandida(false);
            }}
            title="Nuevo recordatorio"
            aria-label="Nuevo recordatorio"
          >
            <Plus />
          </Button>
        )}

        {listaExpandida ? (
          <div className={`${inline ? 'absolute right-0 top-full z-50 mt-2' : 'pointer-events-auto'} ${PANEL}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Recordatorios activos</h3>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setListaExpandida(false)}
                aria-label="Minimizar recordatorios activos"
              >
                <Bell />
                <span className="tabular-nums">{formatNumber(recordatorios.length)}</span>
              </Button>
            </div>
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
              {loading ? (
                <p className="text-sm text-muted-foreground">Cargando…</p>
              ) : recordatoriosOrdenados.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin recordatorios.</p>
              ) : (
                recordatoriosOrdenados.map((item) => {
                  const ts = toTimestamp(item.fecha, item.hora);
                  const vencido = ts > 0 && ts < now;
                  const puedeEliminar = isAdmin || (employeeId && item.created_by === employeeId);
                  return (
                    <div
                      key={item.id}
                      // Único uso de color acá: vencido. Eso sí comunica algo.
                      className={`rounded-md border p-2.5 ${vencido
                        ? 'border-destructive/30 bg-destructive-muted'
                        : 'border-card-border bg-muted/40'
                        }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">{item.titulo}</p>
                          <p className="text-xs tabular-nums text-muted-foreground">
                            {formatFechaHoraDisplay(item.fecha, item.hora)}
                          </p>
                        </div>
                        {puedeEliminar && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setConfirmarId(item.id)}
                            title="Marcar como listo"
                            aria-label={`Marcar como listo: ${item.titulo}`}
                          >
                            <Check />
                          </Button>
                        )}
                      </div>
                      {item.nota && (
                        <p className="mt-1.5 text-xs text-muted-foreground">{item.nota}</p>
                      )}
                      {vencido && (
                        <p className="mt-1.5 text-xs font-medium text-destructive">Vencido</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          /* Hay recordatorios → marca. No hay → neutro. Mismo criterio que la
             lista de espera: el color aparece sólo cuando hay algo que atender. */
          <Button
            type="button"
            variant={hayRecordatorios ? 'brand' : 'outline'}
            size="icon"
            className={`pointer-events-auto shadow-card ${inline ? '' : 'rounded-full'}`}
            onClick={() => {
              setListaExpandida(true);
              if (inline) setCrearExpandido(false);
            }}
            title={`Recordatorios activos (${formatNumber(recordatorios.length)})`}
            aria-label={`Recordatorios activos: ${formatNumber(recordatorios.length)}`}
          >
            <Bell />
            <span className="text-xs tabular-nums">{formatNumber(recordatorios.length)}</span>
          </Button>
        )}
      </div>
      <AlertDialog
        open={Boolean(confirmarId)}
        onOpenChange={(open) => {
          if (!open) setConfirmarId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marcar como listo</AlertDialogTitle>
            <AlertDialogDescription>
              Esto eliminará el recordatorio de la lista.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            {/* "Marcar como…" es afirmativo → verde, aunque borre el registro:
                lo que expresa es completar la tarea, no destruir un dato. */}
            <AlertDialogAction
              className="bg-success text-success-foreground hover:bg-success/90"
              onClick={(e) => {
                e.preventDefault();
                const targetId = confirmarId;
                setConfirmarId(null);
                if (targetId) void eliminar(targetId);
              }}
            >
              Marcar listo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ToastContainer />
    </>
  );
}
