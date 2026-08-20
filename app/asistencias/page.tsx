'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, ChevronLeft, ChevronRight, ClipboardCheck, Clock, Contact, Factory, FileCheck2, HeartPulse, Home, Loader2, Paperclip, Pencil, Printer, Search, ShieldAlert, Sparkles, Trash2, UserX, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  bloquesDelDia,
  etiquetaEstado,
  etiquetaTurno,
  horaAMinutos,
  minutosJornada as minutosDeBloques,
  TZ,
} from '@/lib/fichaje/turnos';
import EmployeeProfilePanel from '@/app/empleados/components/EmployeeProfilePanel';
import EmpleadosDashboard from '@/app/empleados/components/EmpleadosDashboard';
import { horaAhoraLocal, hoyIsoLocal, sumarDias } from '@/lib/fechas';
import { getPeriodoLiquidacionRange } from '@/lib/empleadosPeriodos';
import ModalPortal from '@/components/ModalPortal';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import ConfirmationModal from '@/components/ConfirmationModal';
import Tooltip from '@/components/Tooltip';
import type {
  EmpleadoAusencia,
  EmpleadoFichaje,
  FichajeEstado,
  FichajeTurno,
  JustificacionAusencia,
} from '@/types/database';

type EmpleadoBase = { id: string; nombre: string; apellido: string | null; legajo?: string | null; lugar_trabajo?: string | null; foto_url?: string | null };

type FichajeConRel = EmpleadoFichaje & {
  empleado?: { nombre: string | null; apellido: string | null; usuario: string | null } | null;
  sucursal?: { codigo: string; nombre: string } | null;
};

type EstadoEmpleado = 'fichado' | 'vacaciones' | 'licencia' | 'feriado_libre' | 'ausente' | 'sin_marcar' | 'dia_libre';

type FilaEmpleado = {
  emp: EmpleadoBase;
  status: EstadoEmpleado;
  fichajes: FichajeConRel[];
  ausencia?: EmpleadoAusencia;
  licencia?: { tipo: string; conCertificado: boolean };
};

function formatearHora(iso?: string | null) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}

