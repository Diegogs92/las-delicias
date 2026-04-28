'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, ChevronDown, Clock, Loader2, MapPin, Printer, ShieldAlert, Sunset, SunMedium, Trash2, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { etiquetaEstado, etiquetaTurno, TZ } from '@/lib/fichaje/turnos';
import type {
  EmpleadoAusencia,
  EmpleadoFichaje,
  FichajeEstado,
  FichajeTurno,
  JustificacionAusencia,
  Sucursal,
} from '@/types/database';

type EmpleadoBase = { id: string; nombre: string; apellido: string | null };

type FichajeConRel = EmpleadoFichaje & {
  empleado?: { nombre: string | null; apellido: string | null; usuario: string | null } | null;
  sucursal?: { codigo: string; nombre: string } | null;
};

type EstadoEmpleado = 'fichado' | 'vacaciones' | 'feriado_libre' | 'ausente';

type FilaEmpleado = {
  emp: EmpleadoBase;
  status: EstadoEmpleado;
  fichajes: FichajeConRel[];
  ausencia?: EmpleadoAusencia;
};

function hoyIsoLocal(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function formatearHora(iso?: string | null) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}

function colorEstado(estado: FichajeEstado) {
  if (estado === 'puntual') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
  if (estado === 'tarde') return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300';
  return 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
}

function iniciales(nombre: string, apellido: string | null) {
  return `${nombre[0] ?? ''}${apellido?.[0] ?? ''}`.toUpperCase();
}

