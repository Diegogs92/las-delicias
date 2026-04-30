'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Clock, Factory, HeartPulse, Home, Loader2, MapPin, Pencil, Printer, ShieldAlert, Trash2, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { etiquetaEstado, etiquetaTurno, TZ } from '@/lib/fichaje/turnos';
import EmployeeProfilePanel from '@/app/empleados/components/EmployeeProfilePanel';
import ModalPortal from '@/components/ModalPortal';
import type {
  EmpleadoAusencia,
  EmpleadoFichaje,
  FichajeEstado,
  FichajeTurno,
  JustificacionAusencia,
  Sucursal,
} from '@/types/database';

type EmpleadoBase = { id: string; nombre: string; apellido: string | null; legajo?: string | null; lugar_trabajo?: string | null; foto_url?: string | null };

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

  // Horario habitual por empleado (empleados_turnos_base)
  type HorarioBase = { hora_entrada: string; hora_salida: string };
  const [turnosBase, setTurnosBase] = useState<Record<string, HorarioBase>>({});
  const [guardandoBaseId, setGuardandoBaseId] = useState<string | null>(null);
  const [editandoHorarioId, setEditandoHorarioId] = useState<string | null>(null);
  const [horarioEdit, setHorarioEdit] = useState({ entrada: '08:00', salida: '16:00' });

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) router.replace('/');
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!autorizado) return;
    (supabase as any).from('empleados_turnos_base').select('empleado_id, hora_entrada, hora_salida')
      .then(({ data }: { data: { empleado_id: string; hora_entrada: string; hora_salida: string }[] | null }) => {
        if (!data) return;
        const m: Record<string, { hora_entrada: string; hora_salida: string }> = {};
        for (const r of data) m[r.empleado_id] = { hora_entrada: r.hora_entrada, hora_salida: r.hora_salida };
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

  const cargarDatos = useCallback(async (silent = false) => {
    if (!autorizado) return;
    if (!silent) setCargando(true);
    setError(null);

    const [
      { data: empData },
      { data: fichajesData, error: fichajesErr },
      { data: feriadoData },
      { data: vacData },
      { data: ausenciasData },
    ] = await Promise.all([
      supabase.from('empleados').select('id, nombre, apellido, legajo, lugar_trabajo, foto_url').order('nombre'),
      supabase.from('empleados_fichajes')
        .select('id, empleado_id, sucursal_id, fecha, turno, estado, hora_entrada, hora_salida, distancia_entrada_m, distancia_salida_m, motivo_salida_temprana, empleado:empleados(nombre, apellido, usuario), sucursal:sucursales(codigo, nombre)')
        .eq('fecha', fecha)
        .order('hora_entrada', { ascending: true }),
      (supabase as any).from('feriados').select('id, descripcion').eq('fecha', fecha).maybeSingle(),
      (supabase as any).from('empleados_vacaciones').select('empleado_id')
        .lte('fecha_inicio', fecha).gte('fecha_fin', fecha),
      (supabase as any).from('empleados_ausencias').select('*').eq('fecha', fecha),
    ]);

    if (fichajesErr) { setError(fichajesErr.message); setCargando(false); return; }

    let feriadoEmpleadosSet = new Set<string>();
    if (feriadoData) {
      setFeriadoNombre(feriadoData.descripcion);
      const { data: fe } = await (supabase as any)
        .from('feriados_empleados').select('empleado_id').eq('feriado_id', feriadoData.id);
      feriadoEmpleadosSet = new Set((fe || []).map((x: any) => x.empleado_id as string));
    } else {
      setFeriadoNombre(null);
    }

    const fichajesMap = new Map<string, FichajeConRel[]>();
    for (const f of (fichajesData as FichajeConRel[]) || []) {
      const arr = fichajesMap.get(f.empleado_id) || [];
      arr.push(f);
      fichajesMap.set(f.empleado_id, arr);
    }
    const vacSet = new Set<string>((vacData || []).map((v: any) => v.empleado_id as string));
    const ausenciasMap = new Map<string, EmpleadoAusencia>();
    for (const a of (ausenciasData || []) as EmpleadoAusencia[]) ausenciasMap.set(a.empleado_id, a);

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
  }, [autorizado, fecha]);

  useEffect(() => {
    cargarDatos(false);
  }, [cargarDatos]);

  // Refresh automático: realtime de fichajes/ausencias del día + polling cada 30s como fallback.
  useEffect(() => {
    if (!autorizado) return;

    const channel = supabase
      .channel(`asistencias-${fecha}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'empleados_fichajes', filter: `fecha=eq.${fecha}` }, () => cargarDatos(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'empleados_ausencias', filter: `fecha=eq.${fecha}` }, () => cargarDatos(true))
      .subscribe();

    const interval = setInterval(() => cargarDatos(true), 30000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [autorizado, fecha, cargarDatos]);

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

  const guardarHorario = async (empleadoId: string, entrada: string, salida: string) => {
    setGuardandoBaseId(empleadoId);
    await (supabase as any).from('empleados_turnos_base')
      .upsert({ empleado_id: empleadoId, hora_entrada: entrada, hora_salida: salida }, { onConflict: 'empleado_id' });
    setTurnosBase((prev) => ({ ...prev, [empleadoId]: { hora_entrada: entrada, hora_salida: salida } }));
    setEditandoHorarioId(null);
    setGuardandoBaseId(null);
  };

  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'presentes' | 'ausentes'>('todos');
  const [empleadoModal, setEmpleadoModal] = useState<EmpleadoBase | null>(null);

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

  const filasFiltradas = useMemo(() => {
    if (filtroEstado === 'presentes') return filas.filter((f) => f.status === 'fichado');
    if (filtroEstado === 'ausentes') return filas.filter((f) => f.status !== 'fichado');
    return filas;
  }, [filas, filtroEstado]);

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
    <>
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

      {/* Filtros */}
      <div className="flex items-center gap-2">
        {(['todos', 'presentes', 'ausentes'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFiltroEstado(f)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              filtroEstado === f
                ? f === 'presentes'
                  ? 'bg-emerald-500 text-white'
                  : f === 'ausentes'
                  ? 'bg-red-500 text-white'
                  : 'bg-[#c77a1f] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {f === 'todos' ? `Todos (${filas.length})` : f === 'presentes' ? `Presentes (${resumen.ficharon})` : `Ausentes (${filas.length - resumen.ficharon})`}
          </button>
        ))}
      </div>

      {/* Tabla principal */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {cargando ? (
          <div className="flex items-center justify-center py-12 text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cargando fichajes…
          </div>
        ) : filasFiltradas.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">Sin registros para este filtro.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-500">
                <th className="px-4 py-3 text-left">Empleado</th>
                <th className="px-4 py-3 text-left">Puesto</th>
                <th className="px-4 py-3 text-left">Turno habitual</th>
                <th className="px-4 py-3 text-left">Estado</th>
                <th className="px-4 py-3 text-left">Entrada → Salida</th>
                <th className="px-4 py-3 text-left">Distancia</th>
                <th className="px-4 py-3 text-left">Justificación</th>
                {isDeveloper && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filasFiltradas.map(({ emp, status, fichajes, ausencia }) => {
                const fichajePrincipal = fichajes.find((f) => f.hora_entrada) ?? fichajes[0];
                const horario = turnosBase[emp.id];

                // Fondo y acento por estado
                const rowBg =
                  status === 'fichado'
                    ? fichajePrincipal?.estado === 'tarde'
                      ? 'bg-yellow-50 dark:bg-yellow-900/10'
                      : 'bg-emerald-50 dark:bg-emerald-900/10'
                    : status === 'ausente'
                    ? 'bg-red-50 dark:bg-red-900/10'
                    : status === 'vacaciones'
                    ? 'bg-sky-50 dark:bg-sky-900/10'
                    : 'bg-violet-50 dark:bg-violet-900/10';

                const avatarRing =
                  status === 'fichado'
                    ? fichajePrincipal?.estado === 'tarde'
                      ? 'ring-2 ring-yellow-400'
                      : 'ring-2 ring-emerald-400'
                    : status === 'ausente'
                    ? 'ring-2 ring-red-400'
                    : status === 'vacaciones'
                    ? 'ring-2 ring-sky-400'
                    : 'ring-2 ring-violet-400';

                return (
                  <tr key={emp.id} className={`transition-colors ${rowBg}`}>
                    {/* Empleado */}
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setEmpleadoModal(emp)}
                        className="flex items-center gap-3 text-left hover:opacity-80 transition-opacity"
                        title="Ver ficha del empleado"
                      >
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300 ${avatarRing}`}>
                          {emp.foto_url ? (
                            <img src={emp.foto_url} alt="" className="h-full w-full rounded-full object-cover" />
                          ) : (
                            iniciales(emp.nombre, emp.apellido)
                          )}
                        </div>
                        <span className="font-semibold text-slate-800 hover:text-primary dark:text-slate-100 dark:hover:text-primary transition-colors">
                          {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
                        </span>
                      </button>
                    </td>

                    {/* Puesto */}
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {emp.lugar_trabajo || <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </span>
                    </td>

                    {/* Turno habitual — editable */}
                    <td className="px-4 py-3">
                      {autorizado && editandoHorarioId === emp.id ? (
                        <div className="flex items-center gap-1">
                          <input type="time" value={horarioEdit.entrada} onChange={(e) => setHorarioEdit((h) => ({ ...h, entrada: e.target.value }))} className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200" />
                          <span className="text-xs text-slate-400">–</span>
                          <input type="time" value={horarioEdit.salida} onChange={(e) => setHorarioEdit((h) => ({ ...h, salida: e.target.value }))} className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200" />
                          <button type="button" disabled={guardandoBaseId === emp.id} onClick={() => guardarHorario(emp.id, horarioEdit.entrada, horarioEdit.salida)} className="rounded bg-[#c77a1f] px-2 py-0.5 text-xs font-semibold text-white hover:bg-[#b06a16] disabled:opacity-50">
                            {guardandoBaseId === emp.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'OK'}
                          </button>
                          <button type="button" onClick={() => setEditandoHorarioId(null)} className="rounded px-1.5 py-0.5 text-xs text-slate-400 hover:text-slate-600">✕</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                            {horario ? `${horario.hora_entrada.slice(0, 5)} – ${horario.hora_salida.slice(0, 5)}` : <span className="text-slate-300 dark:text-slate-600">—</span>}
                          </span>
                          {autorizado && (
                            <button type="button" onClick={() => { setHorarioEdit({ entrada: horario?.hora_entrada.slice(0, 5) ?? '08:00', salida: horario?.hora_salida.slice(0, 5) ?? '16:00' }); setEditandoHorarioId(emp.id); }} className="rounded p-0.5 text-slate-300 hover:text-[#c77a1f] dark:text-slate-600" title="Editar horario">
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Estado */}
                    <td className="px-4 py-3">
                      {status === 'fichado' && fichajePrincipal && (
                        <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${colorEstado(fichajePrincipal.estado as FichajeEstado)}`}>
                          {etiquetaEstado(fichajePrincipal.estado as FichajeEstado)}
                        </span>
                      )}
                      {status === 'vacaciones' && <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">Vacaciones</span>}
                      {status === 'feriado_libre' && <span className="inline-flex items-center rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">Feriado libre</span>}
                      {status === 'ausente' && <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/40 dark:text-red-300">Ausente</span>}
                    </td>

                    {/* Entrada → Salida unificadas */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {formatearHora(fichajePrincipal?.hora_entrada)}
                        </span>
                        {fichajePrincipal?.hora_salida && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">→</span>
                            <span className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-200">
                              {formatearHora(fichajePrincipal.hora_salida)}
                            </span>
                            {fichajePrincipal.motivo_salida_temprana === 'enfermedad' && (
                              <span title="Retiro por enfermedad" className="inline-flex cursor-default rounded-full p-1 bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300">
                                <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                            )}
                            {fichajePrincipal.motivo_salida_temprana === 'particular' && (
                              <span title="Retiro por razones particulares" className="inline-flex cursor-default rounded-full p-1 bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300">
                                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                            )}
                            {fichajePrincipal.motivo_salida_temprana === 'fin_produccion' && (
                              <span title="Fin de producción" className="inline-flex cursor-default rounded-full p-1 bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300">
                                <Factory className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>

                    {/* Distancia */}
                    <td className="px-4 py-3">
                      {fichajePrincipal?.distancia_entrada_m != null ? (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                          <MapPin className="h-3 w-3" />
                          {Math.round(Number(fichajePrincipal.distancia_entrada_m))}m
                        </span>
                      ) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                    </td>

                    {/* Justificación */}
                    <td className="px-4 py-3">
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
                      ) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                    </td>

                    {/* Acciones developer */}
                    {isDeveloper && (
                      <td className="px-4 py-3 text-right">
                        {fichajePrincipal && (
                          <button
                            type="button"
                            onClick={() => eliminarFichaje(fichajePrincipal.id)}
                            disabled={eliminandoId === fichajePrincipal.id}
                            className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500 disabled:opacity-40 dark:text-slate-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            title="Eliminar fichaje"
                          >
                            {eliminandoId === fichajePrincipal.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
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

    {/* Modal ficha empleado */}
    {empleadoModal && (
      <ModalPortal>
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6"
          onClick={() => setEmpleadoModal(null)}
        >
          <div
            className="h-[90vh] w-full max-w-[92vw] xl:max-w-[1500px] max-h-[90vh] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <EmployeeProfilePanel
              empleado={empleadoModal}
              onClose={() => setEmpleadoModal(null)}
            />
          </div>
        </div>
      </ModalPortal>
    )}
    </>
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
