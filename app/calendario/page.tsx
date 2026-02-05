'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, AlertTriangle, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';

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
  const [loading, setLoading] = useState(true);

  const { start, end } = useMemo(() => buildMonthRange(currentMonth), [currentMonth]);
  const monthLabel = currentMonth.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });

  const fetchDias = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('calendario_dias')
      .select('fecha, es_inhabil, es_feriado, descripcion')
      .gte('fecha', toDateKey(start))
      .lte('fecha', toDateKey(end));

    if (error) {
      showToast('No se pudieron cargar los dias', 'error');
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
      if (m - 1 !== month) return;
      const dateKey = toDateKey(new Date(year, month, d));
      const nombre = empleado.apellido ? `${empleado.apellido} ${empleado.nombre}` : empleado.nombre;
      map[dateKey] = map[dateKey] ? [...map[dateKey], nombre] : [nombre];
    });
    setCumplesMes(map);
  }, [currentMonth, showToast]);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    void fetchDias();
    void fetchCumples();
  }, [isAdmin, fetchDias, fetchCumples]);

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <CalendarDays className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
            Seccion exclusiva para administradores
          </h1>
          <p className="text-slate-900 dark:text-slate-300">
            No tenes permisos para acceder al calendario.
          </p>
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

    if (!next.es_inhabil && !next.es_feriado) {
      const { error } = await supabaseAny.from('calendario_dias').delete().eq('fecha', fecha);
      if (error) {
        showToast('No se pudo actualizar el dia', 'error');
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
      showToast('No se pudo actualizar el dia', 'error');
      return;
    }
    setDias((prev) => ({ ...prev, [fecha]: next }));
  };

  return (
    <div className="max-w-screen-2xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.35em] text-slate-500">Calendario</p>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Dias inhabiles y feriados</h1>
          <p className="text-sm text-slate-500">
            Defini feriados e inhabiles. Los fines de semana se marcan automaticamente.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm dark:border-dark-border dark:bg-dark-card dark:text-white">
            {monthLabel}
          </div>
          <button
            type="button"
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </header>

      <section className="card">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-amber-200" /> Inhabil
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-rose-200" /> Feriado
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-slate-200" /> Fin de semana
          </span>
        </div>

        <div className="mt-6 grid grid-cols-7 gap-2 text-xs font-semibold text-slate-500">
          {['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'].map((day) => (
            <div key={day} className="text-center uppercase tracking-[0.25em]">{day}</div>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-2">
          {cells.map((date, idx) => {
            if (!date) {
              return <div key={`empty-${idx}`} className="h-24 rounded-xl border border-dashed border-slate-100" />;
            }
            const key = toDateKey(date);
            const data = dias[key];
            const isWeekend = date.getDay() === 0 || date.getDay() === 6;
            const todayKey = toDateKey(new Date());
            const isToday = key === todayKey;
            const inhabil = data?.es_inhabil ?? false;
            const feriado = data?.es_feriado ?? false;
            const cumpleanos = cumplesMes[key] ?? [];

            return (
              <div
                key={key}
                className={`flex h-24 flex-col rounded-xl border p-2 text-left shadow-sm ${
                  inhabil ? 'border-amber-200 bg-amber-50' : feriado ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-white'
                } ${isToday ? 'ring-2 ring-primary/40 shadow-md' : ''} dark:border-dark-border dark:bg-dark-card`}
              >
                <div className="flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-white">
                  <span>{date.getDate()}</span>
                  {isWeekend && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      Fin de semana
                    </span>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => toggleDia(key, 'es_inhabil')}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 transition ${
                      inhabil ? 'border-amber-300 bg-amber-100 text-amber-700' : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Inhabil
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDia(key, 'es_feriado')}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 transition ${
                      feriado ? 'border-rose-300 bg-rose-100 text-rose-700' : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    <X className="h-3 w-3" />
                    Feriado
                  </button>
                  {cumpleanos.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                      🎂 {cumpleanos.slice(0, 2).join(', ')}
                      {cumpleanos.length > 2 ? ` +${cumpleanos.length - 2}` : ''}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {loading && <p className="mt-4 text-sm text-slate-500">Cargando calendario...</p>}
      </section>

      <ToastContainer />
    </div>
  );
}
