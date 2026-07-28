'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, ChevronDown, ChevronUp, Clock, Loader2, Plus, Trash2, Users, X } from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { Empleado, Feriado } from '@/types/database';

// El segundo par (hora_entrada_2 / hora_salida_2) es el doble turno del día.
// En memoria se representa con '' cuando no hay segundo bloque; en la BD, NULL.
type Horario = {
  hora_entrada: string;
  hora_salida: string;
  hora_entrada_2: string;
  hora_salida_2: string;
};
type FeriadoConTrabajadores = Feriado & { trabajadores: Map<string, Horario> };

const HORARIO_DEFAULT: Horario = {
  hora_entrada: '06:00',
  hora_salida: '14:00',
  hora_entrada_2: '',
  hora_salida_2: '',
};

const tieneDobleTurno = (h: Horario) => Boolean(h.hora_entrada_2 && h.hora_salida_2);

// Traduce el horario a lo que espera la BD: el segundo bloque solo se guarda si
// está completo. Media carga (entrada sin salida) equivale a jornada simple, y
// además la violaría el CHECK de feriados_empleados.
function aBd(h: Partial<Horario>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  if (h.hora_entrada !== undefined) out.hora_entrada = h.hora_entrada;
  if (h.hora_salida !== undefined) out.hora_salida = h.hora_salida;
  if (h.hora_entrada_2 !== undefined || h.hora_salida_2 !== undefined) {
    const completo = Boolean(h.hora_entrada_2 && h.hora_salida_2);
    out.hora_entrada_2 = completo ? h.hora_entrada_2! : null;
    out.hora_salida_2 = completo ? h.hora_salida_2! : null;
  }
  return out;
}

// Índice JS getUTCDay() (0=domingo … 6=sábado) → sufijo de columna en
// empleados_turnos_base (hora_entrada_<dia> / hora_salida_<dia> / trabaja_<dia>).
const DIAS_SEMANA_COL = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const;

// Las columnas TIME de Postgres vuelven como "HH:MM:SS"; los <input type="time">
// trabajan con "HH:MM".
const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');