export default function AsistenciasPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, isAdmin, isDeveloper } = useAuth();
  const autorizado = isAdmin || isDeveloper;

  const [fecha, setFecha] = useState<string>(hoyIsoLocal());
  const [filas, setFilas] = useState<FilaEmpleado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feriadoNombre, setFeriadoNombre] = useState<string | null>(null);

  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  // Overrides para la fecha seleccionada (empleados_turnos)
  const [turnosAsignados, setTurnosAsignados] = useState<Record<string, FichajeTurno>>({});
  const [guardandoTurnoId, setGuardandoTurnoId] = useState<string | null>(null);

  // Configuración base persistente (empleados_turnos_base)
  const [turnosBase, setTurnosBase] = useState<Record<string, FichajeTurno>>({});
  const [guardandoBaseId, setGuardandoBaseId] = useState<string | null>(null);
  const [editandoBase, setEditandoBase] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) router.replace('/');
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!autorizado) return;
    (supabase as any).from('empleados_turnos_base').select('empleado_id, turno')
      .then(({ data }: { data: { empleado_id: string; turno: string }[] | null }) => {
        if (!data) return;
        const m: Record<string, FichajeTurno> = {};
        for (const r of data) m[r.empleado_id] = r.turno as FichajeTurno;
        setTurnosBase(m);
      });
  }, [autorizado]);

  useEffect(() => {
    if (!isDeveloper) return;
    supabase
      .from('sucursales')
      .select('id, codigo, nombre, activo, geo_habilitado, qr_token, radio_metros, latitud, longitud, created_at, updated_at')
      .eq('activo', true)
      .order('nombre')
      .then(({ data }) => { if (data) setSucursales(data as unknown as Sucursal[]); });
  }, [isDeveloper]);

  const toggleGeo = async (s: Sucursal) => {
    setTogglingId(s.id);
    const res = await fetch('/api/fichaje/sucursales', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sucursal_id: s.id, geo_habilitado: !s.geo_habilitado }),
    });
    if (res.ok) setSucursales((prev) => prev.map((x) => x.id === s.id ? { ...x, geo_habilitado: !x.geo_habilitado } : x));
    setTogglingId(null);
  };

  useEffect(() => {
    if (!autorizado) return;
    let cancelado = false;
    setCargando(true);
    setError(null);

    (async () => {
      const [
        { data: empData },
        { data: fichajesData, error: fichajesErr },
        { data: feriadoData },
        { data: vacData },
        { data: ausenciasData },
        { data: turnosData },
      ] = await Promise.all([
        supabase.from('empleados').select('id, nombre, apellido')
          .not('rol', 'eq', 'developer').order('nombre'),
        supabase.from('empleados_fichajes')
          .select('id, empleado_id, sucursal_id, fecha, turno, estado, hora_entrada, hora_salida, distancia_entrada_m, distancia_salida_m, empleado:empleados(nombre, apellido, usuario), sucursal:sucursales(codigo, nombre)')
          .eq('fecha', fecha)
          .order('hora_entrada', { ascending: true }),
        (supabase as any).from('feriados').select('id, descripcion').eq('fecha', fecha).maybeSingle(),
        (supabase as any).from('empleados_vacaciones').select('empleado_id')
          .lte('fecha_inicio', fecha).gte('fecha_fin', fecha),
        (supabase as any).from('empleados_ausencias').select('*').eq('fecha', fecha),
        (supabase as any).from('empleados_turnos').select('empleado_id, turno').eq('fecha', fecha),
      ]);

      if (cancelado) return;
      if (fichajesErr) { setError(fichajesErr.message); setCargando(false); return; }

      // Quiénes trabajan el feriado (si hay uno)
      let feriadoEmpleadosSet = new Set<string>();
      if (feriadoData) {
        setFeriadoNombre(feriadoData.descripcion);
        const { data: fe } = await (supabase as any)
          .from('feriados_empleados').select('empleado_id').eq('feriado_id', feriadoData.id);
        feriadoEmpleadosSet = new Set((fe || []).map((x: any) => x.empleado_id as string));
      } else {
        setFeriadoNombre(null);
      }

      if (cancelado) return;

      // Mapas para lookup O(1)
      const fichajesMap = new Map<string, FichajeConRel[]>();
      for (const f of (fichajesData as FichajeConRel[]) || []) {
        const arr = fichajesMap.get(f.empleado_id) || [];
        arr.push(f);
        fichajesMap.set(f.empleado_id, arr);
      }
      const vacSet = new Set<string>((vacData || []).map((v: any) => v.empleado_id as string));
      const ausenciasMap = new Map<string, EmpleadoAusencia>();
      for (const a of (ausenciasData || []) as EmpleadoAusencia[]) ausenciasMap.set(a.empleado_id, a);

      const turnosMap: Record<string, FichajeTurno> = {};
      for (const t of (turnosData || []) as { empleado_id: string; turno: string }[])
        turnosMap[t.empleado_id] = t.turno as FichajeTurno;
      if (!cancelado) setTurnosAsignados(turnosMap);

      // Estado por empleado
      const nuevasFilas: FilaEmpleado[] = (empData || []).map((emp) => {
        const empFichajes = fichajesMap.get(emp.id) || [];
        const fichado = empFichajes.some((f) => f.hora_entrada);
        const esFeriado = feriadoData !== null;
        const trabajaFeriado = feriadoEmpleadosSet.has(emp.id);

        let status: EstadoEmpleado;
        if (fichado) status = 'fichado';
        else if (vacSet.has(emp.id)) status = 'vacaciones';
        else if (esFeriado && !trabajaFeriado) status = 'feriado_libre';
        else status = 'ausente';

        return { emp, status, fichajes: empFichajes, ausencia: ausenciasMap.get(emp.id) };
      });

      setFilas(nuevasFilas);
      setCargando(false);
    })();

    return () => { cancelado = true; };
  }, [fecha, autorizado]);

  const handleJustificacion = async (empleadoId: string, valor: JustificacionAusencia) => {
    await (supabase as any).from('empleados_ausencias').upsert(
      { empleado_id: empleadoId, fecha, justificacion: valor },
      { onConflict: 'empleado_id,fecha' },
    );
    setFilas((prev) =>
      prev.map((f) =>
        f.emp.id !== empleadoId ? f : {
          ...f,
          ausencia: f.ausencia
            ? { ...f.ausencia, justificacion: valor }
            : { id: '', empleado_id: empleadoId, fecha, justificacion: valor, created_at: '', updated_at: '' },
        },
      ),
    );
  };

  const eliminarFichaje = async (fichajeId: string) => {
    if (!confirm('¿Eliminar este registro de fichaje?')) return;
    setEliminandoId(fichajeId);
    await supabase.from('empleados_fichajes').delete().eq('id', fichajeId);
    setFilas((prev) =>
      prev.map((f) => {
        const nuevos = f.fichajes.filter((x) => x.id !== fichajeId);
        if (nuevos.length === f.fichajes.length) return f;
        return { ...f, fichajes: nuevos, status: nuevos.some((x) => x.hora_entrada) ? 'fichado' : 'ausente' };
      }),
    );
    setEliminandoId(null);
  };

  // Excepción para el día seleccionado. Si el turno pedido == base, borra el override (redundante).
  const guardarTurno = async (empleadoId: string, nuevoTurno: FichajeTurno | null) => {
    setGuardandoTurnoId(empleadoId);
    await (supabase as any).from('empleados_turnos').delete()
      .eq('empleado_id', empleadoId).eq('fecha', fecha);
    const esMismoQueBase = nuevoTurno !== null && turnosBase[empleadoId] === nuevoTurno;
    if (nuevoTurno !== null && !esMismoQueBase) {
      await (supabase as any).from('empleados_turnos').insert({ empleado_id: empleadoId, fecha, turno: nuevoTurno });
      setTurnosAsignados((prev) => ({ ...prev, [empleadoId]: nuevoTurno }));
    } else {
      setTurnosAsignados((prev) => { const n = { ...prev }; delete n[empleadoId]; return n; });
    }
    setGuardandoTurnoId(null);
  };

  // Guarda / actualiza la configuración base permanente del empleado.
  const guardarTurnoBase = async (empleadoId: string, nuevoTurno: FichajeTurno | null) => {
    setGuardandoBaseId(empleadoId);
    if (nuevoTurno === null) {
      await (supabase as any).from('empleados_turnos_base').delete().eq('empleado_id', empleadoId);
      setTurnosBase((prev) => { const n = { ...prev }; delete n[empleadoId]; return n; });
    } else {
      await (supabase as any).from('empleados_turnos_base')
        .upsert({ empleado_id: empleadoId, turno: nuevoTurno }, { onConflict: 'empleado_id' });
      setTurnosBase((prev) => ({ ...prev, [empleadoId]: nuevoTurno }));
    }
    setGuardandoBaseId(null);
  };

  const resumen = useMemo(() => {
    let ficharon = 0, ausentes = 0, vacaciones = 0, feriadoLibre = 0;
    for (const f of filas) {
      if (f.status === 'fichado') ficharon++;
      else if (f.status === 'ausente') ausentes++;
      else if (f.status === 'vacaciones') vacaciones++;
      else feriadoLibre++;
    }
    return { ficharon, ausentes, vacaciones, feriadoLibre };
  }, [filas]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Cargando…
      </div>
    );
  }

  if (!autorizado) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-red-300 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
        <ShieldAlert className="mb-2 h-5 w-5" />
        No tenés permisos para ver esta página.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <Clock className="h-6 w-6 text-[#c77a1f]" />
            Fichajes
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Asistencias registradas vía QR — todos los empleados activos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <Link
            href="/asistencias/feriados"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Calendar className="h-4 w-4" />
            Feriados
          </Link>
          <Link
            href="/asistencias/qr"
            className="inline-flex items-center gap-2 rounded-lg bg-[#c77a1f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b06a16]"
          >
            <Printer className="h-4 w-4" />
            Imprimir QR
          </Link>
        </div>
      </div>

      {/* Banner feriado */}
      {feriadoNombre && (
        <div className="flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 dark:border-violet-800 dark:bg-violet-950/40">
          <Calendar className="h-5 w-5 shrink-0 text-violet-500" />
          <div>
            <p className="text-sm font-bold text-violet-800 dark:text-violet-300">Feriado nacional — {feriadoNombre}</p>
            <p className="text-xs text-violet-600 dark:text-violet-400">
              Los empleados no marcados para trabajar tienen el día libre.
            </p>
          </div>
        </div>
      )}

      {/* Resumen */}
      <div className="grid gap-3 sm:grid-cols-4">
        <TarjetaResumen label="Ficharon" valor={resumen.ficharon} color="emerald" icon={<Users className="h-4 w-4" />} />
        <TarjetaResumen label="Ausentes" valor={resumen.ausentes} color="red" />
        <TarjetaResumen label="Vacaciones" valor={resumen.vacaciones} color="sky" />
        <TarjetaResumen label="Feriado libre" valor={resumen.feriadoLibre} color="violet" />
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Panel geo — solo developer */}
      {isDeveloper && sucursales.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Restricción geolocalización</h2>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Cuando está desactivada, cualquier ubicación puede fichar (solo para pruebas).
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sucursales.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{s.nombre}</p>
                  <p className="text-xs text-slate-400">Código {s.codigo} · Radio {s.radio_metros}m</p>
                </div>
                <button
                  type="button"
                  disabled={togglingId === s.id}
                  onClick={() => toggleGeo(s)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                    s.geo_habilitado ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${s.geo_habilitado ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Turnos — admin + developer */}
      {autorizado && filas.length > 0 && (
        <div className="space-y-2">

          {/* Rotación habitual (base) */}
          <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setEditandoBase((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left"
            >
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  <Clock className="h-4 w-4 text-[#c77a1f]" />
                  Rotación habitual
                </h2>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Configuración base que aplica a todos los días salvo excepciones.
                </p>
              </div>
              <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${editandoBase ? 'rotate-180' : ''}`} />
            </button>

            {editandoBase && (
              <div className="border-t border-slate-200 dark:border-slate-700">
                <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0 dark:divide-slate-800">
                  {(['manana', 'tarde'] as FichajeTurno[]).map((turno) => {
                    const asignadosBase = filas.filter((f) => turnosBase[f.emp.id] === turno);
                    const sinBase = filas.filter((f) => !turnosBase[f.emp.id]);
                    return (
                      <div key={turno} className="p-4">
                        <div className="mb-3 flex items-center gap-2">
                          {turno === 'manana'
                            ? <SunMedium className="h-4 w-4 text-amber-500" />
                            : <Sunset className="h-4 w-4 text-indigo-500" />}
                          <span className={`text-sm font-semibold ${turno === 'manana' ? 'text-amber-600 dark:text-amber-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                            {turno === 'manana' ? 'Mañana' : 'Tarde'}
                          </span>
                          <span className="ml-auto text-xs text-slate-400">{turno === 'manana' ? '06:00–13:00' : '13:00–20:00'}</span>
                        </div>
                        <div className="space-y-1">
                          {asignadosBase.map(({ emp }) => (
                            <div key={emp.id} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                              <div className="flex items-center gap-2">
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#c77a1f]/10 text-[10px] font-bold text-[#c77a1f]">
                                  {iniciales(emp.nombre, emp.apellido)}
                                </div>
                                <span className="text-sm text-slate-700 dark:text-slate-200">
                                  {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={guardandoBaseId === emp.id}
                                onClick={() => guardarTurnoBase(emp.id, null)}
                                className="rounded px-2 py-0.5 text-xs text-slate-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-40 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                title="Quitar de la rotación habitual"
                              >
                                {guardandoBaseId === emp.id ? <Loader2 className="h-3 w-3 animate-spin" /> : '×'}
                              </button>
                            </div>
                          ))}
                          {asignadosBase.length === 0 && (
                            <p className="py-1 text-xs text-slate-400">Sin empleados asignados.</p>
                          )}
                          {sinBase.length > 0 && (
                            <div className="mt-2 border-t border-dashed border-slate-200 pt-2 dark:border-slate-700">
                              <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-400">Agregar</p>
                              <div className="flex flex-wrap gap-1">
                                {sinBase.map(({ emp }) => (
                                  <button
                                    key={emp.id}
                                    type="button"
                                    disabled={guardandoBaseId === emp.id}
                                    onClick={() => guardarTurnoBase(emp.id, turno)}
                                    className={`rounded-full border px-2 py-0.5 text-xs font-medium transition disabled:opacity-40 ${
                                      turno === 'manana'
                                        ? 'border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-400 dark:hover:bg-amber-950/40'
                                        : 'border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-400 dark:hover:bg-indigo-950/40'
                                    }`}
                                  >
                                    {guardandoBaseId === emp.id ? '…' : `+ ${[emp.nombre, emp.apellido].filter(Boolean).join(' ')}`}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Turnos del día — muestra efectivos (base + excepciones) */}
          <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-700">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <Clock className="h-4 w-4 text-[#c77a1f]" />
                Turnos del día
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Basado en la rotación habitual. Las excepciones aplican solo a esta fecha.
              </p>
            </div>
            <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0 dark:divide-slate-800">
              {(['manana', 'tarde'] as FichajeTurno[]).map((turno) => {
                const efectivos = filas.filter((f) => (turnosAsignados[f.emp.id] ?? turnosBase[f.emp.id]) === turno);
                const otroTurno: FichajeTurno = turno === 'manana' ? 'tarde' : 'manana';
                // Empleados en el turno opuesto o sin turno efectivo (pueden moverse aquí como excepción)
                const movibles = filas.filter((f) => {
                  const ef = turnosAsignados[f.emp.id] ?? turnosBase[f.emp.id];
                  return ef === otroTurno || ef === undefined;
                });
                return (
                  <div key={turno} className="p-4">
                    <div className="mb-3 flex items-center gap-2">
                      {turno === 'manana'
                        ? <SunMedium className="h-4 w-4 text-amber-500" />
                        : <Sunset className="h-4 w-4 text-indigo-500" />}
                      <span className={`text-sm font-semibold ${turno === 'manana' ? 'text-amber-600 dark:text-amber-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                        {turno === 'manana' ? 'Mañana' : 'Tarde'}
                      </span>
                      <span className="ml-auto text-xs text-slate-400">{turno === 'manana' ? '06:00–13:00' : '13:00–20:00'}</span>
                    </div>
                    <div className="space-y-1">
                      {efectivos.map(({ emp }) => {
                        const esExcepcion = turnosAsignados[emp.id] !== undefined && turnosAsignados[emp.id] !== turnosBase[emp.id];
                        return (
                          <div key={emp.id} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <div className="flex items-center gap-2">
                              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#c77a1f]/10 text-[10px] font-bold text-[#c77a1f]">
                                {iniciales(emp.nombre, emp.apellido)}
                              </div>
                              <span className="text-sm text-slate-700 dark:text-slate-200">
                                {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
                              </span>
                              {esExcepcion && (
                                <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-600 dark:bg-orange-900/40 dark:text-orange-400">
                                  excepción
                                </span>
                              )}
                            </div>
                            {esExcepcion && (
                              <button
                                type="button"
                                disabled={guardandoTurnoId === emp.id}
                                onClick={() => guardarTurno(emp.id, null)}
                                className="rounded px-2 py-0.5 text-xs text-slate-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-40 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                title="Revertir a rotación habitual"
                              >
                                {guardandoTurnoId === emp.id ? <Loader2 className="h-3 w-3 animate-spin" /> : '×'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {efectivos.length === 0 && (
                        <p className="py-1 text-xs text-slate-400">Sin empleados.</p>
                      )}
                      {movibles.length > 0 && (
                        <div className="mt-2 border-t border-dashed border-slate-200 pt-2 dark:border-slate-700">
                          <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-400">Excepción — mover aquí hoy</p>
                          <div className="flex flex-wrap gap-1">
                            {movibles.map(({ emp }) => (
                              <button
                                key={emp.id}
                                type="button"
                                disabled={guardandoTurnoId === emp.id}
                                onClick={() => guardarTurno(emp.id, turno)}
                                className={`rounded-full border px-2 py-0.5 text-xs font-medium transition disabled:opacity-40 ${
                                  turno === 'manana'
                                    ? 'border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-400 dark:hover:bg-amber-950/40'
                                    : 'border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-400 dark:hover:bg-indigo-950/40'
                                }`}
                              >
                                {guardandoTurnoId === emp.id ? '…' : `+ ${[emp.nombre, emp.apellido].filter(Boolean).join(' ')}`}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* Tabla principal */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {cargando ? (
          <div className="flex items-center justify-center py-12 text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cargando fichajes…
          </div>
        ) : filas.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">Sin empleados registrados.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left">Empleado</th>
                <th className="px-3 py-2 text-left">Estado</th>
                <th className="px-3 py-2 text-left">Entrada</th>
                <th className="px-3 py-2 text-left">Salida</th>
                <th className="px-3 py-2 text-left">Turno</th>
                <th className="px-3 py-2 text-left">Distancia</th>
                <th className="px-3 py-2 text-left">Justificación</th>
                {isDeveloper && <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filas.map(({ emp, status, fichajes, ausencia }) => {
                const fichajePrincipal = fichajes.find((f) => f.hora_entrada) ?? fichajes[0];
                const turnoMostrado = turnosAsignados[emp.id] ?? (fichajePrincipal?.turno as FichajeTurno | undefined);
                return (
                  <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    {/* Empleado */}
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#c77a1f]/10 text-xs font-bold text-[#c77a1f]">
                          {iniciales(emp.nombre, emp.apellido)}
                        </div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
                        </span>
                      </div>
                    </td>

                    {/* Estado */}
                    <td className="px-3 py-2.5">
                      {status === 'fichado' && fichajePrincipal && (
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${colorEstado(fichajePrincipal.estado as FichajeEstado)}`}>
                          {etiquetaEstado(fichajePrincipal.estado as FichajeEstado)}
                        </span>
                      )}
                      {status === 'vacaciones' && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                          Vacaciones
                        </span>
                      )}
                      {status === 'feriado_libre' && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                          Feriado libre
                        </span>
                      )}
                      {status === 'ausente' && (
                        <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                          Ausente
                        </span>
                      )}
                    </td>

                    {/* Entrada */}
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                      {formatearHora(fichajePrincipal?.hora_entrada)}
                    </td>

                    {/* Salida */}
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                      {formatearHora(fichajePrincipal?.hora_salida)}
                    </td>

                    {/* Turno */}
                    <td className="px-3 py-2.5">
                      {turnoMostrado ? (
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                          turnoMostrado === 'manana'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                            : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                        }`}>
                          {turnoMostrado === 'manana'
                            ? <SunMedium className="h-3 w-3" />
                            : <Sunset className="h-3 w-3" />}
                          {etiquetaTurno(turnoMostrado)}
                        </span>
                      ) : <span className="text-slate-400">—</span>}
                    </td>

                    {/* Distancia */}
                    <td className="px-3 py-2.5 text-xs text-slate-500">
                      {fichajePrincipal?.distancia_entrada_m != null ? (
                        <>
                          <MapPin className="mr-0.5 inline h-3 w-3" />
                          {Math.round(Number(fichajePrincipal.distancia_entrada_m))}m
                        </>
                      ) : '—'}
                    </td>

                    {/* Justificación */}
                    <td className="px-3 py-2.5">
                      {status === 'ausente' ? (
                        <select
                          value={ausencia?.justificacion ?? 'sin_certificado'}
                          onChange={(e) => handleJustificacion(emp.id, e.target.value as JustificacionAusencia)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-[#c77a1f] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <option value="sin_certificado">Sin certificado</option>
                          <option value="con_certificado">Con certificado</option>
                          <option value="con_art">Con ART</option>
                        </select>
                      ) : '—'}
                    </td>

                    {/* Acciones developer */}
                    {isDeveloper && (
                      <td className="px-3 py-2.5 text-right">
                        {fichajePrincipal && (
                          <button
                            type="button"
                            onClick={() => eliminarFichaje(fichajePrincipal.id)}
                            disabled={eliminandoId === fichajePrincipal.id}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            title="Eliminar fichaje"
                          >
                            {eliminandoId === fichajePrincipal.id
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <Trash2 className="h-4 w-4" />}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

    </div>
  );
}

function TarjetaResumen({
  label, valor, color, icon,
}: {
  label: string; valor: number; color?: 'emerald' | 'red' | 'sky' | 'violet'; icon?: React.ReactNode;
}) {
  const accent =
    color === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' :
    color === 'red'     ? 'text-red-600 dark:text-red-400' :
    color === 'sky'     ? 'text-sky-600 dark:text-sky-400' :
    color === 'violet'  ? 'text-violet-600 dark:text-violet-400' :
    'text-slate-700 dark:text-slate-200';
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <p className={`mt-1 text-2xl font-bold ${accent}`}>{valor}</p>
    </div>
  );
}
