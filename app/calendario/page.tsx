'use client';

import TurnosDnD from '@/components/calendario/TurnosDnD';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, AlertTriangle, X, Users, Check, PartyPopper } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import ModalPortal from '@/components/ModalPortal';

type CalendarioDia = {
  fecha: string;
  es_inhabil: boolean;
  es_feriado: boolean;
  descripcion?: string | null;
};

type CumpleEmpleado = {
  id: string;
  nombre: string;
  apellido?: string | null;
  fecha_nacimiento: string;
};

export type EmpleadoBase = {
  id: string;
  nombre: string;
  apellido?: string | null;
};

type TurnoEmpleado = {
  id: string;
  fecha: string;
  turno: string;
  empleado_id: string;
  empleado?: EmpleadoBase | null;
};

type TurnosPorDia = {
  manana: EmpleadoBase[];
  tarde: EmpleadoBase[];
};

const buildMonthRange = (base: Date) => {
  const start = new Date(base.getFullYear(), base.getMonth(), 1);
  const end = new Date(base.getFullYear(), base.getMonth() + 1, 0);
  return { start, end };
};

const toDateKey = (value: Date) => value.toISOString().split('T')[0];

export default function CalendarioPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const supabaseAny = supabase as any;
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [dias, setDias] = useState<Record<string, CalendarioDia>>({});
  const [cumplesMes, setCumplesMes] = useState<Record<string, string[]>>({});
  const [empleados, setEmpleados] = useState<EmpleadoBase[]>([]);
  const [turnosMes, setTurnosMes] = useState<Record<string, TurnosPorDia>>({});
  const [loading, setLoading] = useState(true);

  // Interaction state
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [turnoModal, setTurnoModal] = useState<{
    open: boolean;
    fecha: string;
    manana: string[];
    tarde: string[];
  }>({ open: false, fecha: '', manana: [], tarde: [] });

  const { start, end } = useMemo(() => buildMonthRange(currentMonth), [currentMonth]);
  // Capitalize first letter of month
  const monthLabel = useMemo(() => {
    const label = currentMonth.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [currentMonth]);

  const fetchDias = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('calendario_dias')
      .select('fecha, es_inhabil, es_feriado, descripcion')
      .gte('fecha', toDateKey(start))
      .lte('fecha', toDateKey(end));

    if (error) {
      showToast('No se pudieron cargar los días', 'error');
      setLoading(false);
      return;
    }
    const mapped: Record<string, CalendarioDia> = {};
    (data as CalendarioDia[] | null)?.forEach((item) => {
      mapped[item.fecha] = item;
    });
    setDias(mapped);
    setLoading(false);
  }, [start, end, showToast]);

  const fetchCumples = useCallback(async () => {
    const { data, error } = await supabase
      .from('empleados')
      .select('id, nombre, apellido, fecha_nacimiento')
      .not('fecha_nacimiento', 'is', null);

    if (error) {
      showToast('No se pudieron cargar los cumpleaños', 'error');
      return;
    }

    const month = currentMonth.getMonth();
    const year = currentMonth.getFullYear();
    const map: Record<string, string[]> = {};
    (data as CumpleEmpleado[] | null)?.forEach((empleado) => {
      const fecha = empleado.fecha_nacimiento;
      if (!fecha) return;
      const [y, m, d] = fecha.split('-').map(Number);
      if (Number.isNaN(m) || Number.isNaN(d)) return;
      // Check if birthday is in current month (ignoring year)
      if (m - 1 !== month) return;

      // Use current year for the key to map efficiently to the calendar grid
      const dateKey = toDateKey(new Date(year, month, d));
      const nombre = empleado.apellido ? `${empleado.apellido} ${empleado.nombre}` : empleado.nombre;
      map[dateKey] = map[dateKey] ? [...map[dateKey], nombre] : [nombre];
    });
    setCumplesMes(map);
  }, [currentMonth, showToast]);

  const fetchEmpleados = useCallback(async () => {
    const { data, error } = await supabase
      .from('empleados')
      .select('id, nombre, apellido')
      .order('apellido', { ascending: true })
      .order('nombre', { ascending: true });

    if (error) {
      showToast('No se pudieron cargar los empleados', 'error');
      return;
    }
    setEmpleados((data as EmpleadoBase[]) ?? []);
  }, [showToast]);

  const fetchTurnos = useCallback(async () => {
    const { data, error } = await supabase
      .from('empleados_turnos')
      .select('id, fecha, turno, empleado_id, empleado:empleados(id, nombre, apellido)')
      .gte('fecha', toDateKey(start))
      .lte('fecha', toDateKey(end));

    if (error) {
      showToast('No se pudieron cargar los turnos', 'error');
      return;
    }

    const map: Record<string, TurnosPorDia> = {};
    (data as TurnoEmpleado[] | null)?.forEach((item) => {
      const fecha = item.fecha;
      const turno = item.turno === 'tarde' ? 'tarde' : 'manana';
      const empleado = item.empleado ?? null;
      if (!empleado) return;
      if (!map[fecha]) {
        map[fecha] = { manana: [], tarde: [] };
      }
      map[fecha][turno] = [...map[fecha][turno], empleado];
    });
    setTurnosMes(map);
  }, [start, end, showToast]);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    void fetchDias();
    void fetchCumples();
    void fetchTurnos();
  }, [isAdmin, fetchDias, fetchCumples, fetchTurnos]);

  useEffect(() => {
    if (!isAdmin) return;
    void fetchEmpleados();
  }, [isAdmin, fetchEmpleados]);

  if (!isAdmin) {
    return (
      <div className="flex min-h-[500px] flex-col items-center justify-center p-6 text-center">
        <div className="rounded-lg bg-slate-50 p-12 dark:bg-dark-card">
          <CalendarDays className="mx-auto mb-4 h-16 w-16 text-slate-300 dark:text-slate-600" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Acceso Restringido</h1>
          <p className="mt-2 text-slate-500">Esta sección es exclusiva para administradores.</p>
        </div>
      </div>
    );
  }

  const daysInMonth = end.getDate();
  const startWeekday = (start.getDay() + 6) % 7; // Monday = 0
  const cells = Array.from({ length: startWeekday + daysInMonth }, (_, idx) => {
    if (idx < startWeekday) return null;
    const day = idx - startWeekday + 1;
    return new Date(start.getFullYear(), start.getMonth(), day);
  });

  const toggleDia = async (fecha: string, field: 'es_inhabil' | 'es_feriado') => {
    const existing = dias[fecha];
    const next = {
      fecha,
      es_inhabil: field === 'es_inhabil' ? !existing?.es_inhabil : existing?.es_inhabil ?? false,
      es_feriado: field === 'es_feriado' ? !existing?.es_feriado : existing?.es_feriado ?? false,
      descripcion: existing?.descripcion ?? null,
    };

    // If both false, delete
    if (!next.es_inhabil && !next.es_feriado) {
      const { error } = await supabaseAny.from('calendario_dias').delete().eq('fecha', fecha);
      if (error) {
        showToast('No se pudo actualizar el día', 'error');
        return;
      }
      setDias((prev) => {
        const copy = { ...prev };
        delete copy[fecha];
        return copy;
      });
      return;
    }

    const { error } = await supabaseAny.from('calendario_dias').upsert([next], { onConflict: 'fecha' });
    if (error) {
      showToast('No se pudo actualizar el día', 'error');
      return;
    }
    setDias((prev) => ({ ...prev, [fecha]: next }));
  };

  const openTurnoModal = (fecha: string) => {
    const turnos = turnosMes[fecha] ?? { manana: [], tarde: [] };
    setTurnoModal({
      open: true,
      fecha,
      manana: turnos.manana.map((item) => item.id),
      tarde: turnos.tarde.map((item) => item.id),
    });
  };




  // ... (existing imports)

  const saveTurnos = async (updatedManana: string[], updatedTarde: string[]) => {
    if (!turnoModal.fecha) return;
    const fecha = turnoModal.fecha;

    const { error: deleteError } = await supabaseAny.from('empleados_turnos').delete().eq('fecha', fecha);
    if (deleteError) {
      showToast('No se pudieron actualizar los turnos', 'error');
      return;
    }

    const inserts = [
      ...updatedManana.map((empleadoId) => ({ fecha, turno: 'manana', empleado_id: empleadoId })),
      ...updatedTarde.map((empleadoId) => ({ fecha, turno: 'tarde', empleado_id: empleadoId })),
    ];
    if (inserts.length > 0) {
      const { error: insertError } = await supabaseAny.from('empleados_turnos').insert(inserts);
      if (insertError) {
        showToast('No se pudieron actualizar los turnos', 'error');
        return;
      }
    }

    await fetchTurnos();
    setTurnoModal({ open: false, fecha: '', manana: [], tarde: [] });
    setSelectedDate(null);
  };

  const formatTurnoBadge = (items: EmpleadoBase[], prefix: string) => {
    // ... same as before
    if (!items.length) return null;
    return items.length;
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-8">
      {/* ... (Header and Grid - unchanged) ... */}
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-slate-100 pb-6 dark:border-dark-border">
        {/* ... Header content ...*/}
        <div>
          <div className="flex items-center gap-2 text-primary">
            <CalendarDays className="h-6 w-6" />
            <p className="font-bold uppercase tracking-widest text-primary/80 text-xs">Gestión de Tiempos</p>
          </div>
          <h1 className="mt-1 text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Calendario y Turnos</h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            Administrá días feriados, inhábiles y asignación de turnos del personal.
          </p>
        </div>
        {/* ... rest of header ... */}
        <div className="flex items-center bg-white p-1 rounded-lg shadow-sm border border-slate-200 dark:bg-dark-card dark:border-dark-border">
          <button
            type="button"
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-50 hover:text-primary transition-colors dark:text-slate-400 dark:hover:bg-white/5"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="px-6 text-center min-w-[160px]">
            <span className="block text-sm font-semibold text-slate-900 dark:text-white capitalize">
              {monthLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-50 hover:text-primary transition-colors dark:text-slate-400 dark:hover:bg-white/5"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Legend - unchanged */}
      <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 dark:border-dark-border dark:bg-dark-card">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400 shadow-sm shadow-amber-200" /> Inhábil
        </div>
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 dark:border-dark-border dark:bg-dark-card">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400 shadow-sm shadow-rose-200" /> Feriado
        </div>
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 dark:border-dark-border dark:bg-dark-card">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-200" /> Turnos Asignados
        </div>
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 dark:border-dark-border dark:bg-dark-card">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400 shadow-sm shadow-sky-200" /> Cumpleaños
        </div>
      </div>

      {/* Grid - unchanged logic but keeping here for context replacement if needed, but I will modify range to only target bottom part */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-dark-border dark:bg-dark-card">
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
        {/* ... Grid Content ... (Keeping existing grid code) */}
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/50 dark:border-dark-border dark:bg-white/5">
          {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((day) => (
            <div key={day} className="py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {day}
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex h-96 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="grid grid-cols-7 auto-rows-[140px] divide-x divide-y divide-slate-100 dark:divide-dark-border bg-slate-100 dark:bg-dark-border gap-[1px]">
            {cells.map((date, idx) => {
              if (!date) {
                return <div key={`empty-${idx}`} className="bg-white dark:bg-dark-card bg-diagonal-stripes opacity-[0.2]" />;
              }
              const key = toDateKey(date);
              const data = dias[key];
              const isWeekend = date.getDay() === 0 || date.getDay() === 6;
              const todayKey = toDateKey(new Date());
              const isToday = key === todayKey;
              const inhabil = data?.es_inhabil ?? false;
              const feriado = data?.es_feriado ?? false;
              const cumpleanos = cumplesMes[key] ?? [];
              const turnos = turnosMes[key] ?? { manana: [], tarde: [] };
              const countManana = turnos.manana.length;
              const countTarde = turnos.tarde.length;
              const hasTurnos = countManana > 0 || countTarde > 0;

              const isSelected = selectedDate === key;

              return (
                <div
                  key={key}
                  onClick={() => setSelectedDate(key)}
                  className={`relative group bg-white dark:bg-dark-card p-3 transition-all hover:z-10 cursor-pointer
                     ${inhabil ? 'bg-amber-50/60 dark:bg-amber-500/10' : ''} 
                     ${feriado ? 'bg-rose-50/60 dark:bg-rose-500/10' : ''}
                     ${isToday ? 'ring-2 ring-inset ring-primary z-10' : 'hover:shadow-md'}
                     ${isSelected ? 'ring-2 ring-inset ring-slate-400 z-20 shadow-lg scale-[1.02]' : ''}
                   `}
                >
                  <div className="flex justify-between items-start">
                    <span className={`text-sm font-bold w-7 h-7 flex items-center justify-center rounded-full
                       ${isToday ? 'bg-primary text-white' :
                        isWeekend ? 'text-slate-400 bg-slate-100 dark:bg-white/10' : 'text-slate-700 dark:text-slate-200'}
                     `}>
                      {date.getDate()}
                    </span>

                    <div className="flex gap-1">
                      {inhabil && <AlertTriangle className="w-4 h-4 text-amber-500" />}
                      {feriado && <PartyPopper className="w-4 h-4 text-rose-500" />}
                    </div>
                  </div>

                  {/* Quick Indicators */}
                  <div className="mt-3 space-y-1.5">
                    {cumpleanos.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[10px] font-medium text-sky-600 bg-sky-50 px-2 py-1 rounded-md dark:bg-sky-500/10 dark:text-sky-300">
                        <span className="text-xs">🎂</span>
                        <span className="truncate">{cumpleanos.join(', ')}</span>
                      </div>
                    )}

                    {hasTurnos && (
                      <div className="flex gap-1 flex-wrap">
                        {countManana > 0 && (
                          <div className="flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20">
                            TM: <span className="font-bold">{countManana}</span>
                          </div>
                        )}
                        {countTarde > 0 && (
                          <div className="flex items-center gap-1 text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/20">
                            TT: <span className="font-bold">{countTarde}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Context Menu / Popover (Only visible when selected) */}
                  {isSelected && (
                    <div className={`absolute ${idx >= cells.length - 7 ? 'bottom-full mb-2' : 'top-full mt-2'} ${(idx % 7) >= 5 ? 'right-0' : 'left-0'} w-64 z-50 p-4 bg-white rounded-lg shadow-xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200 dark:bg-dark-card dark:border-dark-border`}>
                      <div className="flex justify-between items-center mb-3">
                        <h4 className="font-bold text-slate-800 dark:text-white">Opciones</h4>
                        <button onClick={(e) => { e.stopPropagation(); setSelectedDate(null); }} className="text-slate-400 hover:text-slate-600">
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-2">
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleDia(key, 'es_inhabil'); }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-colors border ${inhabil
                            ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                            }`}
                        >
                          <span className="flex items-center gap-2">
                            <AlertTriangle className="w-3.5 h-3.5" /> Día Inhábil
                          </span>
                          {inhabil && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          onClick={(e) => { e.stopPropagation(); toggleDia(key, 'es_feriado'); }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-colors border ${feriado
                            ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                            }`}
                        >
                          <span className="flex items-center gap-2">
                            <PartyPopper className="w-3.5 h-3.5" /> Feriado
                          </span>
                          {feriado && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <hr className="border-slate-100 dark:border-dark-border" />

                        <button
                          onClick={(e) => { e.stopPropagation(); openTurnoModal(key); }}
                          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-primary rounded-lg shadow-sm hover:brightness-110 active:scale-95 transition-all"
                        >
                          <Users className="w-3.5 h-3.5" /> Gestionar Turnos
                        </button>
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}
          </div>
        </div>
      </section>

      <ToastContainer />

      {/* Turno Modal (Drag and Drop) */}
      {turnoModal.open && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <TurnosDnD
            empleados={empleados}
            initialManana={turnoModal.manana}
            initialTarde={turnoModal.tarde}
            fecha={turnoModal.fecha}
            onSave={saveTurnos}
            onCancel={() => setTurnoModal({ open: false, fecha: '', manana: [], tarde: [] })}
          />
        </div>
      )}
    </div>
  );
}