// Calcula minutos extra comparando lo trabajado contra la jornada configurada
// del empleado para ESE día (o el horario de feriado, si corresponde), no un
// valor fijo — cada empleado puede tener una jornada de distinta duración.
function horasExtra(entrada?: string | null, salida?: string | null, minutosJornada?: number | null) {
  if (!entrada || !salida || !minutosJornada || minutosJornada <= 0) return null;
  const minutosTrabajados = Math.round((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000);
  const minutosExtra = minutosTrabajados - minutosJornada;
  if (minutosExtra <= 0) return null;
  const h = Math.floor(minutosExtra / 60);
  const m = minutosExtra % 60;
  return h > 0 ? `+${h}h ${m}m extra` : `+${m}m extra`;
}

const JUSTIFICACION_LABELS: Record<JustificacionAusencia, string> = {
  sin_certificado: 'Sin certificado',
  con_certificado: 'Con certificado',
  con_art: 'Con ART',
};

function colorEstado(estado: FichajeEstado) {
  if (estado === 'puntual') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
  if (estado === 'tarde') return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300';
  return 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';
}

type DiaKey = 'lunes' | 'martes' | 'miercoles' | 'jueves' | 'viernes' | 'sabado' | 'domingo';

type TrabajaKey = `trabaja_${DiaKey}`;
type EntradaKey = `hora_entrada_${DiaKey}`;
type SalidaKey = `hora_salida_${DiaKey}`;
type Entrada2Key = `hora_entrada_2_${DiaKey}`;
type Salida2Key = `hora_salida_2_${DiaKey}`;

// Horario por día: cada día tiene su propio par entrada/salida y un flag de si
// se trabaja. Permite, por ejemplo, que el sábado tenga otro horario que L–V.
// El segundo par (hora_entrada_2_*) es el doble turno: NULL = jornada simple.
type HorarioBase =
  & { [K in TrabajaKey]: boolean }
  & { [K in EntradaKey]: string }
  & { [K in SalidaKey]: string }
  & { [K in Entrada2Key]: string | null }
  & { [K in Salida2Key]: string | null };

// Horario de UN día concreto (usado tanto para excepciones puntuales por
// fecha como para el horario de feriado y el estado de edición del modal).
// entrada2/salida2 vacíos ('') = ese día no tiene segundo turno.
type HorarioDia = {
  trabaja: boolean;
  entrada: string;
  salida: string;
  entrada2: string;
  salida2: string;
};

// Horario que un empleado hace en un feriado concreto (si le toca trabajarlo).
type HorarioFeriado = { entrada: string; salida: string; entrada2: string; salida2: string };

// ¿El día tiene doble turno cargado?
const tieneDobleTurno = (d: HorarioDia) => Boolean(d.entrada2 && d.salida2);

// Texto compacto del horario de un día: "08:00–12:00 · 16:00–20:00".
const textoHorario = (d: HorarioDia) =>
  tieneDobleTurno(d)
    ? `${d.entrada}–${d.salida} · ${d.entrada2}–${d.salida2}`
    : `${d.entrada}–${d.salida}`;

// Config de cada día: etiqueta corta, claves en HorarioBase y el índice JS
// getDay() (0=domingo … 6=sábado). Orden lunes→domingo (orden de visualización
// y de agrupación de rangos).
const DIAS: {
  key: DiaKey;
  corto: string;
  trabajaKey: TrabajaKey;
  entradaKey: EntradaKey;
  salidaKey: SalidaKey;
  entrada2Key: Entrada2Key;
  salida2Key: Salida2Key;
  jsDay: number;
}[] = [
  { key: 'lunes',     corto: 'Lun', trabajaKey: 'trabaja_lunes',     entradaKey: 'hora_entrada_lunes',     salidaKey: 'hora_salida_lunes',     entrada2Key: 'hora_entrada_2_lunes',     salida2Key: 'hora_salida_2_lunes',     jsDay: 1 },
  { key: 'martes',    corto: 'Mar', trabajaKey: 'trabaja_martes',    entradaKey: 'hora_entrada_martes',    salidaKey: 'hora_salida_martes',    entrada2Key: 'hora_entrada_2_martes',    salida2Key: 'hora_salida_2_martes',    jsDay: 2 },
  { key: 'miercoles', corto: 'Mié', trabajaKey: 'trabaja_miercoles', entradaKey: 'hora_entrada_miercoles', salidaKey: 'hora_salida_miercoles', entrada2Key: 'hora_entrada_2_miercoles', salida2Key: 'hora_salida_2_miercoles', jsDay: 3 },
  { key: 'jueves',    corto: 'Jue', trabajaKey: 'trabaja_jueves',    entradaKey: 'hora_entrada_jueves',    salidaKey: 'hora_salida_jueves',    entrada2Key: 'hora_entrada_2_jueves',    salida2Key: 'hora_salida_2_jueves',    jsDay: 4 },
  { key: 'viernes',   corto: 'Vie', trabajaKey: 'trabaja_viernes',   entradaKey: 'hora_entrada_viernes',   salidaKey: 'hora_salida_viernes',   entrada2Key: 'hora_entrada_2_viernes',   salida2Key: 'hora_salida_2_viernes',   jsDay: 5 },
  { key: 'sabado',    corto: 'Sáb', trabajaKey: 'trabaja_sabado',    entradaKey: 'hora_entrada_sabado',    salidaKey: 'hora_salida_sabado',    entrada2Key: 'hora_entrada_2_sabado',    salida2Key: 'hora_salida_2_sabado',    jsDay: 6 },
  { key: 'domingo',   corto: 'Dom', trabajaKey: 'trabaja_domingo',   entradaKey: 'hora_entrada_domingo',   salidaKey: 'hora_salida_domingo',   entrada2Key: 'hora_entrada_2_domingo',   salida2Key: 'hora_salida_2_domingo',   jsDay: 0 },
];

const HORARIO_DEFAULT: HorarioBase = {
  trabaja_lunes: true,     hora_entrada_lunes: '06:00',     hora_salida_lunes: '14:00',     hora_entrada_2_lunes: null,     hora_salida_2_lunes: null,
  trabaja_martes: true,    hora_entrada_martes: '06:00',    hora_salida_martes: '14:00',    hora_entrada_2_martes: null,    hora_salida_2_martes: null,
  trabaja_miercoles: true, hora_entrada_miercoles: '06:00', hora_salida_miercoles: '14:00', hora_entrada_2_miercoles: null, hora_salida_2_miercoles: null,
  trabaja_jueves: true,    hora_entrada_jueves: '06:00',    hora_salida_jueves: '14:00',    hora_entrada_2_jueves: null,    hora_salida_2_jueves: null,
  trabaja_viernes: true,   hora_entrada_viernes: '06:00',   hora_salida_viernes: '14:00',   hora_entrada_2_viernes: null,   hora_salida_2_viernes: null,
  trabaja_sabado: true,    hora_entrada_sabado: '06:00',    hora_salida_sabado: '14:00',    hora_entrada_2_sabado: null,    hora_salida_2_sabado: null,
  trabaja_domingo: false,  hora_entrada_domingo: '08:00',   hora_salida_domingo: '13:00',   hora_entrada_2_domingo: null,   hora_salida_2_domingo: null,
};

// Índice JS getDay() (0=domingo … 6=sábado) → clave trabaja_* correspondiente.
const TRABAJA_KEYS: TrabajaKey[] = (() => {
  const arr = new Array<TrabajaKey>(7);
  for (const d of DIAS) arr[d.jsDay] = d.trabajaKey;
  return arr;
})();

// Día de la semana (0=domingo … 6=sábado) de una fecha 'YYYY-MM-DD' local.
function diaSemanaIso(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

const hhmm = (t: string) => (t ?? '').slice(0, 5);

// Lunes de la semana (Lun–Dom) que contiene a la fecha, en 'YYYY-MM-DD'.
function lunesDeLaSemana(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=dom … 6=sáb
  return sumarDias(iso, -((jsDay + 6) % 7));
}

// 'YYYY-MM-DD' → 'DD/MM' para etiquetas cortas.
const ddmm = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};

// Fecha del día jsDay (0=dom … 6=sáb) dentro de la semana que arranca en `lunes`.
function diaEnSemana(lunes: string, jsDay: number): string {
  return sumarDias(lunes, (jsDay + 6) % 7);
}

// Enumera fechas 'YYYY-MM-DD' entre desde y hasta (inclusive), en UTC para
// evitar corrimientos por DST. Recorta el límite superior a hoy: días futuros
// no tienen estado real todavía.
function enumerarFechas(desde: string, hasta: string): string[] {
  const hoy = hoyIsoLocal();
  const hastaClamp = hasta > hoy ? hoy : hasta;
  if (desde > hastaClamp) return [];
  const fechas: string[] = [];
  let cur = new Date(`${desde}T00:00:00Z`);
  const fin = new Date(`${hastaClamp}T00:00:00Z`);
  while (cur <= fin) {
    fechas.push(cur.toISOString().slice(0, 10));
    cur = new Date(cur.getTime() + 86400000);
  }
  return fechas;
}

// Normaliza para búsqueda: sin acentos, minúsculas.
const normaliza = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function AsistenciasPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, isAdmin, isDeveloper, isEstudio, username } = useAuth();
  const autorizado = isAdmin || isDeveloper || isEstudio;
  const canManage = isAdmin || isDeveloper;

  // Semana elegida (Lun–Dom) para la vista de fichajes; por defecto la actual.
  // La fecha efectiva siempre cae en el mismo día de la semana que hoy, para
  // que el horario resaltado en la columna "Horario" siga siendo el de hoy
  // (salvo que ese día tenga feriado/vacaciones/libre cargado para esa semana).
  const hoyJsDay = useMemo(() => diaSemanaIso(hoyIsoLocal()), []);
  const [semanaLunes, setSemanaLunes] = useState<string>(() => lunesDeLaSemana(hoyIsoLocal()));
  const fecha = useMemo(() => diaEnSemana(semanaLunes, hoyJsDay), [semanaLunes, hoyJsDay]);
  const periodoInicial = getPeriodoLiquidacionRange();
  const [kpiDesde, setKpiDesde] = useState<string>(periodoInicial.fecha_inicio);
  const [kpiHasta, setKpiHasta] = useState<string>(periodoInicial.fecha_fin);
  const [kpiEmpleadoId, setKpiEmpleadoId] = useState<string>('todos');
  const [resumenPeriodo, setResumenPeriodo] = useState({ ficharon: 0, ausentes: 0, sinMarcar: 0, vacaciones: 0, licencias: 0, feriadoLibre: 0, diaLibre: 0 });
  const [cargandoResumenPeriodo, setCargandoResumenPeriodo] = useState(false);
  const [filas, setFilas] = useState<FilaEmpleado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feriadoNombre, setFeriadoNombre] = useState<string | null>(null);
  // Feriados de la semana (Lun–Dom) de la fecha seleccionada, para marcar el
  // cuadrito del día que cae feriado en la tira aunque no sea el día activo.
  // Clave: jsDay (0=dom … 6=sáb) → { fecha, descripcion }.
  const [feriadosSemana, setFeriadosSemana] = useState<Map<number, { fecha: string; descripcion: string }>>(new Map());
  // Horario del feriado por empleado y día de esa semana. Clave: `${empId}|${jsDay}`.
  const [feriadoHorariosSemana, setFeriadoHorariosSemana] = useState<Map<string, HorarioFeriado>>(new Map());
  // Excepciones puntuales de horario por fecha exacta (empleados_horario_excepciones),
  // con prioridad sobre feriado y horario base. Clave: `${empId}|${fecha}`.
  const [excepcionesSemana, setExcepcionesSemana] = useState<Map<string, HorarioDia>>(new Map());

  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [fichajeAEliminar, setFichajeAEliminar] = useState<string | null>(null);
  // Carga manual de asistencia (solo admin/developer): DNI + hora de llegada.
  const [cargaManualAbierta, setCargaManualAbierta] = useState(false);

  // Horario habitual por empleado (empleados_turnos_base)
  const [turnosBase, setTurnosBase] = useState<Record<string, HorarioBase>>({});
  const [guardandoHorarioId, setGuardandoHorarioId] = useState<string | null>(null);
  const [editandoHorarioId, setEditandoHorarioId] = useState<string | null>(null);
  const [horarioEdit, setHorarioEdit] = useState<Record<DiaKey, HorarioDia>>(() => {
    const out = {} as Record<DiaKey, HorarioDia>;
    for (const d of DIAS) out[d.key] = { trabaja: HORARIO_DEFAULT[d.trabajaKey], entrada: HORARIO_DEFAULT[d.entradaKey], salida: HORARIO_DEFAULT[d.salidaKey], entrada2: '', salida2: '' };
    return out;
  });

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) router.replace('/');
  }, [isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (!autorizado) return;
    const cols = ['empleado_id', ...DIAS.flatMap((d) => [d.trabajaKey, d.entradaKey, d.salidaKey])].join(', ');
    (supabase as any).from('empleados_turnos_base')
      .select(cols)
      .then(({ data }: { data: any[] | null }) => {
        if (!data) return;
        const m: Record<string, HorarioBase> = {};
        for (const r of data) {
          const h = { ...HORARIO_DEFAULT };
          for (const d of DIAS) {
            (h as any)[d.trabajaKey] = r[d.trabajaKey];
            (h as any)[d.entradaKey] = hhmm(r[d.entradaKey]);
            (h as any)[d.salidaKey] = hhmm(r[d.salidaKey]);
          }
          m[r.empleado_id] = h;
        }
        setTurnosBase(m);
      });
  }, [autorizado]);

  // Feriados de la semana (Lun–Dom) de la fecha seleccionada. Se marca en la
  // tira el cuadrito del día que cae feriado, para todos (es dato de calendario);
  // el horario de abajo dice si lo trabaja o queda libre.
  useEffect(() => {
    if (!autorizado) return;
    (async () => {
      const lunes = lunesDeLaSemana(fecha);
      const domingo = sumarDias(lunes, 6);
      const [{ data: fer }, { data: exc }] = await Promise.all([
        (supabase as any).from('feriados').select('id, fecha, descripcion').gte('fecha', lunes).lte('fecha', domingo),
        (supabase as any).from('empleados_horario_excepciones')
          .select('empleado_id, fecha, trabaja, hora_entrada, hora_salida, hora_entrada_2, hora_salida_2')
          .gte('fecha', lunes).lte('fecha', domingo),
      ]);

      const excMap = new Map<string, HorarioDia>();
      for (const row of exc || []) {
        excMap.set(`${row.empleado_id}|${row.fecha}`, {
          trabaja: row.trabaja,
          entrada: hhmm(row.hora_entrada ?? ''),
          salida: hhmm(row.hora_salida ?? ''),
          entrada2: hhmm(row.hora_entrada_2 ?? ''),
          salida2: hhmm(row.hora_salida_2 ?? ''),
        });
      }
      setExcepcionesSemana(excMap);

      if (!fer || fer.length === 0) {
        setFeriadosSemana(new Map());
        setFeriadoHorariosSemana(new Map());
        return;
      }
      const jsDayDe = (iso: string) => {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      };
      const semMap = new Map<number, { fecha: string; descripcion: string }>();
      const ferJsDay = new Map<string, number>();
      for (const f of fer) {
        const jd = jsDayDe(f.fecha);
        semMap.set(jd, { fecha: f.fecha, descripcion: f.descripcion });
        ferJsDay.set(f.id, jd);
      }
      const { data: fe } = await (supabase as any)
        .from('feriados_empleados')
        .select('feriado_id, empleado_id, hora_entrada, hora_salida, hora_entrada_2, hora_salida_2')
        .in('feriado_id', fer.map((f: any) => f.id));
      const horMap = new Map<string, HorarioFeriado>();
      for (const row of fe || []) {
        const jd = ferJsDay.get(row.feriado_id);
        if (jd === undefined) continue;
        horMap.set(`${row.empleado_id}|${jd}`, {
          entrada: hhmm(row.hora_entrada),
          salida: hhmm(row.hora_salida),
          entrada2: hhmm(row.hora_entrada_2 ?? ''),
          salida2: hhmm(row.hora_salida_2 ?? ''),
        });
      }
      setFeriadosSemana(semMap);
      setFeriadoHorariosSemana(horMap);
    })();
  }, [autorizado, fecha]);

  const cargarDatos = useCallback(async (silent = false) => {
    if (!autorizado) return;
    if (!silent) setCargando(true);
    setError(null);

    const [
      { data: empData },
      { data: fichajesData, error: fichajesErr },
      { data: feriadoData },
      { data: vacData },
      { data: licData },
      { data: ausenciasData },
    ] = await Promise.all([
      supabase.from('empleados').select('id, nombre, apellido, legajo, lugar_trabajo, foto_url').eq('requiere_fichaje', true).order('nombre'),
      supabase.from('empleados_fichajes')
        .select('id, empleado_id, sucursal_id, fecha, turno, estado, hora_entrada, hora_salida, distancia_entrada_m, distancia_salida_m, motivo_salida_temprana, registro_manual, registrado_por, empleado:empleados(nombre, apellido, usuario), sucursal:sucursales(codigo, nombre)')
        .eq('fecha', fecha)
        .order('hora_entrada', { ascending: true }),
      (supabase as any).from('feriados').select('id, descripcion').eq('fecha', fecha).maybeSingle(),
      (supabase as any).from('empleados_vacaciones').select('empleado_id')
        .lte('fecha_inicio', fecha).gte('fecha_fin', fecha),
      (supabase as any).from('empleados_licencias').select('empleado_id, tipo, con_certificado')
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
    // Licencia vigente ese día: se muestra como tal, no como ausente.
    const licMap = new Map<string, { tipo: string; conCertificado: boolean }>();
    for (const l of (licData || []) as any[]) {
      licMap.set(l.empleado_id, {
        tipo: String(l.tipo || 'enfermedad'),
        conCertificado: l.con_certificado !== false,
      });
    }
    const ausenciasMap = new Map<string, EmpleadoAusencia>();
    for (const a of (ausenciasData || []) as EmpleadoAusencia[]) ausenciasMap.set(a.empleado_id, a);

    // El cast es necesario porque el .select() pide columnas (lugar_trabajo,
    // foto_url) que los tipos generados en types/database.ts no reflejan, y
    // Supabase resuelve eso a `never`. Mismo patron que `fichajesData` arriba.
    const nuevasFilas: FilaEmpleado[] = ((empData as EmpleadoBase[] | null) || []).map((emp) => {
      const empFichajes = fichajesMap.get(emp.id) || [];
      const fichado = empFichajes.some((f) => f.hora_entrada);
      const esFeriado = feriadoData !== null;
      const trabajaFeriado = feriadoEmpleadosSet.has(emp.id);

      let status: EstadoEmpleado;
      if (fichado) status = 'fichado';
      else if (vacSet.has(emp.id)) status = 'vacaciones';
      else if (licMap.has(emp.id)) status = 'licencia';
      else if (esFeriado && !trabajaFeriado) status = 'feriado_libre';
      // La ausencia es un dato real: solo es ausente si fue marcado manualmente
      // (existe registro en empleados_ausencias). Faltar al QR NO implica ausencia.
      else if (ausenciasMap.has(emp.id)) status = 'ausente';
      else status = 'sin_marcar';

      return { emp, status, fichajes: empFichajes, ausencia: ausenciasMap.get(emp.id), licencia: licMap.get(emp.id) };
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

  // Resumen por período: recorre día a día el rango elegido (Desde/Hasta), y
  // opcionalmente un solo empleado, para tallar los mismos estados que se
  // calculan por día en cargarDatos. Es independiente de la tabla, que sigue
  // mostrando el detalle de un único día (selector "fecha" del header).
  useEffect(() => {
    if (!autorizado) return;
    if (!kpiDesde || !kpiHasta || kpiDesde > kpiHasta) {
      setResumenPeriodo({ ficharon: 0, ausentes: 0, sinMarcar: 0, vacaciones: 0, licencias: 0, feriadoLibre: 0, diaLibre: 0 });
      return;
    }
    if (filas.length === 0) return;

    let cancelado = false;
    (async () => {
      setCargandoResumenPeriodo(true);

      const empleados = kpiEmpleadoId === 'todos'
        ? filas.map((f) => f.emp)
        : filas.filter((f) => f.emp.id === kpiEmpleadoId).map((f) => f.emp);

      const empleadoIds = empleados.map((e) => e.id);
      if (empleadoIds.length === 0) {
        if (!cancelado) {
          setResumenPeriodo({ ficharon: 0, ausentes: 0, sinMarcar: 0, vacaciones: 0, licencias: 0, feriadoLibre: 0, diaLibre: 0 });
          setCargandoResumenPeriodo(false);
        }
        return;
      }

      let fichajesQ = supabase.from('empleados_fichajes').select('empleado_id, fecha, hora_entrada')
        .gte('fecha', kpiDesde).lte('fecha', kpiHasta);
      let ausenciasQ = (supabase as any).from('empleados_ausencias').select('empleado_id, fecha')
        .gte('fecha', kpiDesde).lte('fecha', kpiHasta);
      let vacacionesQ = (supabase as any).from('empleados_vacaciones').select('empleado_id, fecha_inicio, fecha_fin')
        .lte('fecha_inicio', kpiHasta).gte('fecha_fin', kpiDesde);
      let licenciasQ = (supabase as any).from('empleados_licencias').select('empleado_id, fecha_inicio, fecha_fin')
        .lte('fecha_inicio', kpiHasta).gte('fecha_fin', kpiDesde);
      if (kpiEmpleadoId !== 'todos') {
        fichajesQ = fichajesQ.eq('empleado_id', kpiEmpleadoId);
        ausenciasQ = ausenciasQ.eq('empleado_id', kpiEmpleadoId);
        vacacionesQ = vacacionesQ.eq('empleado_id', kpiEmpleadoId);
        licenciasQ = licenciasQ.eq('empleado_id', kpiEmpleadoId);
      }

      const [{ data: fichajesData }, { data: ausenciasData }, { data: vacData }, { data: licPeriodoData }, { data: feriadosData }] = await Promise.all([
        fichajesQ,
        ausenciasQ,
        vacacionesQ,
        licenciasQ,
        (supabase as any).from('feriados').select('id, fecha').gte('fecha', kpiDesde).lte('fecha', kpiHasta),
      ]);

      const feriados = (feriadosData || []) as { id: string; fecha: string }[];
      let feriadoEmpleadosMap = new Map<string, Set<string>>();
      if (feriados.length > 0) {
        const { data: feData } = await (supabase as any)
          .from('feriados_empleados').select('feriado_id, empleado_id').in('feriado_id', feriados.map((f) => f.id));
        for (const row of feData || []) {
          const set = feriadoEmpleadosMap.get(row.feriado_id) ?? new Set<string>();
          set.add(row.empleado_id);
          feriadoEmpleadosMap.set(row.feriado_id, set);
        }
      }
      const feriadoPorFecha = new Map<string, { id: string }>();
      for (const f of feriados) feriadoPorFecha.set(f.fecha, f);

      const fichadoSet = new Set<string>();
      for (const f of (fichajesData || []) as { empleado_id: string; fecha: string; hora_entrada: string | null }[]) {
        if (f.hora_entrada) fichadoSet.add(`${f.empleado_id}|${f.fecha}`);
      }
      const ausenteSet = new Set<string>();
      for (const a of (ausenciasData || []) as { empleado_id: string; fecha: string }[]) {
        ausenteSet.add(`${a.empleado_id}|${a.fecha}`);
      }
      const vacaciones = (vacData || []) as { empleado_id: string; fecha_inicio: string; fecha_fin: string }[];
      const licenciasRangos = (licPeriodoData || []) as { empleado_id: string; fecha_inicio: string; fecha_fin: string }[];

      const fechas = enumerarFechas(kpiDesde, kpiHasta);
      let ficharon = 0, ausentes = 0, sinMarcar = 0, vacacionesCount = 0, licenciasCount = 0, feriadoLibre = 0, diaLibre = 0;

      for (const fechaDia of fechas) {
        const claveDia = TRABAJA_KEYS[diaSemanaIso(fechaDia)];
        const feriadoDia = feriadoPorFecha.get(fechaDia);
        for (const emp of empleados) {
          const key = `${emp.id}|${fechaDia}`;
          if (fichadoSet.has(key)) { ficharon++; continue; }
          const enVacaciones = vacaciones.some((v) => v.empleado_id === emp.id && v.fecha_inicio <= fechaDia && v.fecha_fin >= fechaDia);
          if (enVacaciones) { vacacionesCount++; continue; }
          const enLicencia = licenciasRangos.some((l) => l.empleado_id === emp.id && l.fecha_inicio <= fechaDia && l.fecha_fin >= fechaDia);
          if (enLicencia) { licenciasCount++; continue; }
          if (feriadoDia && !(feriadoEmpleadosMap.get(feriadoDia.id)?.has(emp.id))) { feriadoLibre++; continue; }
          if (ausenteSet.has(key)) { ausentes++; continue; }
          const horario = turnosBase[emp.id] ?? HORARIO_DEFAULT;
          if (!horario[claveDia]) { diaLibre++; continue; }
          sinMarcar++;
        }
      }

      if (!cancelado) {
        setResumenPeriodo({ ficharon, ausentes, sinMarcar, vacaciones: vacacionesCount, licencias: licenciasCount, feriadoLibre, diaLibre });
        setCargandoResumenPeriodo(false);
      }
    })();

    return () => { cancelado = true; };
  }, [autorizado, kpiDesde, kpiHasta, kpiEmpleadoId, filas, turnosBase]);

  const handleJustificacion = async (empleadoId: string, valor: JustificacionAusencia) => {
    if (!canManage) return;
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
            : { id: '', empleado_id: empleadoId, fecha, justificacion: valor, certificado_url: null, created_at: '', updated_at: '' },
        },
      ),
    );
  };

  // Sube el certificado al bucket empleados-documentos y guarda su URL en la
  // ausencia. Reusa el bucket/carpeta del módulo de empleados (AbsenceModal).
  const subirCertificado = async (empleadoId: string, file: File) => {
    if (!canManage) return;
    setSubiendoCertId(empleadoId);
    try {
      const ext = file.name.split('.').pop();
      const filePath = `certificados/${empleadoId}_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('empleados-documentos').upload(filePath, file);
      if (upErr) throw upErr;
      const { data } = supabase.storage.from('empleados-documentos').getPublicUrl(filePath);
      const url = data.publicUrl;

      await (supabase as any).from('empleados_ausencias').upsert(
        { empleado_id: empleadoId, fecha, justificacion: 'con_certificado', certificado_url: url },
        { onConflict: 'empleado_id,fecha' },
      );
      setFilas((prev) =>
        prev.map((f) =>
          f.emp.id !== empleadoId ? f : {
            ...f,
            ausencia: f.ausencia
              ? { ...f.ausencia, justificacion: 'con_certificado', certificado_url: url }
              : { id: '', empleado_id: empleadoId, fecha, justificacion: 'con_certificado', certificado_url: url, created_at: '', updated_at: '' },
          },
        ),
      );
    } catch (e: any) {
      setError(e?.message || 'No se pudo subir el certificado.');
    } finally {
      setSubiendoCertId(null);
    }
  };

  // Marca una ausencia manualmente (crea el registro). Solo admin/developer.
  const marcarAusente = async (empleadoId: string) => {
    if (!canManage) return;
    setMarcandoId(empleadoId);
    await (supabase as any).from('empleados_ausencias').upsert(
      { empleado_id: empleadoId, fecha, justificacion: 'sin_certificado' },
      { onConflict: 'empleado_id,fecha' },
    );
    setFilas((prev) =>
      prev.map((f) =>
        f.emp.id !== empleadoId ? f : {
          ...f,
          status: 'ausente',
          ausencia: f.ausencia ?? { id: '', empleado_id: empleadoId, fecha, justificacion: 'sin_certificado', created_at: '', updated_at: '' },
        },
      ),
    );
    setMarcandoId(null);
  };

  // Deshace una ausencia (borra el registro) → vuelve a "sin marcar".
  const deshacerAusencia = async (empleadoId: string) => {
    if (!canManage) return;
    setMarcandoId(empleadoId);
    await (supabase as any).from('empleados_ausencias').delete()
      .eq('empleado_id', empleadoId).eq('fecha', fecha);
    setFilas((prev) =>
      prev.map((f) =>
        f.emp.id !== empleadoId ? f : { ...f, status: 'sin_marcar', ausencia: undefined },
      ),
    );
    setMarcandoId(null);
  };

  const eliminarFichaje = async (fichajeId: string) => {
    if (!canManage) return;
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

  // Horario efectivo de un día concreto para un empleado: excepción puntual de
  // fecha > feriado > horario base semanal. Es la misma prioridad que usa el
  // fichaje por QR (app/api/fichaje/route.ts), para que la UI y el fichaje real
  // siempre coincidan.
  const efectivoDelDia = useCallback((empId: string, jsDay: number, fechaDia: string): HorarioDia => {
    const exc = excepcionesSemana.get(`${empId}|${fechaDia}`);
    if (exc) return exc;
    if (feriadosSemana.has(jsDay)) {
      const fer = feriadoHorariosSemana.get(`${empId}|${jsDay}`);
      return fer
        ? { trabaja: true, entrada: fer.entrada, salida: fer.salida, entrada2: fer.entrada2, salida2: fer.salida2 }
        : { trabaja: false, entrada: '', salida: '', entrada2: '', salida2: '' };
    }
    const base = turnosBase[empId] ?? HORARIO_DEFAULT;
    const d = DIAS.find((x) => x.jsDay === jsDay)!;
    return {
      trabaja: base[d.trabajaKey],
      entrada: hhmm(base[d.entradaKey]),
      salida: hhmm(base[d.salidaKey]),
      entrada2: hhmm(base[d.entrada2Key] ?? ''),
      salida2: hhmm(base[d.salida2Key] ?? ''),
    };
  }, [excepcionesSemana, feriadosSemana, feriadoHorariosSemana, turnosBase]);

  // Excepciones puntuales del empleado dentro de la semana visible (subset de
  // excepcionesSemana), para pasárselas al HorarioCell. Clave: jsDay.
  const excepcionesDe = (empId: string) => {
    const m = new Map<number, HorarioDia>();
    for (const d of DIAS) {
      const fechaDia = diaEnSemana(semanaLunes, d.jsDay);
      const exc = excepcionesSemana.get(`${empId}|${fechaDia}`);
      if (exc) m.set(d.jsDay, exc);
    }
    return m;
  };

  // Arma el estado inicial del modal: el horario efectivo de cada uno de los 7
  // días de la semana visible (ya resuelto con la prioridad de arriba).
  const construirHorarioEdit = useCallback((empId: string): Record<DiaKey, HorarioDia> => {
    const out = {} as Record<DiaKey, HorarioDia>;
    for (const d of DIAS) {
      const fechaDia = diaEnSemana(semanaLunes, d.jsDay);
      out[d.key] = efectivoDelDia(empId, d.jsDay, fechaDia);
    }
    return out;
  }, [semanaLunes, efectivoDelDia]);

  // El modal permite navegar de semana (onCambiarSemana → setSemanaLunes) sin
  // cerrarse. Si se cambia de semana con el modal abierto, hay que reconstruir
  // los 7 días editados para la semana nueva.
  useEffect(() => {
    if (!editandoHorarioId) return;
    setHorarioEdit(construirHorarioEdit(editandoHorarioId));
  }, [editandoHorarioId, semanaLunes, construirHorarioEdit]);

  // Guarda el horario editado como excepciones puntuales por fecha — SOLO
  // afecta los 7 días de la semana que se está viendo, nunca la plantilla base
  // recurrente (empleados_turnos_base), que sigue intacta para el resto de las
  // semanas.
  const guardarHorario = async (empleadoId: string, horario: Record<DiaKey, HorarioDia>) => {
    if (!canManage) return;
    setGuardandoHorarioId(empleadoId);

    const nuevasExcepciones = new Map(excepcionesSemana);
    const operaciones: Promise<any>[] = [];

    for (const d of DIAS) {
      const fechaDia = diaEnSemana(semanaLunes, d.jsDay);
      const editado = horario[d.key];
      const claveExc = `${empleadoId}|${fechaDia}`;
      const teniaExcepcion = excepcionesSemana.has(claveExc);

      // Lo que tendría ese día SIN una excepción propia (feriado o base).
      let sinExcepcion: HorarioDia;
      if (feriadosSemana.has(d.jsDay)) {
        const fer = feriadoHorariosSemana.get(`${empleadoId}|${d.jsDay}`);
        sinExcepcion = fer
          ? { trabaja: true, entrada: fer.entrada, salida: fer.salida, entrada2: fer.entrada2, salida2: fer.salida2 }
          : { trabaja: false, entrada: '', salida: '', entrada2: '', salida2: '' };
      } else {
        const base = turnosBase[empleadoId] ?? HORARIO_DEFAULT;
        sinExcepcion = {
          trabaja: base[d.trabajaKey],
          entrada: hhmm(base[d.entradaKey]),
          salida: hhmm(base[d.salidaKey]),
          entrada2: hhmm(base[d.entrada2Key] ?? ''),
          salida2: hhmm(base[d.salida2Key] ?? ''),
        };
      }

      const igualAlFallback =
        editado.trabaja === sinExcepcion.trabaja &&
        (!editado.trabaja ||
          (editado.entrada === sinExcepcion.entrada &&
            editado.salida === sinExcepcion.salida &&
            editado.entrada2 === sinExcepcion.entrada2 &&
            editado.salida2 === sinExcepcion.salida2));

      if (igualAlFallback) {
        if (teniaExcepcion) {
          operaciones.push(
            (supabase as any).from('empleados_horario_excepciones')
              .delete().eq('empleado_id', empleadoId).eq('fecha', fechaDia),
          );
          nuevasExcepciones.delete(claveExc);
        }
        continue;
      }

      operaciones.push(
        (supabase as any).from('empleados_horario_excepciones').upsert(
          {
            empleado_id: empleadoId,
            fecha: fechaDia,
            trabaja: editado.trabaja,
            hora_entrada: editado.trabaja ? editado.entrada : null,
            hora_salida: editado.trabaja ? editado.salida : null,
            // El segundo bloque solo se guarda si está completo; media carga
            // (entrada sin salida) equivale a no tener doble turno.
            hora_entrada_2: editado.trabaja && tieneDobleTurno(editado) ? editado.entrada2 : null,
            hora_salida_2: editado.trabaja && tieneDobleTurno(editado) ? editado.salida2 : null,
          },
          { onConflict: 'empleado_id,fecha' },
        ),
      );
      nuevasExcepciones.set(claveExc, editado);
    }

    await Promise.all(operaciones);
    setExcepcionesSemana(nuevasExcepciones);
    setEditandoHorarioId(null);
    setGuardandoHorarioId(null);
  };

  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'presentes' | 'sin_marcar' | 'ausentes'>('todos');
  const [filtroPuesto, setFiltroPuesto] = useState<string>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [marcandoId, setMarcandoId] = useState<string | null>(null);
  const [subiendoCertId, setSubiendoCertId] = useState<string | null>(null);
  const [empleadoModal, setEmpleadoModal] = useState<EmpleadoBase | null>(null);

  // Un empleado sin marcar que ese día de la semana NO trabaja pasa a "día
  // libre" y no se computa como pendiente. Se calcula en una capa derivada para
  // reaccionar a la carga asíncrona de turnosBase sin re-disparar la consulta de
  // fichajes. Una ausencia marcada a mano se respeta aunque no trabaje ese día.
  const diaSemana = useMemo(() => diaSemanaIso(fecha), [fecha]);
  const filasEfectivas = useMemo(() => {
    return filas.map((f) => {
      if (f.status !== 'sin_marcar') return f;
      return efectivoDelDia(f.emp.id, diaSemana, fecha).trabaja ? f : { ...f, status: 'dia_libre' as EstadoEmpleado };
    });
  }, [filas, diaSemana, fecha, efectivoDelDia]);

  const resumen = useMemo(() => {
    let ficharon = 0, ausentes = 0, sinMarcar = 0, vacaciones = 0, licencias = 0, feriadoLibre = 0, diaLibre = 0;
    for (const f of filasEfectivas) {
      if (f.status === 'fichado') ficharon++;
      else if (f.status === 'ausente') ausentes++;
      else if (f.status === 'sin_marcar') sinMarcar++;
      else if (f.status === 'vacaciones') vacaciones++;
      else if (f.status === 'licencia') licencias++;
      else if (f.status === 'dia_libre') diaLibre++;
      else feriadoLibre++;
    }
    return { ficharon, ausentes, sinMarcar, vacaciones, licencias, feriadoLibre, diaLibre };
  }, [filasEfectivas]);

  const puestos = useMemo(() => {
    const set = new Set<string>();
    for (const f of filasEfectivas) {
      const p = f.emp.lugar_trabajo?.trim();
      if (p) set.add(p);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [filasEfectivas]);

  const filasFiltradas = useMemo(() => {
    let base = filasEfectivas;
    if (filtroEstado === 'presentes') base = base.filter((f) => f.status === 'fichado');
    else if (filtroEstado === 'sin_marcar') base = base.filter((f) => f.status === 'sin_marcar');
    else if (filtroEstado === 'ausentes') base = base.filter((f) => f.status === 'ausente');

    if (filtroPuesto !== 'todos') base = base.filter((f) => (f.emp.lugar_trabajo?.trim() || '') === filtroPuesto);

    const q = normaliza(busqueda.trim());
    if (!q) return base;
    return base.filter((f) => normaliza([f.emp.nombre, f.emp.apellido].filter(Boolean).join(' ')).includes(q));
  }, [filasEfectivas, filtroEstado, filtroPuesto, busqueda]);

  // Horario de feriado por día de la semana para un empleado concreto (subset de
  // feriadoHorariosSemana), para pasárselo al HorarioCell.
  const horariosFeriadoDe = (empId: string) => {
    const m = new Map<number, HorarioFeriado>();
    feriadosSemana.forEach((_, jsDay) => {
      const h = feriadoHorariosSemana.get(`${empId}|${jsDay}`);
      if (h) m.set(jsDay, h);
    });
    return m;
  };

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
            El QR marca presente. Las inasistencias se cargan a mano — faltar al QR no es ausencia.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={() => setCargaManualAbierta(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ClipboardCheck className="h-4 w-4" />
              Cargar asistencia
            </button>
          )}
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

      {/* Dashboard de empleados: KPIs (faltas, consumos, adelantos) del período elegido más abajo */}
      <EmpleadosDashboard
        empleadosCount={filas.length}
        canConfigurePeriods={isAdmin || isDeveloper}
        hideFilter
        externalDateFrom={kpiDesde}
        externalDateTo={kpiHasta}
      />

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

      {/* Filtro de período + empleado para el resumen de abajo */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-500">Desde</label>
          <input
            type="date"
            value={kpiDesde}
            onChange={(e) => setKpiDesde(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-500">Hasta</label>
          <input
            type="date"
            value={kpiHasta}
            onChange={(e) => setKpiHasta(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-zinc-500">Empleado</label>
          <select
            value={kpiEmpleadoId}
            onChange={(e) => setKpiEmpleadoId(e.target.value)}
            className="w-full min-w-[180px] rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="todos">Todos los empleados</option>
            {filas.map(({ emp }) => (
              <option key={emp.id} value={emp.id}>
                {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
              </option>
            ))}
          </select>
        </div>
        {cargandoResumenPeriodo && (
          <span className="flex items-center gap-1.5 pb-2.5 text-xs text-zinc-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Calculando…
          </span>
        )}
      </div>

      {/* Resumen del período/empleado filtrado arriba */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <TarjetaResumen label="Ficharon" valor={resumenPeriodo.ficharon} color="emerald" icon={<Users className="h-4 w-4" />} />
        <TarjetaResumen label="Sin marcar" valor={resumenPeriodo.sinMarcar} color="amber" />
        <TarjetaResumen label="Ausentes" valor={resumenPeriodo.ausentes} color="red" />
        <TarjetaResumen label="Día libre" valor={resumenPeriodo.diaLibre} color="zinc" />
        <TarjetaResumen label="Vacaciones" valor={resumenPeriodo.vacaciones} color="sky" />
        <TarjetaResumen label="Licencias" valor={resumenPeriodo.licencias} color="red" />
        <TarjetaResumen label="Feriado libre" valor={resumenPeriodo.feriadoLibre} color="violet" />
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Filtros + búsqueda */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['todos', 'presentes', 'sin_marcar', 'ausentes'] as const).map((f) => (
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
                    : f === 'sin_marcar'
                    ? 'bg-amber-500 text-white'
                    : 'bg-[#c77a1f] text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {f === 'todos'
                ? `Todos (${filas.length})`
                : f === 'presentes'
                ? `Presentes (${resumen.ficharon})`
                : f === 'sin_marcar'
                ? `Sin marcar (${resumen.sinMarcar})`
                : `Ausentes (${resumen.ausentes})`}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            value={filtroPuesto}
            onChange={(e) => setFiltroPuesto(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white py-1.5 pl-3 pr-8 text-sm text-zinc-700 focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 sm:w-48"
          >
            <option value="todos">Todos los puestos</option>
            {puestos.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar empleado…"
              className="w-full rounded-lg border border-zinc-300 bg-white py-1.5 pl-9 pr-8 text-sm text-zinc-700 placeholder:text-zinc-400 focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            />
            {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              title="Limpiar"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          </div>
        </div>
      </div>

      {/* Tabla principal */}
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
        {cargando ? (
          <div className="flex items-center justify-center py-12 text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Cargando fichajes…
          </div>
        ) : filasFiltradas.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            {busqueda.trim() ? `Ningún empleado coincide con “${busqueda.trim()}”.` : 'Sin registros para este filtro.'}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-100 bg-zinc-50 text-[11px] font-semibold text-zinc-400 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-500">
                <th className="whitespace-nowrap px-4 py-3 text-left">Empleado</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Puesto</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">
                  <div className="flex items-center gap-1.5">
                    <span>Horario</span>
                    <button
                      type="button"
                      onClick={() => setSemanaLunes((s) => sumarDias(s, -7))}
                      className="rounded-md p-1 font-normal text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                      aria-label="Semana anterior"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="whitespace-nowrap text-sm font-normal tabular-nums text-zinc-400">
                      {ddmm(semanaLunes)}–{ddmm(sumarDias(semanaLunes, 6))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSemanaLunes((s) => sumarDias(s, 7))}
                      className="rounded-md p-1 font-normal text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                      aria-label="Semana siguiente"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    {semanaLunes !== lunesDeLaSemana(hoyIsoLocal()) && (
                      <button
                        type="button"
                        onClick={() => setSemanaLunes(lunesDeLaSemana(hoyIsoLocal()))}
                        className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        Hoy
                      </button>
                    )}
                  </div>
                </th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Estado</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Entrada → Salida</th>
                <th className="whitespace-nowrap px-4 py-3 text-left">Ausencia</th>
                {canManage && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {filasFiltradas.map(({ emp, status, fichajes, ausencia, licencia }) => {
                const fichajePrincipal = fichajes.find((f) => f.hora_entrada) ?? fichajes[0];
                const horario = turnosBase[emp.id];

                // Bloques esperados del día: excepción puntual de fecha >
                // feriado > horario base de ese día de la semana. Con doble
                // turno son dos, y las horas extra se calculan contra el bloque
                // de cada fichaje, no contra la jornada entera.
                const horarioEfectivoHoy = efectivoDelDia(emp.id, diaSemana, fecha);
                const bloquesHoy = horarioEfectivoHoy.trabaja
                  ? bloquesDelDia({
                      entrada: horarioEfectivoHoy.entrada,
                      salida: horarioEfectivoHoy.salida,
                      entrada2: horarioEfectivoHoy.entrada2,
                      salida2: horarioEfectivoHoy.salida2,
                    })
                  : [];
                // Fichajes a mostrar, en orden cronológico de turno.
                const fichajesVisibles = fichajes
                  .filter((f) => f.hora_entrada)
                  .sort((a, b) => (a.turno === b.turno ? 0 : a.turno === 'manana' ? -1 : 1));
                const hayDobleTurno = bloquesHoy.length > 1;
                // Minutos esperados del bloque de un fichaje concreto. Si el día
                // no está configurado por bloques, se cae a la jornada total.
                const minutosDelFichaje = (turno: string) => {
                  const bloque = bloquesHoy.find((b) => b.turno === turno);
                  if (bloque) return horaAMinutos(bloque.salida) - horaAMinutos(bloque.entrada);
                  return bloquesHoy.length > 0 ? minutosDeBloques(bloquesHoy) : null;
                };

                // Fondo y acento por estado
                const rowBg =
                  status === 'fichado'
                    ? fichajePrincipal?.estado === 'tarde'
                      ? 'bg-yellow-50 dark:bg-yellow-900/10'
                      : 'bg-emerald-50 dark:bg-emerald-900/10'
                    : status === 'ausente'
                    ? 'bg-red-50 dark:bg-red-900/10'
                    : status === 'sin_marcar'
                    ? 'bg-amber-50 dark:bg-amber-900/10'
                    : status === 'vacaciones'
                    ? 'bg-sky-50 dark:bg-sky-900/10'
                    : status === 'dia_libre'
                    ? 'bg-zinc-50 dark:bg-zinc-800/30'
                    : 'bg-violet-50 dark:bg-violet-900/10';

                return (
                  <tr key={emp.id} className={`transition-colors ${rowBg}`}>
                    {/* Empleado */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setEmpleadoModal(emp)}
                          title="Ver ficha del empleado"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 transition-colors hover:border-[#c77a1f] hover:text-[#c77a1f] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-[#e8a25c] dark:hover:text-[#e8a25c]"
                        >
                          <Contact className="h-3.5 w-3.5" />
                          Ver ficha
                        </button>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                          {[emp.nombre, emp.apellido].filter(Boolean).join(' ')}
                        </span>
                      </div>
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
                        autorizado={canManage}
                        jsDayActual={diaSemana}
                        semanaLunes={semanaLunes}
                        feriadosSemana={feriadosSemana}
                        horariosFeriado={horariosFeriadoDe(emp.id)}
                        excepciones={excepcionesDe(emp.id)}
                        onEditar={() => { setHorarioEdit(construirHorarioEdit(emp.id)); setEditandoHorarioId(emp.id); }}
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
                      {status === 'licencia' && <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">{licencia?.tipo === 'art' ? 'Licencia ART' : 'Licencia'}{licencia?.conCertificado === false ? ' (sin cert.)' : ''}</span>}
                      {status === 'feriado_libre' && <span className="inline-flex items-center rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">Feriado libre</span>}
                      {status === 'dia_libre' && <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-600 dark:bg-zinc-700/60 dark:text-zinc-300">Día libre</span>}
                      {status === 'sin_marcar' && <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Sin marcar</span>}
                      {status === 'ausente' && <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/40 dark:text-red-300">Ausente</span>}
                    </td>

                    {/* Entrada → Salida — una línea por bloque fichado. Con doble
                        turno hay dos fichajes en el mismo día y ambos importan. */}
                    <td className="px-4 py-3">
                      {fichajesVisibles.length === 0 ? (
                        <span className="font-mono text-sm font-semibold text-zinc-700 dark:text-zinc-200">—</span>
                      ) : (
                        <div className="space-y-1">
                          {fichajesVisibles.map((f) => {
                            const extra = horasExtra(f.hora_entrada, f.hora_salida, minutosDelFichaje(f.turno));
                            return (
                              <div key={f.id} className="flex items-center gap-1.5">
                                {hayDobleTurno && (
                                  <span className="w-10 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                                    {etiquetaTurno(f.turno as FichajeTurno)}
                                  </span>
                                )}
                                <span className="font-mono text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                                  {formatearHora(f.hora_entrada)}
                                </span>
                                {f.registro_manual && (
                                  <span
                                    title={`Entrada cargada a mano${f.registrado_por ? ` por ${f.registrado_por}` : ''} — sin respaldo de QR`}
                                    className="inline-flex cursor-default items-center rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                                  >
                                    Manual
                                  </span>
                                )}
                                {!f.hora_salida && (
                                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                                    No marcó salida
                                  </span>
                                )}
                                {f.hora_salida && (
                                  <>
                                    <span className="text-zinc-300 dark:text-zinc-600">→</span>
                                    <span className="font-mono text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                                      {formatearHora(f.hora_salida)}
                                    </span>
                                    {f.motivo_salida_temprana === 'enfermedad' && (
                                      <span title="Retiro por enfermedad" className="inline-flex cursor-default rounded-full p-1 bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300">
                                        <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
                                      </span>
                                    )}
                                    {f.motivo_salida_temprana === 'particular' && (
                                      <span title="Retiro por razones particulares" className="inline-flex cursor-default rounded-full p-1 bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300">
                                        <Home className="h-3.5 w-3.5" aria-hidden="true" />
                                      </span>
                                    )}
                                    {f.motivo_salida_temprana === 'fin_produccion' && (
                                      <span title="Fin de producción" className="inline-flex cursor-default rounded-full p-1 bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300">
                                        <Factory className="h-3.5 w-3.5" aria-hidden="true" />
                                      </span>
                                    )}
                                    {extra && (
                                      <span className="inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                                        {extra}
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })}
                          {hayDobleTurno && fichajesVisibles.length === 1 && (
                            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                              Falta fichar el turno{' '}
                              {fichajesVisibles[0].turno === 'manana' ? 'tarde' : 'mañana'}
                            </p>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Justificación / acción */}
                    <td className="px-4 py-3">
                      {status === 'ausente' ? (
                        canManage ? (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={ausencia?.justificacion ?? 'sin_certificado'}
                              onChange={(e) => handleJustificacion(emp.id, e.target.value as JustificacionAusencia)}
                              className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                            >
                              <option value="sin_certificado">Sin certificado</option>
                              <option value="con_certificado">Con certificado</option>
                              <option value="con_art">Con ART</option>
                            </select>
                            {ausencia?.justificacion === 'con_certificado' && (
                              <>
                                {ausencia.certificado_url && (
                                  <a
                                    href={ausencia.certificado_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Ver certificado"
                                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  >
                                    <FileCheck2 className="h-3.5 w-3.5" />
                                    Ver
                                  </a>
                                )}
                                <label
                                  title={ausencia.certificado_url ? 'Reemplazar certificado' : 'Adjuntar certificado'}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-semibold text-zinc-600 hover:border-[#c77a1f] hover:text-[#c77a1f] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                                >
                                  {subiendoCertId === emp.id
                                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    : <Paperclip className="h-3.5 w-3.5" />}
                                  {ausencia.certificado_url ? 'Cambiar' : 'Adjuntar'}
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    className="hidden"
                                    disabled={subiendoCertId === emp.id}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) subirCertificado(emp.id, file);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => deshacerAusencia(emp.id)}
                              disabled={marcandoId === emp.id}
                              title="Deshacer ausencia"
                              className="rounded p-1 text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600 disabled:opacity-40 dark:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
                            >
                              {marcandoId === emp.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                            <span>{JUSTIFICACION_LABELS[ausencia?.justificacion ?? 'sin_certificado']}</span>
                            {ausencia?.certificado_url && (
                              <a
                                href={ausencia.certificado_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Ver certificado"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                              >
                                <FileCheck2 className="h-3.5 w-3.5" />
                                Ver
                              </a>
                            )}
                          </div>
                        )
                      ) : status === 'sin_marcar' && canManage ? (
                        <button
                          type="button"
                          onClick={() => marcarAusente(emp.id)}
                          disabled={marcandoId === emp.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          {marcandoId === emp.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserX className="h-3.5 w-3.5" />}
                          Marcar ausente
                        </button>
                      ) : <span className="text-zinc-300 dark:text-zinc-600">—</span>}
                    </td>

                    {/* Acciones admin/developer */}
                    {canManage && (
                      <td className="px-4 py-3 text-right">
                        {fichajePrincipal && (
                          <button
                            type="button"
                            onClick={() => setFichajeAEliminar(fichajePrincipal.id)}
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

    {/* Carga manual de asistencia */}
    {cargaManualAbierta && (
      <CargaManualModal
        usuario={username}
        fechaSugerida={fecha}
        onClose={() => setCargaManualAbierta(false)}
        onCargado={() => cargarDatos(true)}
      />
    )}

    {/* Confirmación eliminar fichaje */}
    <ConfirmationModal
      isOpen={!!fichajeAEliminar}
      onClose={() => setFichajeAEliminar(null)}
      onConfirm={() => {
        if (fichajeAEliminar) eliminarFichaje(fichajeAEliminar);
      }}
      title="Eliminar fichaje"
      message="¿Eliminar este registro de fichaje?"
      confirmText="Eliminar"
      isDangerous
    />

    {/* Modal editar horarios */}
    {editandoHorarioId && (
      <HorarioModal
        empleado={filas.find((f) => f.emp.id === editandoHorarioId)?.emp ?? null}
        value={horarioEdit}
        onChange={setHorarioEdit}
        guardando={guardandoHorarioId === editandoHorarioId}
        onSave={() => guardarHorario(editandoHorarioId, horarioEdit)}
        onClose={() => setEditandoHorarioId(null)}
        semanaLunes={semanaLunes}
        onCambiarSemana={setSemanaLunes}
      />
    )}
    </>
  );
}

function TarjetaResumen({
  label, valor, color, icon,
}: {
  label: string; valor: number; color?: 'emerald' | 'red' | 'amber' | 'sky' | 'violet' | 'zinc'; icon?: React.ReactNode;
}) {
  const accent =
    color === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' :
    color === 'red'     ? 'text-red-600 dark:text-red-400' :
    color === 'amber'   ? 'text-amber-600 dark:text-amber-400' :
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

// ─── Carga manual de asistencia ──────────────────────────────────────────────
// Salida de emergencia para cuando el QR no se pudo usar (celular sin batería,
// sin señal, olvido). El servidor resuelve turno y puntualidad con las mismas
// reglas que el fichaje real y marca el registro como manual: acá solo se
// tipean DNI y hora de llegada.
function CargaManualModal({
  usuario, fechaSugerida, onClose, onCargado,
}: {
  usuario: string | null;
  fechaSugerida: string;
  onClose: () => void;
  onCargado: () => void;
}) {
  useLockBodyScroll(true);

  const [dni, setDni] = useState('');
  const [fecha, setFecha] = useState(fechaSugerida > hoyIsoLocal() ? hoyIsoLocal() : fechaSugerida);
  const [hora, setHora] = useState(() => horaAhoraLocal());
  const [sucursales, setSucursales] = useState<{ codigo: string; nombre: string }[]>([]);
  const [sucursalCodigo, setSucursalCodigo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ empleado: string; hora: string; turnoEtiqueta: string; estadoEtiqueta: string } | null>(null);

  useEffect(() => {
    (supabase as any)
      .from('sucursales')
      .select('codigo, nombre')
      .eq('activo', true)
      .order('nombre')
      .then(({ data }: { data: { codigo: string; nombre: string }[] | null }) => {
        setSucursales(data ?? []);
        setSucursalCodigo((actual) => actual || data?.[0]?.codigo || '');
      });
  }, []);

  const enviar = async () => {
    setGuardando(true);
    setError(null);
    setResultado(null);
    try {
      const res = await fetch('/api/fichaje/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario, dni: dni.trim(), fecha, hora, sucursal_codigo: sucursalCodigo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? 'No se pudo cargar la asistencia.');
        return;
      }
      setResultado(data);
      setDni('');
      onCargado();
    } catch {
      setError('No se pudo conectar con el servidor.');
    } finally {
      setGuardando(false);
    }
  };

  const puedeEnviar = dni.trim().length > 0 && !!hora && !!sucursalCodigo && !guardando;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6" onClick={onClose}>
        <div
          className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-900 dark:text-zinc-100">
              <ClipboardCheck className="h-5 w-5 text-[#c77a1f]" />
              Cargar asistencia
            </h2>
            <button type="button" onClick={onClose} className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 px-5 py-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Para cuando el empleado no pudo fichar con el QR. El turno y la puntualidad se
              calculan con su horario, igual que el fichaje real. Queda registrado como carga manual.
            </p>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">DNI del empleado</label>
              <input
                type="text"
                inputMode="numeric"
                value={dni}
                autoFocus
                onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => { if (e.key === 'Enter' && puedeEnviar) enviar(); }}
                placeholder="Ej. 30123456"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-800 focus:border-[#c77a1f] focus:outline-none focus:ring-1 focus:ring-[#c77a1f] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-500">Fecha</label>
                <input
                  type="date"
                  value={fecha}
                  max={hoyIsoLocal()}
                  onChange={(e) => setFecha(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-500">Hora de llegada</label>
                <input
                  type="time"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-500">Sucursal</label>
              <select
                value={sucursalCodigo}
                onChange={(e) => setSucursalCodigo(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {sucursales.map((s) => (
                  <option key={s.codigo} value={s.codigo}>{s.nombre}</option>
                ))}
              </select>
            </div>

            {error && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            {resultado && (
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                <p className="font-semibold">{resultado.empleado}</p>
                <p className="text-xs">
                  Entrada {resultado.hora} · turno {resultado.turnoEtiqueta.toLowerCase()} · {resultado.estadoEtiqueta.toLowerCase()}
                </p>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {resultado ? 'Cerrar' : 'Cancelar'}
            </button>
            <button
              type="button"
              onClick={enviar}
              disabled={!puedeEnviar}
              className="inline-flex items-center gap-2 rounded-lg bg-[#c77a1f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b06a16] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar entrada
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

// ─── Horario ─────────────────────────────────────────────────────────────────
// Tira de semana: 7 celdas L–D. Los días que trabaja van con tinte de marca,
// los libres apagados, y el día de la fecha seleccionada lleva un anillo. Debajo,
// el horario de ese día concreto. El lápiz abre el editor.
function HorarioCell({
  horario, autorizado, jsDayActual, semanaLunes, feriadosSemana, horariosFeriado, excepciones, onEditar,
}: {
  horario: HorarioBase;
  autorizado: boolean;
  jsDayActual: number;
  semanaLunes: string;
  feriadosSemana: Map<number, { fecha: string; descripcion: string }>;
  horariosFeriado: Map<number, HorarioFeriado>;
  excepciones: Map<number, HorarioDia>;
  onEditar: () => void;
}) {
  // Texto del horario de un día resuelto desde HorarioBase, incluyendo el
  // segundo bloque si ese día es doble turno.
  const textoBase = (d: (typeof DIAS)[number]) =>
    textoHorario({
      trabaja: true,
      entrada: hhmm(horario[d.entradaKey]),
      salida: hhmm(horario[d.salidaKey]),
      entrada2: hhmm(horario[d.entrada2Key] ?? ''),
      salida2: hhmm(horario[d.salida2Key] ?? ''),
    });
  const textoFeriado = (f: HorarioFeriado) => textoHorario({ trabaja: true, ...f });

  const diaActual = DIAS.find((d) => d.jsDay === jsDayActual);
  const numeroDiaActual = Number(diaEnSemana(semanaLunes, jsDayActual).split('-')[2]);
  const feriadoHoy = feriadosSemana.get(jsDayActual);        // ¿el día activo es feriado?
  const horarioFeriadoHoy = horariosFeriado.get(jsDayActual); // ¿y lo trabaja?
  const excepcionHoy = excepciones.get(jsDayActual);          // ¿tiene una excepción puntual esta fecha?

  // Horario del día activo: excepción puntual > feriado > horario semanal.
  const horasHoy = excepcionHoy
    ? (excepcionHoy.trabaja ? textoHorario(excepcionHoy) : null)
    : feriadoHoy
    ? (horarioFeriadoHoy ? textoFeriado(horarioFeriadoHoy) : null)
    : (diaActual && horario[diaActual.trabajaKey] ? textoBase(diaActual) : null);

  return (
    <div className="flex items-center gap-2.5">
      <div>
        <div className="flex gap-1">
          {DIAS.map((d) => {
            const esActual = d.jsDay === jsDayActual;
            const feriadoDia = feriadosSemana.get(d.jsDay);      // ¿este día de la semana cae feriado?
            const trabajaFeriado = horariosFeriado.get(d.jsDay);
            const excepcionDia = excepciones.get(d.jsDay);        // ¿este día tiene excepción puntual?
            // Prioridad: excepción puntual > feriado > patrón semanal. El color va
            // gris (libre) / naranja (trabaja) como siempre; el ✨ avisa feriado y
            // el punto avisa excepción puntual de esa fecha.
            const trabajaEsteDia = excepcionDia ? excepcionDia.trabaja : feriadoDia ? !!trabajaFeriado : horario[d.trabajaKey];
            const fechaDia = diaEnSemana(semanaLunes, d.jsDay);
            const tip = excepcionDia
              ? `${d.corto} ${ddmm(fechaDia)}\n${excepcionDia.trabaja ? `Trabaja ${textoHorario(excepcionDia)}` : 'Libre'}`
              : feriadoDia
              ? `Feriado — ${feriadoDia.descripcion} (${ddmm(feriadoDia.fecha)})\n${trabajaFeriado ? `Trabaja ${textoFeriado(trabajaFeriado)}` : 'No le toca trabajar (libre)'}`
              : trabajaEsteDia
              ? `${d.corto} ${ddmm(fechaDia)}: ${textoBase(d)}`
              : `${d.corto} ${ddmm(fechaDia)}: libre`;
            return (
              <Tooltip key={d.key} content={tip}>
                <span
                  className={`relative flex h-8 w-6 flex-col items-center justify-center rounded-md leading-none transition-colors ${
                    trabajaEsteDia
                      ? 'bg-[#c77a1f]/15 text-[#c77a1f] dark:bg-[#c77a1f]/25 dark:text-[#e8a25c]'
                      : 'bg-zinc-100 text-zinc-300 dark:bg-zinc-800 dark:text-zinc-600'
                  } ${esActual ? 'ring-2 ring-[#c77a1f] ring-offset-1 ring-offset-white dark:ring-[#e8a25c] dark:ring-offset-zinc-900' : ''}`}
                >
                  <span className="text-[9px] font-bold">{d.corto[0]}</span>
                  <span className="text-[9px] font-normal tabular-nums opacity-80">{Number(fechaDia.split('-')[2])}</span>
                  {feriadoDia && (
                    <Sparkles className="absolute -right-1.5 -top-1.5 h-3 w-3 fill-violet-500 text-violet-500 dark:fill-violet-400 dark:text-violet-400" />
                  )}
                </span>
              </Tooltip>
            );
          })}
        </div>
        <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
          {feriadoHoy && (
            <Tooltip
              content={`Feriado — ${feriadoHoy.descripcion}\n${horarioFeriadoHoy ? `Trabaja ${textoFeriado(horarioFeriadoHoy)}` : 'No le toca trabajar (libre)'}`}
              className="mr-1 align-middle"
            >
              <span className="inline-flex items-center gap-0.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-violet-700 dark:bg-violet-900/50 dark:text-violet-300">
                <Sparkles className="h-2.5 w-2.5" /> Feriado
              </span>
            </Tooltip>
          )}
          {diaActual?.corto} <span className="font-normal tabular-nums">{numeroDiaActual}</span>{' '}
          {horasHoy ? (
            <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-200">{horasHoy}</span>
          ) : (
            <span className="text-zinc-400 dark:text-zinc-500">libre</span>
          )}
        </p>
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
  empleado, value, onChange, guardando, onSave, onClose, semanaLunes, onCambiarSemana,
}: {
  empleado: { nombre: string; apellido: string | null } | null;
  value: Record<DiaKey, HorarioDia>;
  onChange: (next: Record<DiaKey, HorarioDia>) => void;
  guardando: boolean;
  onSave: () => void;
  onClose: () => void;
  semanaLunes: string;
  onCambiarSemana: (next: string) => void;
}) {
  // Los hooks van ANTES del early return: si no, el orden de hooks cambia entre
  // renders con y sin empleado (react-hooks/rules-of-hooks).
  const [horarioTodos, setHorarioTodos] = useState({ entrada: '06:00', salida: '14:00' });
  // Con el modal abierto el scroll tiene que quedarse adentro del modal, no
  // mover la tabla de fondo.
  useLockBodyScroll(Boolean(empleado));

  if (!empleado) return null;
  const set = (dia: DiaKey, patch: Partial<HorarioDia>) => onChange({ ...value, [dia]: { ...value[dia], ...patch } });
  const nombre = [empleado.nombre, empleado.apellido].filter(Boolean).join(' ');

  const aplicarATodos = () => {
    const next = { ...value };
    for (const d of DIAS) {
      next[d.key] = { ...next[d.key], entrada: horarioTodos.entrada, salida: horarioTodos.salida };
    }
    onChange(next);
  };

  const inputHora = 'w-32 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-zinc-700 focus:border-[#c77a1f] focus:outline-none disabled:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:disabled:bg-zinc-900';

  // Alta/baja del segundo bloque de un día. Al activarlo se propone un horario
  // de tarde por defecto para que el encargado no arranque de cero.
  const toggleDoble = (dia: DiaKey) => {
    const actual = value[dia];
    set(dia, tieneDobleTurno(actual)
      ? { entrada2: '', salida2: '' }
      : { entrada2: '16:00', salida2: '20:00' });
  };

  const filaDia = (d: (typeof DIAS)[number]) => {
    const dia = value[d.key];
    const trabaja = dia.trabaja;
    const doble = tieneDobleTurno(dia);
    const numeroDia = Number(diaEnSemana(semanaLunes, d.jsDay).split('-')[2]);
    return (
      <div
        key={d.key}
        className={`rounded-lg border px-3 py-2 transition-colors ${
          trabaja ? 'border-zinc-200 dark:border-zinc-700' : 'border-zinc-100 dark:border-zinc-800'
        }`}
      >
        <div className="flex items-center gap-2">
          {/* Prefijo de ancho fijo (36 + gap 8 + 64 = 108px): el bloque del 2°
              turno usa el mismo ancho para que los inputs queden alineados. */}
          <button
            type="button"
            role="switch"
            aria-checked={trabaja}
            onClick={() => set(d.key, { trabaja: !trabaja })}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
              trabaja ? 'bg-[#c77a1f]' : 'bg-zinc-200 dark:bg-zinc-700'
            }`}
          >
            <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${trabaja ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
          </button>
          <span className={`w-16 shrink-0 whitespace-nowrap text-sm font-semibold ${trabaja ? 'text-zinc-700 dark:text-zinc-200' : 'text-zinc-400 dark:text-zinc-500'}`}>
            {d.corto} <span className="font-normal tabular-nums text-zinc-400 dark:text-zinc-500">{numeroDia}</span>
          </span>
          <div className={`flex items-center gap-2 ${trabaja ? '' : 'opacity-50'}`}>
            <input
              type="time"
              value={hhmm(dia.entrada)}
              onChange={(e) => set(d.key, { entrada: e.target.value })}
              disabled={!trabaja}
              className={inputHora}
            />
            <span className="text-xs text-zinc-400">a</span>
            <input
              type="time"
              value={hhmm(dia.salida)}
              onChange={(e) => set(d.key, { salida: e.target.value })}
              disabled={!trabaja}
              className={inputHora}
            />
          </div>
          <button
            type="button"
            onClick={() => toggleDoble(d.key)}
            disabled={!trabaja}
            title={doble ? 'Quitar el segundo turno' : 'Agregar un segundo turno ese día'}
            aria-label={doble ? 'Quitar el segundo turno' : 'Agregar un segundo turno'}
            className={`ml-auto shrink-0 whitespace-nowrap rounded-md px-2 py-1.5 text-[11px] font-semibold leading-none transition-colors disabled:opacity-40 ${
              doble
                ? 'bg-[#c77a1f]/15 text-[#c77a1f] hover:bg-[#c77a1f]/25 dark:bg-[#c77a1f]/25 dark:text-[#e8a25c]'
                : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700'
            }`}
          >
            {doble ? '− 2°' : '+ 2°'}
          </button>
        </div>

        {trabaja && doble && (
          <div className="mt-1.5 flex items-center gap-2">
            <span className="w-[108px] shrink-0 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              2° turno
            </span>
            <input
              type="time"
              value={hhmm(dia.entrada2)}
              onChange={(e) => set(d.key, { entrada2: e.target.value })}
              className={inputHora}
            />
            <span className="text-xs text-zinc-400">a</span>
            <input
              type="time"
              value={hhmm(dia.salida2)}
              onChange={(e) => set(d.key, { salida2: e.target.value })}
              className={inputHora}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6"
        onClick={onClose}
      >
        {/* max-h + flex-col: el cuerpo scrollea solo y el header/footer quedan
            fijos. Sin esto, con 7 días (más los que tengan 2° turno) el modal
            excedía el viewport y se recortaba. */}
        <div
          className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900 sm:max-h-[calc(100dvh-3rem)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <div>
              <p className="text-[10px] font-semibold text-zinc-400">Horarios</p>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{nombre}</h2>
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onCambiarSemana(sumarDias(semanaLunes, -7))}
                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                  aria-label="Semana anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="whitespace-nowrap text-sm font-normal tabular-nums text-zinc-400 dark:text-zinc-500">
                  {ddmm(semanaLunes)}–{ddmm(sumarDias(semanaLunes, 6))}
                </span>
                <button
                  type="button"
                  onClick={() => onCambiarSemana(sumarDias(semanaLunes, 7))}
                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                  aria-label="Semana siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                {semanaLunes !== lunesDeLaSemana(hoyIsoLocal()) && (
                  <button
                    type="button"
                    onClick={() => onCambiarSemana(lunesDeLaSemana(hoyIsoLocal()))}
                    className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    Hoy
                  </button>
                )}
              </div>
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

          {/* Cuerpo — única zona scrolleable del modal */}
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-5">
            <p className="text-[10px] text-zinc-400">
              Los cambios de esta pantalla aplican solo a la semana {ddmm(semanaLunes)}–{ddmm(sumarDias(semanaLunes, 6))}, no a otras semanas.
            </p>
            <p className="pt-1 text-[10px] font-semibold text-zinc-400">Horario predeterminado</p>
            <div className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-700">
              <input
                type="time"
                value={horarioTodos.entrada}
                onChange={(e) => setHorarioTodos((h) => ({ ...h, entrada: e.target.value }))}
                className="w-32 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              />
              <span className="text-xs text-zinc-400">a</span>
              <input
                type="time"
                value={horarioTodos.salida}
                onChange={(e) => setHorarioTodos((h) => ({ ...h, salida: e.target.value }))}
                className="w-32 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums text-zinc-700 focus:border-[#c77a1f] focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              />
              <button
                type="button"
                onClick={aplicarATodos}
                className="ml-auto rounded-md bg-zinc-100 px-2.5 py-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                Aplicar a todos
              </button>
            </div>

            <p className="pt-1 text-[10px] font-semibold text-zinc-400">Horario por día</p>
            <div className="space-y-1.5">
              {DIAS.map((d) => filaDia(d))}
            </div>
            <p className="text-[10px] text-zinc-400">
              Los días en “Libre” no se cuentan como ausencia.
            </p>
          </div>

          {/* Footer */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-zinc-100 bg-zinc-50/50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/40">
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
