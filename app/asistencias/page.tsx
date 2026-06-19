'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Clock, Factory, HeartPulse, Home, Loader2, MapPin, Pencil, Printer, ShieldAlert, Trash2, Users, X } from 'lucide-react';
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

type EstadoEmpleado = 'fichado' | 'vacaciones' | 'feriado_libre' | 'ausente' | 'dia_libre';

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

type DiaTrabajaKey =
  | 'trabaja_lunes'
  | 'trabaja_martes'
  | 'trabaja_miercoles'
  | 'trabaja_jueves'
  | 'trabaja_viernes'
  | 'trabaja_sabado'
  | 'trabaja_domingo';

type HorarioBase = {
  hora_entrada_manana: string;
  hora_salida_manana: string;
  hora_entrada_tarde: string;
  hora_salida_tarde: string;
  turno_activo: 'manana' | 'tarde';
  trabaja_lunes: boolean;
  trabaja_martes: boolean;
  trabaja_miercoles: boolean;
  trabaja_jueves: boolean;
  trabaja_viernes: boolean;
  trabaja_sabado: boolean;
  trabaja_domingo: boolean;
  hora_entrada_domingo: string;
  hora_salida_domingo: string;
};

const HORARIO_DEFAULT: HorarioBase = {
  hora_entrada_manana: '06:00',
  hora_salida_manana: '13:00',
  hora_entrada_tarde: '14:00',
  hora_salida_tarde: '20:00',
  turno_activo: 'manana',
  trabaja_lunes: true,
  trabaja_martes: true,
  trabaja_miercoles: true,
  trabaja_jueves: true,
  trabaja_viernes: true,
  trabaja_sabado: true,
  trabaja_domingo: false,
  hora_entrada_domingo: '08:00',
  hora_salida_domingo: '13:00',
};

// Índice JS getDay() (0=domingo … 6=sábado) → columna correspondiente.
const TRABAJA_KEYS: DiaTrabajaKey[] = [
  'trabaja_domingo',
  'trabaja_lunes',
  'trabaja_martes',
  'trabaja_miercoles',
  'trabaja_jueves',
  'trabaja_viernes',
  'trabaja_sabado',
];

// Etiquetas de los chips de días en el modal (orden lunes→domingo).
const DIAS_SEMANA: { key: DiaTrabajaKey; label: string }[] = [
  { key: 'trabaja_lunes', label: 'Lun' },
  { key: 'trabaja_martes', label: 'Mar' },
  { key: 'trabaja_miercoles', label: 'Mié' },
  { key: 'trabaja_jueves', label: 'Jue' },
  { key: 'trabaja_viernes', label: 'Vie' },
  { key: 'trabaja_sabado', label: 'Sáb' },
  { key: 'trabaja_domingo', label: 'Dom' },
];