// Día de la semana (sufijo de columna) de una fecha 'YYYY-MM-DD', en UTC para
// que no lo corra la zona horaria.
function diaSemanaCol(iso: string): (typeof DIAS_SEMANA_COL)[number] {
  const [y, m, d] = iso.split('-').map(Number);
  return DIAS_SEMANA_COL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

// Horario base del empleado para el día de la semana en que cae el feriado.
// Si ese día no trabaja en su patrón semanal (o no tiene config), cae al default.
function horarioBaseParaFeriado(base: any, fechaFeriado: string): Horario {
  const dia = diaSemanaCol(fechaFeriado);
  if (base && base[`trabaja_${dia}`]) {
    // Si ese día de la semana el empleado hace doble turno, el feriado hereda
    // los dos bloques.
    return {
      hora_entrada: hm(base[`hora_entrada_${dia}`]) || HORARIO_DEFAULT.hora_entrada,
      hora_salida: hm(base[`hora_salida_${dia}`]) || HORARIO_DEFAULT.hora_salida,
      hora_entrada_2: hm(base[`hora_entrada_2_${dia}`]),
      hora_salida_2: hm(base[`hora_salida_2_${dia}`]),
    };
  }
  return { ...HORARIO_DEFAULT };
}

function formatFecha(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('es-AR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

export default function FeriadosPage() {
  const router = useRouter();
  const { isAdmin, isDeveloper, isEstudio, isLoading, isAuthenticated } = useAuth();
  const autorizado = isAdmin || isDeveloper || isEstudio;
  const canManage = isAdmin || isDeveloper;

  const [feriados, setFeriados] = useState<FeriadoConTrabajadores[]>([]);
  const [empleados, setEmpleados] = useState<Pick<Empleado, 'id' | 'nombre' | 'apellido'>[]>([]);
  // Horario base semanal por empleado (empleados_turnos_base). Alimenta el
  // default del horario al marcar que alguien trabaja un feriado.
  const [turnosBase, setTurnosBase] = useState<Map<string, any>>(new Map());
  const [cargando, setCargando] = useState(true);
  const [expandido, setExpandido] = useState<string | null>(null);
  const [bulk, setBulk] = useState<Horario>(HORARIO_DEFAULT);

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
    const [{ data: feriadosData }, { data: feriadoEmpData }, { data: empData }, { data: turnosBaseData }] = await Promise.all([
      sb.from('feriados').select('*').order('fecha'),
      sb.from('feriados_empleados').select('feriado_id, empleado_id, hora_entrada, hora_salida, hora_entrada_2, hora_salida_2'),
      supabase.from('empleados').select('id, nombre, apellido')
        .not('rol', 'eq', 'developer').order('nombre'),
      sb.from('empleados_turnos_base').select('*'),
    ]);

    const turnosBaseMap = new Map<string, any>();
    for (const t of turnosBaseData || []) turnosBaseMap.set(t.empleado_id, t);
    setTurnosBase(turnosBaseMap);

    const trabajadoresMap = new Map<string, Map<string, Horario>>();
    for (const fe of feriadoEmpData || []) {
      const m = trabajadoresMap.get(fe.feriado_id) || new Map<string, Horario>();
      m.set(fe.empleado_id, {
        hora_entrada: hm(fe.hora_entrada),
        hora_salida: hm(fe.hora_salida),
        hora_entrada_2: hm(fe.hora_entrada_2),
        hora_salida_2: hm(fe.hora_salida_2),
      });
      trabajadoresMap.set(fe.feriado_id, m);
    }

    setFeriados(
      (feriadosData || []).map((f) => ({ ...f, trabajadores: trabajadoresMap.get(f.id) ?? new Map() })),
    );
    setEmpleados(empData || []);
    setCargando(false);
  }, []);

  useEffect(() => { if (autorizado) cargar(); }, [autorizado, cargar]);

  const agregarFeriado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (!nuevaFecha || !nuevaDesc.trim()) return;
    setGuardando(true);
    const { data, error } = await (supabase as any)
      .from('feriados')
      .insert({ fecha: nuevaFecha, descripcion: nuevaDesc.trim() })
      .select()
      .single();
    setGuardando(false);
    if (error) { alert(error.message); return; }
    setFeriados((prev) => [...prev, { ...data, trabajadores: new Map() }].sort((a, b) => a.fecha.localeCompare(b.fecha)));
    setModalOpen(false);
    setNuevaFecha('');
    setNuevaDesc('');
  };

  const eliminarFeriado = async (id: string) => {
    if (!canManage) return;
    if (!confirm('¿Eliminar este feriado?')) return;
    setEliminandoId(id);
    await (supabase as any).from('feriados').delete().eq('id', id);
    setFeriados((prev) => prev.filter((f) => f.id !== id));
    setEliminandoId(null);
  };

  const toggleTrabajador = async (feriado: FeriadoConTrabajadores, empleadoId: string) => {
    if (!canManage) return;
    const key = `${feriado.id}-${empleadoId}`;
    setToggling(key);
    const trabaja = feriado.trabajadores.has(empleadoId);
    // Al marcarlo, hereda el horario base del día de la semana en que cae el
    // feriado (editable después). Al desmarcarlo, se borra.
    const horarioInicial = horarioBaseParaFeriado(turnosBase.get(empleadoId), feriado.fecha);
    if (trabaja) {
      await (supabase as any).from('feriados_empleados')
        .delete().eq('feriado_id', feriado.id).eq('empleado_id', empleadoId);
    } else {
      await (supabase as any).from('feriados_empleados')
        .insert({ feriado_id: feriado.id, empleado_id: empleadoId, ...aBd(horarioInicial) });
    }
    setFeriados((prev) =>
      prev.map((f) => {
        if (f.id !== feriado.id) return f;
        const next = new Map(f.trabajadores);
        if (trabaja) next.delete(empleadoId);
        else next.set(empleadoId, { ...horarioInicial });
        return { ...f, trabajadores: next };
      }),
    );
    setToggling(null);
  };

  // Persiste un cambio de horario de un trabajador (optimista en local).
  // Se manda el horario COMPLETO ya mergeado, no el patch suelto: editar solo
  // `hora_entrada_2` no alcanza para decidir si el segundo bloque está completo.
  const actualizarHorario = async (feriadoId: string, empleadoId: string, patch: Partial<Horario>) => {
    if (!canManage) return;
    const actual = feriados.find((f) => f.id === feriadoId)?.trabajadores.get(empleadoId);
    if (!actual) return;
    const merged = { ...actual, ...patch };

    setFeriados((prev) =>
      prev.map((f) => {
        if (f.id !== feriadoId) return f;
        const next = new Map(f.trabajadores);
        if (!next.has(empleadoId)) return f;
        next.set(empleadoId, merged);
        return { ...f, trabajadores: next };
      }),
    );
    await (supabase as any).from('feriados_empleados')
      .update(aBd(merged)).eq('feriado_id', feriadoId).eq('empleado_id', empleadoId);
  };

  // Aplica el horario del encabezado a todos los que trabajan ese feriado.
  const aplicarATodos = async (feriado: FeriadoConTrabajadores) => {
    if (!canManage) return;
    if (feriado.trabajadores.size === 0) return;
    setFeriados((prev) =>
      prev.map((f) => {
        if (f.id !== feriado.id) return f;
        const next = new Map<string, Horario>();
        f.trabajadores.forEach((_, empId) => next.set(empId, { ...bulk }));
        return { ...f, trabajadores: next };
      }),
    );
    await (supabase as any).from('feriados_empleados')
      .update(aBd(bulk)).eq('feriado_id', feriado.id);
  };

  const toggleExpandir = (id: string) => {
    setExpandido((prev) => (prev === id ? null : id));
    setBulk(HORARIO_DEFAULT);
  };

  if (!autorizado && !isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-zinc-500 dark:text-zinc-400">
        Sin permisos para acceder a esta página.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link href="/asistencias" className="mb-2 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
            <ArrowLeft className="h-4 w-4" /> Volver a Asistencias
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            <Calendar className="h-6 w-6 text-[#c77a1f]" />
            Feriados
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            El día libre es lo normal en un feriado. Marcá quién trabaja y con qué horario: ese horario
            es el que usa el fichaje por QR para controlar llegadas y salidas.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#c77a1f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b06a16]"
          >
            <Plus className="h-4 w-4" />
            Agregar feriado
          </button>
        )}
      </div>

      {cargando ? (
        <div className="flex items-center justify-center py-12 text-zinc-400">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando…
        </div>
      ) : (
        <div className="space-y-2">
          {feriados.length === 0 && (
            <p className="py-12 text-center text-sm text-zinc-400">No hay feriados cargados.</p>
          )}
          {feriados.map((feriado) => {
            const abierto = expandido === feriado.id;
            const cuantos = feriado.trabajadores.size;
            return (
              <div key={feriado.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                {/* Fila principal */}
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleExpandir(feriado.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">{feriado.descripcion}</p>
                    <p className="mt-0.5 text-xs capitalize text-zinc-500 dark:text-zinc-400">
                      {formatFecha(feriado.fecha)}
                    </p>
                  </button>
                  <div className="flex items-center gap-2">
                    {cuantos > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                        <Users className="h-3 w-3" />
                        {cuantos}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleExpandir(feriado.id)}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                      title="Gestionar quién trabaja"
                    >
                      {abierto ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => eliminarFeriado(feriado.id)}
                        disabled={eliminandoId === feriado.id}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        title="Eliminar feriado"
                      >
                        {eliminandoId === feriado.id
                          ? <Loader2 className="h-4 w-4 animate-spin" />
                          : <Trash2 className="h-4 w-4" />}
                      </button>
                    )}
                  </div>
                </div>

                {/* Panel: quién trabaja y con qué horario */}
                {abierto && (
                  <div className="border-t border-zinc-100 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                    {/* Aplicar horario a todos */}
                    {canManage && (
                      <div className="mb-3 rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900">
                        <div className="flex flex-wrap items-center gap-2">
                          <Clock className="h-4 w-4 text-zinc-400" />
                          <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">Aplicar a todos:</span>
                          <input
                            type="time"
                            value={bulk.hora_entrada}
                            onChange={(e) => setBulk((b) => ({ ...b, hora_entrada: e.target.value }))}
                            className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                          />
                          <span className="text-zinc-400">→</span>
                          <input
                            type="time"
                            value={bulk.hora_salida}
                            onChange={(e) => setBulk((b) => ({ ...b, hora_salida: e.target.value }))}
                            className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setBulk((b) =>
                                tieneDobleTurno(b)
                                  ? { ...b, hora_entrada_2: '', hora_salida_2: '' }
                                  : { ...b, hora_entrada_2: '16:00', hora_salida_2: '20:00' },
                              )
                            }
                            className={`rounded-lg px-2 py-1.5 text-[10px] font-bold transition ${
                              tieneDobleTurno(bulk)
                                ? 'bg-[#c77a1f]/15 text-[#c77a1f] hover:bg-[#c77a1f]/25 dark:bg-[#c77a1f]/25 dark:text-[#e8a25c]'
                                : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400'
                            }`}
                          >
                            {tieneDobleTurno(bulk) ? '− 2° turno' : '+ 2° turno'}
                          </button>
                          <button
                            type="button"
                            onClick={() => aplicarATodos(feriado)}
                            disabled={cuantos === 0}
                            className="ml-auto rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-200 dark:text-zinc-900 dark:hover:bg-white"
                          >
                            Aplicar
                          </button>
                        </div>
                        {tieneDobleTurno(bulk) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-6">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">2°</span>
                            <input
                              type="time"
                              value={bulk.hora_entrada_2}
                              onChange={(e) => setBulk((b) => ({ ...b, hora_entrada_2: e.target.value }))}
                              className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                            />
                            <span className="text-zinc-400">→</span>
                            <input
                              type="time"
                              value={bulk.hora_salida_2}
                              onChange={(e) => setBulk((b) => ({ ...b, hora_salida_2: e.target.value }))}
                              className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                            />
                          </div>
                        )}
                        <p className="mt-1.5 text-[10px] text-zinc-400">
                          “Aplicar” pisa el horario de todos los que trabajan este feriado, incluido el 2° turno.
                        </p>
                      </div>
                    )}

                    <p className="mb-2 text-xs font-bold text-zinc-400">¿Quiénes trabajan este feriado?</p>
                    <div className="space-y-1">
                      {empleados.map((emp) => {
                        const horario = feriado.trabajadores.get(emp.id);
                        const trabaja = !!horario;
                        const key = `${feriado.id}-${emp.id}`;
                        const nombre = [emp.nombre, emp.apellido].filter(Boolean).join(' ');
                        return (
                          <div
                            key={emp.id}
                            className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                              trabaja
                                ? 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20'
                                : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800'
                            }`}
                          >
                            <div className="flex flex-1 items-center gap-2">
                              {canManage ? (
                                toggling === key ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                                ) : (
                                  <label className="flex cursor-pointer items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={trabaja}
                                      onChange={() => toggleTrabajador(feriado, emp.id)}
                                      className="h-3.5 w-3.5 accent-[#c77a1f]"
                                    />
                                  </label>
                                )
                              ) : null}
                              <span className={trabaja ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-zinc-600 dark:text-zinc-300'}>
                                {nombre}
                              </span>
                            </div>
                            {trabaja && horario && (
                              canManage ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="time"
                                    value={horario.hora_entrada}
                                    onChange={(e) => actualizarHorario(feriado.id, emp.id, { hora_entrada: e.target.value })}
                                    className="h-8 rounded-lg border border-amber-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-amber-800 dark:bg-zinc-800 dark:text-zinc-100"
                                  />
                                  <span className="text-zinc-400">→</span>
                                  <input
                                    type="time"
                                    value={horario.hora_salida}
                                    onChange={(e) => actualizarHorario(feriado.id, emp.id, { hora_salida: e.target.value })}
                                    className="h-8 rounded-lg border border-amber-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-amber-800 dark:bg-zinc-800 dark:text-zinc-100"
                                  />
                                  {tieneDobleTurno(horario) && (
                                    <>
                                      <span className="pl-1 text-[10px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">2°</span>
                                      <input
                                        type="time"
                                        value={horario.hora_entrada_2}
                                        onChange={(e) => actualizarHorario(feriado.id, emp.id, { hora_entrada_2: e.target.value })}
                                        className="h-8 rounded-lg border border-amber-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-amber-800 dark:bg-zinc-800 dark:text-zinc-100"
                                      />
                                      <span className="text-zinc-400">→</span>
                                      <input
                                        type="time"
                                        value={horario.hora_salida_2}
                                        onChange={(e) => actualizarHorario(feriado.id, emp.id, { hora_salida_2: e.target.value })}
                                        className="h-8 rounded-lg border border-amber-200 bg-white px-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-amber-800 dark:bg-zinc-800 dark:text-zinc-100"
                                      />
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      actualizarHorario(
                                        feriado.id,
                                        emp.id,
                                        tieneDobleTurno(horario)
                                          ? { hora_entrada_2: '', hora_salida_2: '' }
                                          : { hora_entrada_2: '16:00', hora_salida_2: '20:00' },
                                      )
                                    }
                                    title={tieneDobleTurno(horario) ? 'Quitar el segundo turno' : 'Agregar un segundo turno'}
                                    className={`rounded-lg px-2 py-1.5 text-[10px] font-bold transition ${
                                      tieneDobleTurno(horario)
                                        ? 'bg-[#c77a1f]/15 text-[#c77a1f] hover:bg-[#c77a1f]/25 dark:bg-[#c77a1f]/25 dark:text-[#e8a25c]'
                                        : 'bg-white/70 text-amber-700 hover:bg-white dark:bg-zinc-800 dark:text-amber-300'
                                    }`}
                                  >
                                    {tieneDobleTurno(horario) ? '− 2°' : '+ 2° turno'}
                                  </button>
                                </div>
                              ) : (
                                <span className="font-mono text-xs text-amber-700 dark:text-amber-300">
                                  {horario.hora_entrada} → {horario.hora_salida}
                                  {tieneDobleTurno(horario) && ` · ${horario.hora_entrada_2} → ${horario.hora_salida_2}`}
                                </span>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal agregar */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-md border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Agregar feriado</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={agregarFeriado} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-400">Fecha</label>
                <input
                  type="date"
                  required
                  value={nuevaFecha}
                  onChange={(e) => setNuevaFecha(e.target.value)}
                  className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-zinc-400">Descripción</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Día del Trabajador"
                  value={nuevaDesc}
                  onChange={(e) => setNuevaDesc(e.target.value)}
                  className="h-10 w-full rounded-xl border-2 border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setModalOpen(false)} className="flex-1 rounded-xl border-2 border-zinc-200 py-2.5 text-sm font-bold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300">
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
