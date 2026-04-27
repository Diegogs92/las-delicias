'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, ChevronDown, ChevronUp, Loader2, Plus, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { Empleado, Feriado } from '@/types/database';

type FeriadoConTrabajadores = Feriado & { trabajadores: Set<string> };

function formatFecha(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('es-AR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

export default function FeriadosPage() {
  const router = useRouter();
  const { isAdmin, isDeveloper, isLoading, isAuthenticated } = useAuth();
  const autorizado = isAdmin || isDeveloper;

  const [feriados, setFeriados] = useState<FeriadoConTrabajadores[]>([]);
  const [empleados, setEmpleados] = useState<Pick<Empleado, 'id' | 'nombre' | 'apellido'>[]>([]);
  const [cargando, setCargando] = useState(true);
  const [expandido, setExpandido] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [nuevaDesc, setNuevaDesc] = useState('');
  const [guardando, setGuardando] = useState(false);

  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) router.replace('/');
  }, [isAuthenticated, isLoading, router]);

  const cargar = useCallback(async () => {
    setCargando(true);
    const sb = supabase as any;
    const [{ data: feriadosData }, { data: feriadoEmpData }, { data: empData }] = await Promise.all([
      sb.from('feriados').select('*').order('fecha'),
      sb.from('feriados_empleados').select('feriado_id, empleado_id'),
      supabase.from('empleados').select('id, nombre, apellido')
        .not('rol', 'eq', 'developer').order('nombre'),
    ]);

    const trabajadoresMap = new Map<string, Set<string>>();
    for (const fe of feriadoEmpData || []) {
      const s = trabajadoresMap.get(fe.feriado_id) || new Set<string>();
      s.add(fe.empleado_id);
      trabajadoresMap.set(fe.feriado_id, s);
    }

    setFeriados(
      (feriadosData || []).map((f) => ({ ...f, trabajadores: trabajadoresMap.get(f.id) ?? new Set() })),
    );
    setEmpleados(empData || []);
    setCargando(false);
  }, []);

  useEffect(() => { if (autorizado) cargar(); }, [autorizado, cargar]);

  const agregarFeriado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevaFecha || !nuevaDesc.trim()) return;
    setGuardando(true);
    const { data, error } = await (supabase as any)
      .from('feriados')
      .insert({ fecha: nuevaFecha, descripcion: nuevaDesc.trim() })
      .select()
      .single();
    setGuardando(false);
    if (error) { alert(error.message); return; }
    setFeriados((prev) => [...prev, { ...data, trabajadores: new Set() }].sort((a, b) => a.fecha.localeCompare(b.fecha)));
    setModalOpen(false);
    setNuevaFecha('');
    setNuevaDesc('');
  };

  const eliminarFeriado = async (id: string) => {
    if (!confirm('¿Eliminar este feriado?')) return;
    setEliminandoId(id);
    await (supabase as any).from('feriados').delete().eq('id', id);
    setFeriados((prev) => prev.filter((f) => f.id !== id));
    setEliminandoId(null);
  };

  const toggleTrabajador = async (feriado: FeriadoConTrabajadores, empleadoId: string) => {
    const key = `${feriado.id}-${empleadoId}`;
    setToggling(key);
    const trabaja = feriado.trabajadores.has(empleadoId);
    if (trabaja) {
      await (supabase as any).from('feriados_empleados')
        .delete().eq('feriado_id', feriado.id).eq('empleado_id', empleadoId);
    } else {
      await (supabase as any).from('feriados_empleados')
        .insert({ feriado_id: feriado.id, empleado_id: empleadoId });
    }
    setFeriados((prev) =>
      prev.map((f) => {
        if (f.id !== feriado.id) return f;
        const next = new Set(f.trabajadores);
        trabaja ? next.delete(empleadoId) : next.add(empleadoId);
        return { ...f, trabajadores: next };
      }),
    );
    setToggling(null);
  };

  if (!autorizado && !isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 dark:text-slate-400">
        Sin permisos para acceder a esta página.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link href="/asistencias" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            <ArrowLeft className="h-4 w-4" /> Volver a Asistencias
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <Calendar className="h-6 w-6 text-[#c77a1f]" />
            Feriados
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Los empleados tienen el día libre en feriados salvo que se los marque como trabajando.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#c77a1f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b06a16]"
        >
          <Plus className="h-4 w-4" />
          Agregar feriado
        </button>
      </div>

      {cargando ? (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando…
        </div>
      ) : (
        <div className="space-y-2">
          {feriados.length === 0 && (
            <p className="py-12 text-center text-sm text-slate-400">No hay feriados cargados.</p>
          )}
          {feriados.map((feriado) => (
            <div key={feriado.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              {/* Fila principal */}
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{feriado.descripcion}</p>
                  <p className="mt-0.5 text-xs capitalize text-slate-500 dark:text-slate-400">
                    {formatFecha(feriado.fecha)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {feriado.trabajadores.size > 0 && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                      {feriado.trabajadores.size} trabaja{feriado.trabajadores.size > 1 ? 'n' : ''}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setExpandido(expandido === feriado.id ? null : feriado.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    title="Gestionar trabajadores"
                  >
                    {expandido === feriado.id
                      ? <ChevronUp className="h-4 w-4" />
                      : <ChevronDown className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => eliminarFeriado(feriado.id)}
                    disabled={eliminandoId === feriado.id}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    title="Eliminar feriado"
                  >
                    {eliminandoId === feriado.id
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Trash2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Panel de empleados que trabajan */}
              {expandido === feriado.id && (
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                    ¿Quiénes trabajan este feriado?
                  </p>
                  <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                    {empleados.map((emp) => {
                      const trabaja = feriado.trabajadores.has(emp.id);
                      const key = `${feriado.id}-${emp.id}`;
                      return (
                        <label
                          key={emp.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                            trabaja
                              ? 'border-amber-300 bg-amber-50 font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {toggling === key ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                          ) : (
                            <input
                              type="checkbox"
                              checked={trabaja}
                              onChange={() => toggleTrabajador(feriado, emp.id)}
                              className="h-3.5 w-3.5 accent-[#c77a1f]"
                            />
                          )}
                          {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal agregar */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Agregar feriado</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={agregarFeriado} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400">Fecha</label>
                <input
                  type="date"
                  required
                  value={nuevaFecha}
                  onChange={(e) => setNuevaFecha(e.target.value)}
                  className="h-10 w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#c77a1f] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400">Descripción</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Día del Trabajador"
                  value={nuevaDesc}
                  onChange={(e) => setNuevaDesc(e.target.value)}
                  className="h-10 w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#c77a1f] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setModalOpen(false)} className="flex-1 rounded-xl border-2 border-slate-200 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
                  Cancelar
                </button>
                <button type="submit" disabled={guardando} className="flex-1 rounded-xl bg-[#c77a1f] py-2.5 text-sm font-bold text-white hover:bg-[#b06a16] disabled:opacity-50">
                  {guardando ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