// Día de la semana (0=domingo … 6=sábado) de una fecha 'YYYY-MM-DD' local.
function diaSemanaIso(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

const hhmm = (t: string) => (t ?? '').slice(0, 5);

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
  const [turnosBase, setTurnosBase] = useState<Record<string, HorarioBase>>({});
  const [guardandoBaseId, setGuardandoBaseId] = useState<string | null>(null);
  const [editandoHorarioId, setEditandoHorarioId] = useState<string | null>(null);
  const [horarioEdit, setHorarioEdit] = useState<HorarioBase>(HORARIO_DEFAULT);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) router.replace('/');
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!autorizado) return;
    (supabase as any).from('empleados_turnos_base')
      .select('empleado_id, hora_entrada_manana, hora_salida_manana, hora_entrada_tarde, hora_salida_tarde, turno_activo, trabaja_lunes, trabaja_martes, trabaja_miercoles, trabaja_jueves, trabaja_viernes, trabaja_sabado, trabaja_domingo, hora_entrada_domingo, hora_salida_domingo')
      .then(({ data }: { data: any[] | null }) => {
        if (!data) return;
        const m: Record<string, HorarioBase> = {};
        for (const r of data) {
          m[r.empleado_id] = {
            hora_entrada_manana: r.hora_entrada_manana,
            hora_salida_manana: r.hora_salida_manana,
            hora_entrada_tarde: r.hora_entrada_tarde,
            hora_salida_tarde: r.hora_salida_tarde,
            turno_activo: r.turno_activo,
            trabaja_lunes: r.trabaja_lunes,
            trabaja_martes: r.trabaja_martes,
            trabaja_miercoles: r.trabaja_miercoles,
            trabaja_jueves: r.trabaja_jueves,
            trabaja_viernes: r.trabaja_viernes,
            trabaja_sabado: r.trabaja_sabado,
            trabaja_domingo: r.trabaja_domingo,
            hora_entrada_domingo: r.hora_entrada_domingo,
            hora_salida_domingo: r.hora_salida_domingo,
          };
        }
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

  const guardarHorario = async (empleadoId: string, horario: HorarioBase) => {
    setGuardandoBaseId(empleadoId);
    await (supabase as any).from('empleados_turnos_base')
      .upsert({ empleado_id: empleadoId, ...horario }, { onConflict: 'empleado_id' });
    setTurnosBase((prev) => ({ ...prev, [empleadoId]: horario }));
    setEditandoHorarioId(null);
    setGuardandoBaseId(null);
  };

  const cambiarTurnoActivo = async (empleadoId: string, turno: 'manana' | 'tarde') => {
    const actual = turnosBase[empleadoId] ?? HORARIO_DEFAULT;
    if (actual.turno_activo === turno) return;
    const next = { ...actual, turno_activo: turno };
    setTurnosBase((prev) => ({ ...prev, [empleadoId]: next }));
    await (supabase as any).from('empleados_turnos_base')
      .upsert({ empleado_id: empleadoId, ...next }, { onConflict: 'empleado_id' });
  };

  const toggleDomingo = async (empleadoId: string) => {
    const actual = turnosBase[empleadoId] ?? HORARIO_DEFAULT;
    const next = { ...actual, trabaja_domingo: !actual.trabaja_domingo };
    setTurnosBase((prev) => ({ ...prev, [empleadoId]: next }));
    await (supabase as any).from('empleados_turnos_base')
      .upsert({ empleado_id: empleadoId, ...next }, { onConflict: 'empleado_id' });
  };

  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'presentes' | 'ausentes'>('todos');
  const [empleadoModal, setEmpleadoModal] = useState<EmpleadoBase | null>(null);

  // Un ausente que ese día de la semana NO trabaja pasa a "día libre" y no se
  // computa como ausencia. Se calcula en una capa derivada para reaccionar a la
  // carga asíncrona de turnosBase sin re-disparar la consulta de fichajes.
  const diaSemana = useMemo(() => diaSemanaIso(fecha), [fecha]);
  const filasEfectivas = useMemo(() => {
    const claveDia = TRABAJA_KEYS[diaSemana];
    return filas.map((f) => {
      if (f.status !== 'ausente') return f;
      const horario = turnosBase[f.emp.id] ?? HORARIO_DEFAULT;
      return horario[claveDia] ? f : { ...f, status: 'dia_libre' as EstadoEmpleado };
    });
  }, [filas, turnosBase, diaSemana]);

  const resumen = useMemo(() => {
    let ficharon = 0, ausentes = 0, vacaciones = 0, feriadoLibre = 0, diaLibre = 0;
    for (const f of filasEfectivas) {
      if (f.status === 'fichado') ficharon++;
      else if (f.status === 'ausente') ausentes++;
      else if (f.status === 'vacaciones') vacaciones++;
      else if (f.status === 'dia_libre') diaLibre++;
      else feriadoLibre++;
    }
    return { ficharon, ausentes, vacaciones, feriadoLibre, diaLibre };
  }, [filasEfectivas]);

  const filasFiltradas = useMemo(() => {
    if (filtroEstado === 'presentes') return filasEfectivas.filter((f) => f.status === 'fichado');
    if (filtroEstado === 'ausentes') return filasEfectivas.filter((f) => f.status === 'ausente');
    return filasEfectivas;
  }, [filasEfectivas, filtroEstado]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-zinc-500">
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
          <h1 className="flex items-center gap-2 text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            <Clock className="h-6 w-6 text-[#c77a1f]" />
            Fichajes
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Asistencias registradas vía QR — todos los empleados activos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <Link
            href="/asistencias/feriados"
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <TarjetaResumen label="Ficharon" valor={resumen.ficharon} color="emerald" icon={<Users className="h-4 w-4" />} />
        <TarjetaResumen label="Ausentes" valor={resumen.ausentes} color="red" />
        <TarjetaResumen label="Día libre" valor={resumen.diaLibre} color="zinc" />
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
        <div className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
          <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
            <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Restricción geolocalización</h2>
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              Cuando está desactivada, cualquier ubicación puede fichar (solo para pruebas).
            </p>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {sucursales.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{s.nombre}</p>
                  <p className="text-xs text-zinc-400">Código {s.codigo} · Radio {s.radio_metros}m</p>
                </div>
                <button
                  type="button"
                  disabled={togglingId === s.id}
                  onClick={() => toggleGeo(s)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                    s.geo_habilitado ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'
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
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
            }`}
          >
            {f === 'todos' ? `Todos (${filas.length})` : f === 'presentes' ? `Presentes (${resumen.ficharon})` : `Ausentes (${resumen.ausentes})`}
          </button>
        ))}
      </div>

      {/* Tabla principal */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
        {cargando ? (
          <div className="flex items-center justify-center py-12 text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cargando fichajes…
          </div>
        ) : filasFiltradas.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">Sin registros para este filtro.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50 text-[11px] font-semibold text-zinc-400 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-500">
                <th className="whitespace-nowrap px-4 py-3 text-left">Empleado</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Puesto</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Horario</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Estado</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Entrada → Salida</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Distancia</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Justificación</th>
                {isDeveloper && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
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
                    : status === 'dia_libre'
                    ? 'bg-zinc-50 dark:bg-zinc-800/30'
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
                    : status === 'dia_libre'
                    ? 'ring-2 ring-zinc-300 dark:ring-zinc-600'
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
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 ${avatarRing}`}>
                          {emp.foto_url ? (
                            <img src={emp.foto_url} alt="" className="h-full w-full rounded-full object-cover" />
                          ) : (
                            iniciales(emp.nombre, emp.apellido)
                          )}
                        </div>
                        <span className="font-semibold text-zinc-800 hover:text-primary dark:text-zinc-100 dark:hover:text-primary transition-colors">
                          {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
                        </span>
                      </button>
                    </td>

                    {/* Puesto */}
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {emp.lugar_trabajo || <span className="text-zinc-300 dark:text-zinc-600">—</span>}
                      </span>
                    </td>

                    {/* Horario — turno activo, domingo y botón editar en una sola celda */}
                    <td className="px-4 py-3">
                      <HorarioCell
                        horario={horario ?? HORARIO_DEFAULT}
                        autorizado={autorizado}
                        onCambiarActivo={(t) => cambiarTurnoActivo(emp.id, t)}
                        onToggleDomingo={() => toggleDomingo(emp.id)}
                        onEditar={() => { setHorarioEdit(horario ?? HORARIO_DEFAULT); setEditandoHorarioId(emp.id); }}
                      />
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
                      {status === 'dia_libre' && <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-600 dark:bg-zinc-700/60 dark:text-zinc-300">Día libre</span>}
                      {status === 'ausente' && <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/40 dark:text-red-300">Ausente</span>}
                    </td>

                    {/* Entrada → Salida unificadas */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                          {formatearHora(fichajePrincipal?.hora_entrada)}
                        </span>
                        {fichajePrincipal?.hora_salida && (
                          <>
                            <span className="text-zinc-300 dark:text-zinc-600">→</span>
                            <span className="font-mono text-sm font-semibold text-zinc-700 dark:text-zinc-200">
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
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                          <MapPin className="h-3 w-3" />
                          {Math.round(Number(fichajePrincipal.distancia_entrada_m))}m
                        </span>
                      ) : <span className="text-zinc-300 dark:text-zinc-600">—</span>}
                    </td>

                    {/* Justificación */}
                    <td className="px-4 py-3">
                      {status === 'ausente' ? (
                        <select
                          value={ausencia?.justificacion ?? 'sin_certificado'}
                          onChange={(e) => handleJustificacion(emp.id, e.target.value as JustificacionAusencia)}
                          className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          <option value="sin_certificado">Sin certificado</option>
                          <option value="con_certificado">Con certificado</option>
                          <option value="con_art">Con ART</option>
                        </select>
                      ) : <span className="text-zinc-300 dark:text-zinc-600">—</span>}
                    </td>

                    {/* Acciones developer */}
                    {isDeveloper && (
                      <td className="px-4 py-3 text-right">
                        {fichajePrincipal && (
                          <button
                            type="button"
                            onClick={() => eliminarFichaje(fichajePrincipal.id)}
                            disabled={eliminandoId === fichajePrincipal.id}
                            className="rounded p-1 text-zinc-300 hover:bg-red-50 hover:text-red-500 disabled:opacity-40 dark:text-zinc-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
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
            className="h-[90vh] w-full max-w-[92vw] xl:max-w-[1500px] max-h-[90vh] overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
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

    {/* Modal editar horarios */}
    {editandoHorarioId && (
      <HorarioModal
        empleado={filas.find((f) => f.emp.id === editandoHorarioId)?.emp ?? null}
        value={horarioEdit}
        onChange={setHorarioEdit}
        guardando={guardandoBaseId === editandoHorarioId}
        onSave={() => guardarHorario(editandoHorarioId, horarioEdit)}
        onClose={() => setEditandoHorarioId(null)}
      />
    )}
    </>
  );
}

function TarjetaResumen({
  label, valor, color, icon,
}: {
  label: string; valor: number; color?: 'emerald' | 'red' | 'sky' | 'violet' | 'zinc'; icon?: React.ReactNode;
}) {
  const accent =
    color === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' :
    color === 'red'     ? 'text-red-600 dark:text-red-400' :
    color === 'sky'     ? 'text-sky-600 dark:text-sky-400' :
    color === 'violet'  ? 'text-violet-600 dark:text-violet-400' :
    color === 'zinc'    ? 'text-zinc-500 dark:text-zinc-400' :
    'text-zinc-700 dark:text-zinc-200';
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-500">{label}</span>
        {icon && <span className="text-zinc-400">{icon}</span>}
      </div>
      <p className={`mt-1 text-2xl font-bold ${accent}`}>{valor}</p>
    </div>
  );
}

// ─── Horario ─────────────────────────────────────────────────────────────────
// Segmented control para elegir turno activo (M / T), chip Dom, lápiz editar.
function HorarioCell({
  horario, autorizado, onCambiarActivo, onToggleDomingo, onEditar,
}: {
  horario: HorarioBase;
  autorizado: boolean;
  onCambiarActivo: (t: 'manana' | 'tarde') => void;
  onToggleDomingo: () => void;
  onEditar: () => void;
}) {
  const segBtn = (t: 'manana' | 'tarde', label: string, entrada: string, salida: string) => {
    const activo = horario.turno_activo === t;
    return (
      <button
        key={t}
        type="button"
        title={activo ? undefined : `Marcar ${label.toLowerCase()} como turno activo`}
        onClick={() => autorizado && onCambiarActivo(t)}
        disabled={!autorizado}
        className={`inline-flex flex-col items-start rounded-md px-2.5 py-1.5 transition-all ${
          activo
            ? 'bg-emerald-500 shadow-sm dark:bg-emerald-600'
            : 'text-zinc-400 dark:text-zinc-500 ' + (autorizado ? 'hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer' : 'cursor-default')
        }`}
      >
        <span className={`text-[10px] font-bold leading-none ${activo ? 'text-white' : ''}`}>
          {label}
        </span>
        <span className={`mt-0.5 font-mono text-[11px] tabular-nums leading-none ${activo ? 'text-white/90' : 'text-zinc-400 dark:text-zinc-500'}`}>
          {hhmm(entrada)}–{hhmm(salida)}
        </span>
      </button>
    );
  };

  return (
    <div className="flex items-center gap-2">
      {/* Segmented control — incluye Dom para que todos tengan el mismo alto */}
      <div className="inline-flex items-stretch gap-0.5 rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-700 dark:bg-zinc-800/60">
        {segBtn('manana', 'Mañana', horario.hora_entrada_manana, horario.hora_salida_manana)}
        {segBtn('tarde', 'Tarde', horario.hora_entrada_tarde, horario.hora_salida_tarde)}
        {/* Separador */}
        <span className="my-1 w-px bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
        {/* Domingo */}
        <button
          type="button"
          title={horario.trabaja_domingo ? 'Trabaja el domingo — clic para desactivar' : 'No trabaja el domingo — clic para activar'}
          onClick={() => autorizado && onToggleDomingo()}
          disabled={!autorizado}
          className={`inline-flex flex-col items-start rounded-md px-2.5 py-1.5 transition-all ${
            horario.trabaja_domingo
              ? 'bg-emerald-500 dark:bg-emerald-600 ' + (autorizado ? 'cursor-pointer hover:bg-emerald-600 dark:hover:bg-emerald-700' : 'cursor-default')
              : autorizado ? 'cursor-pointer hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60' : 'cursor-default'
          }`}
        >
          <span className={`text-[10px] font-bold leading-none ${horario.trabaja_domingo ? 'text-white' : 'text-zinc-400 dark:text-zinc-500'}`}>
            Dom
          </span>
          <span className={`mt-0.5 font-mono text-[11px] tabular-nums leading-none ${horario.trabaja_domingo ? 'text-white/90' : 'text-zinc-300 dark:text-zinc-600'}`}>
            {horario.trabaja_domingo ? `${hhmm(horario.hora_entrada_domingo)}–${hhmm(horario.hora_salida_domingo)}` : '—'}
          </span>
        </button>
      </div>

      {/* Lápiz */}
      {autorizado && (
        <button
          type="button"
          onClick={onEditar}
          title="Editar horarios"
          className="rounded p-1 text-zinc-300 transition-colors hover:text-[#c77a1f] dark:text-zinc-600 dark:hover:text-[#e8a25c]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

// ─── Modal de edición de horarios ────────────────────────────────────────────
function HorarioModal({
  empleado, value, onChange, guardando, onSave, onClose,
}: {
  empleado: { nombre: string; apellido: string | null } | null;
  value: HorarioBase;
  onChange: (next: HorarioBase) => void;
  guardando: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  if (!empleado) return null;
  const set = <K extends keyof HorarioBase>(k: K, v: HorarioBase[K]) => onChange({ ...value, [k]: v });
  const nombre = [empleado.nombre, empleado.apellido].filter(Boolean).join(' ');

  const tarjetaTurno = (
    t: 'manana' | 'tarde',
    label: string,
    entradaKey: 'hora_entrada_manana' | 'hora_entrada_tarde',
    salidaKey: 'hora_salida_manana' | 'hora_salida_tarde',
  ) => {
    const activo = value.turno_activo === t;
    return (
      <button
        type="button"
        onClick={() => set('turno_activo', t)}
        className={`relative w-full rounded-lg border p-3 text-left transition-colors ${
          activo
            ? 'border-[#c77a1f] bg-[#c77a1f]/5 dark:border-[#c77a1f] dark:bg-[#c77a1f]/10'
            : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`flex h-4 w-4 items-center justify-center rounded-full border-2 transition-colors ${
                activo ? 'border-[#c77a1f]' : 'border-zinc-300 dark:border-zinc-600'
              }`}
            >
              {activo && <span className="h-2 w-2 rounded-full bg-[#c77a1f]" />}
            </span>
            <span className={`text-sm font-semibold ${activo ? 'text-[#c77a1f] dark:text-[#e8a25c]' : 'text-zinc-700 dark:text-zinc-200'}`}>
              {label}
            </span>
          </div>
          {activo && <span className="text-[10px] font-semibold text-[#c77a1f]">Activo</span>}
        </div>
        <div className="mt-2.5 flex items-center gap-2 pl-6" onClick={(e) => e.stopPropagation()}>
          <input
            type="time"
            value={hhmm(value[entradaKey])}
            onChange={(e) => set(entradaKey, e.target.value)}
            className="w-24 rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          />
          <span className="text-xs text-zinc-400">a</span>
          <input
            type="time"
            value={hhmm(value[salidaKey])}
            onChange={(e) => set(salidaKey, e.target.value)}
            className="w-24 rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          />
        </div>
      </button>
    );
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6"
        onClick={onClose}
      >
        <div
          className="w-full max-w-md overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <div>
              <p className="text-[10px] font-semibold text-zinc-400">Horarios</p>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{nombre}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Cuerpo */}
          <div className="space-y-5 px-5 py-5">
            <section className="space-y-2">
              <p className="text-[10px] font-semibold text-zinc-400">Días que trabaja</p>
              <div className="flex flex-wrap gap-1.5">
                {DIAS_SEMANA.map(({ key, label }) => {
                  const activo = value[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={activo}
                      onClick={() => set(key, !activo)}
                      className={`inline-flex min-w-[2.75rem] items-center justify-center rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                        activo
                          ? 'border-[#c77a1f] bg-[#c77a1f] text-white'
                          : 'border-zinc-200 text-zinc-400 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-zinc-400">
                Los días no marcados no se cuentan como ausencia.
              </p>
            </section>

            <section className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <p className="text-[10px] font-semibold text-zinc-400">
                Lunes a sábado · turno activo
              </p>
              <div className="space-y-2">
                {tarjetaTurno('manana', 'Mañana', 'hora_entrada_manana', 'hora_salida_manana')}
                {tarjetaTurno('tarde', 'Tarde', 'hora_entrada_tarde', 'hora_salida_tarde')}
              </div>
            </section>

            <section className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold text-zinc-400">Domingo</p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={value.trabaja_domingo}
                  onClick={() => set('trabaja_domingo', !value.trabaja_domingo)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    value.trabaja_domingo ? 'bg-[#c77a1f]' : 'bg-zinc-200 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                      value.trabaja_domingo ? 'translate-x-[18px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 transition-opacity ${
                  value.trabaja_domingo
                    ? 'border-zinc-200 dark:border-zinc-700'
                    : 'border-zinc-100 opacity-50 dark:border-zinc-800'
                }`}
              >
                <input
                  type="time"
                  value={hhmm(value.hora_entrada_domingo)}
                  onChange={(e) => set('hora_entrada_domingo', e.target.value)}
                  disabled={!value.trabaja_domingo}
                  className="w-24 rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-zinc-700 focus:border-[#c77a1f] focus:outline-none disabled:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:disabled:bg-zinc-900"
                />
                <span className="text-xs text-zinc-400">a</span>
                <input
                  type="time"
                  value={hhmm(value.hora_salida_domingo)}
                  onChange={(e) => set('hora_salida_domingo', e.target.value)}
                  disabled={!value.trabaja_domingo}
                  className="w-24 rounded-md border border-zinc-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-zinc-700 focus:border-[#c77a1f] focus:outline-none disabled:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:disabled:bg-zinc-900"
                />
                <span className="ml-auto text-[10px] text-zinc-400">
                  {value.trabaja_domingo ? 'Trabaja' : 'No trabaja'}
                </span>
              </div>
            </section>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-zinc-100 bg-zinc-50/50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-3 py-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={guardando}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#c77a1f] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#b06a16] disabled:opacity-60"
            >
              {guardando && <Loader2 className="h-3 w-3 animate-spin" />}
              Guardar
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
