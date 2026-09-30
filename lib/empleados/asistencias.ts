import { supabase } from '@/lib/supabase';

/**
 * Fuente ÚNICA del estado de asistencia día por día de un empleado.
 *
 * Antes esta lógica vivía sólo dentro del modal de Asistencias de
 * app/empleados/components/EmployeeProfilePanel.tsx, y Contabilidad calculaba
 * lo suyo por su cuenta consultando otras tablas — por eso los números no
 * coincidían. Cualquier consumidor nuevo (contabilidad, PDFs, reportes) debe
 * usar esto y NO reimplementar el cruce de tablas.
 */

export type AsistenciaEstado =
  | 'presente'
  | 'tarde'
  | 'falta'
  | 'sin_marcar'
  | 'feriado_trabajado'
  | 'feriado_libre'
  | 'vacaciones'
  | 'licencia'
  | 'libre';

export type TipoLicencia = 'enfermedad' | 'art' | 'otra';

export const LICENCIA_LABELS: Record<string, string> = {
  enfermedad: 'Licencia por enfermedad',
  art: 'Licencia ART',
  otra: 'Licencia',
};

export type JustificacionAusencia = 'sin_certificado' | 'con_certificado' | 'con_art';

export const JUSTIFICACION_LABELS: Record<string, string> = {
  sin_certificado: 'Sin certificado',
  con_certificado: 'Con certificado',
  con_art: 'Con ART',
};

export interface AsistenciaDia {
  fecha: string; // 'YYYY-MM-DD'
  jsDay: number; // 0=dom … 6=sáb
  estado: AsistenciaEstado;
  entrada: string | null;
  salida: string | null;
  trabajadoMin: number;
  extraMin: number;
  sinSalida: boolean;
  detalle: string | null;
  /** Justificación cruda de empleados_ausencias, sólo cuando estado === 'falta'. */
  justificacion: JustificacionAusencia | null;
  /** Tipo crudo de empleados_licencias, sólo cuando estado === 'licencia'. */
  tipoLicencia: TipoLicencia | null;
  /** Si la licencia tiene certificado; sólo cuando estado === 'licencia'. */
  licenciaConCertificado: boolean | null;
}

export interface ResumenAsistencias {
  presentes: number;
  tardes: number;
  /** Faltas del período. Incluye los días de licencia: una licencia ES una falta. */
  faltas: number;
  faltasConCert: number;
  faltasSinCert: number;
  faltasArt: number;
  feriadosTrabajados: number;
  vacaciones: number;
  licencias: number;
  /** Días de licencia SIN certificado. Ya contados dentro de `faltasSinCert`. */
  licenciasSinCert: number;
  sinMarcar: number;
  extraMin: number;
  /** Fechas ISO de los días de vacaciones dentro del período. */
  vacacionesFechas: string[];
  /** Fechas ISO de los días de licencia dentro del período. */
  licenciasFechas: string[];
}

const JORNADA_MIN = 7 * 60;

/**
 * Una licencia ES una falta; el tipo y el certificado sólo deciden en qué
 * columna del resumen cae. Regla de negocio confirmada: falta y licencia son lo
 * mismo, y por eso ambas anulan el presentismo (ver lib/empleados/presentismo.ts).
 */
export function clasificarLicenciaComoFalta(
  tipo: TipoLicencia | null,
  conCertificado: boolean | null,
): JustificacionAusencia {
  if (tipo === 'art') return 'con_art';
  return conCertificado === false ? 'sin_certificado' : 'con_certificado';
}

const TRABAJA_KEY_POR_JSDAY: Record<number, string> = {
  0: 'trabaja_domingo',
  1: 'trabaja_lunes',
  2: 'trabaja_martes',
  3: 'trabaja_miercoles',
  4: 'trabaja_jueves',
  5: 'trabaja_viernes',
  6: 'trabaja_sabado',
};

const toIsoDate = (year: number, monthZeroBased: number, day: number) =>
  `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const normalizeDateOnly = (value: unknown): string => {
  if (!value) return '';
  return String(value).split('T')[0];
};

const fichajeMinutos = (entrada?: string | null, salida?: string | null) => {
  if (!entrada || !salida) return 0;
  return Math.max(0, Math.round((new Date(salida).getTime() - new Date(entrada).getTime()) / 60000));
};

export const getCalendarMonthRange = (year: number, monthZeroBased: number) => {
  const lastDay = new Date(year, monthZeroBased + 1, 0).getDate();
  return {
    from: toIsoDate(year, monthZeroBased, 1),
    to: toIsoDate(year, monthZeroBased, lastDay),
  };
};

interface FichajeDia {
  entrada: string | null;
  salida: string | null;
  trabajadoMin: number;
  tarde: boolean;
  sinSalida: boolean;
}

/**
 * Arma la tabla día por día del período para uno o varios empleados, cruzando
 * fichajes (QR), ausencias cargadas a mano, feriados (y si el empleado los
 * trabaja), vacaciones, licencias programadas y el turno base (para distinguir "día libre" de
 * "sin marcar"). No incluye días futuros: todavía no tienen estado real.
 */
export async function buildAsistenciasDias(
  empleadoIds: string[],
  from: string,
  to: string,
): Promise<Map<string, AsistenciaDia[]>> {
  const result = new Map<string, AsistenciaDia[]>();
  if (empleadoIds.length === 0) return result;

  const supabaseAny = supabase as any;

  const [fichajesRes, ausenciasRes, feriadosRes, vacacionesRes, licenciasRes, turnosRes] = await Promise.all([
    supabaseAny
      .from('empleados_fichajes')
      .select('empleado_id, fecha, estado, hora_entrada, hora_salida')
      .in('empleado_id', empleadoIds)
      .gte('fecha', from)
      .lte('fecha', to),
    supabaseAny
      .from('empleados_ausencias')
      .select('empleado_id, fecha, justificacion')
      .in('empleado_id', empleadoIds)
      .gte('fecha', from)
      .lte('fecha', to),
    supabaseAny.from('feriados').select('id, fecha, descripcion').gte('fecha', from).lte('fecha', to),
    supabaseAny
      .from('empleados_vacaciones')
      .select('empleado_id, fecha_inicio, fecha_fin')
      .in('empleado_id', empleadoIds),
    supabaseAny
      .from('empleados_licencias')
      .select('empleado_id, fecha_inicio, fecha_fin, tipo, con_certificado')
      .in('empleado_id', empleadoIds),
    supabaseAny.from('empleados_turnos_base').select('*').in('empleado_id', empleadoIds),
  ]);

  if (fichajesRes.error) throw fichajesRes.error;
  if (ausenciasRes.error) throw ausenciasRes.error;
  if (feriadosRes.error) throw feriadosRes.error;
  if (vacacionesRes.error) throw vacacionesRes.error;
  if (licenciasRes.error) throw licenciasRes.error;
  if (turnosRes.error) throw turnosRes.error;

  const feriados = (feriadosRes.data || []) as Array<{ id: string; fecha: string; descripcion: string }>;
  const feriadoPorFecha = new Map<string, string>();
  for (const f of feriados) feriadoPorFecha.set(normalizeDateOnly(f.fecha), f.descripcion);

  // Feriados que cada empleado trabaja (feriados_empleados) → empleado -> fechas.
  const feriadoTrabajaPorEmpleado = new Map<string, Set<string>>();
  if (feriados.length > 0) {
    const feriadosEmpRes = await supabaseAny
      .from('feriados_empleados')
      .select('empleado_id, feriado_id')
      .in('empleado_id', empleadoIds)
      .in('feriado_id', feriados.map((f) => f.id));
    if (feriadosEmpRes.error) throw feriadosEmpRes.error;
    const fechaPorId = new Map(feriados.map((f) => [f.id, normalizeDateOnly(f.fecha)]));
    for (const row of (feriadosEmpRes.data || []) as Array<{ empleado_id: string; feriado_id: string }>) {
      const fecha = fechaPorId.get(row.feriado_id);
      if (!fecha) continue;
      const set = feriadoTrabajaPorEmpleado.get(row.empleado_id) || new Set<string>();
      set.add(fecha);
      feriadoTrabajaPorEmpleado.set(row.empleado_id, set);
    }
  }

  // Fichajes agregados por empleado+fecha (un empleado puede tener más de un turno).
  const fichajesPorEmpleado = new Map<string, Map<string, FichajeDia>>();
  for (const f of (fichajesRes.data || []) as any[]) {
    const porFecha = fichajesPorEmpleado.get(f.empleado_id) || new Map<string, FichajeDia>();
    const key = normalizeDateOnly(f.fecha);
    const cur = porFecha.get(key) || {
      entrada: null,
      salida: null,
      trabajadoMin: 0,
      tarde: false,
      sinSalida: false,
    };
    if (f.hora_entrada && (!cur.entrada || new Date(f.hora_entrada) < new Date(cur.entrada))) {
      cur.entrada = f.hora_entrada;
    }
    if (f.hora_salida && (!cur.salida || new Date(f.hora_salida) > new Date(cur.salida))) {
      cur.salida = f.hora_salida;
    }
    cur.trabajadoMin += fichajeMinutos(f.hora_entrada, f.hora_salida);
    if (f.estado === 'tarde') cur.tarde = true;
    if (f.hora_entrada && !f.hora_salida) cur.sinSalida = true;
    porFecha.set(key, cur);
    fichajesPorEmpleado.set(f.empleado_id, porFecha);
  }

  const ausenciasPorEmpleado = new Map<string, Map<string, string>>();
  for (const a of (ausenciasRes.data || []) as any[]) {
    const porFecha = ausenciasPorEmpleado.get(a.empleado_id) || new Map<string, string>();
    porFecha.set(normalizeDateOnly(a.fecha), String(a.justificacion || 'sin_certificado'));
    ausenciasPorEmpleado.set(a.empleado_id, porFecha);
  }

  const vacacionesPorEmpleado = new Map<string, Array<{ inicio: string; fin: string }>>();
  for (const v of (vacacionesRes.data || []) as any[]) {
    const list = vacacionesPorEmpleado.get(v.empleado_id) || [];
    list.push({ inicio: normalizeDateOnly(v.fecha_inicio), fin: normalizeDateOnly(v.fecha_fin) });
    vacacionesPorEmpleado.set(v.empleado_id, list);
  }

  const licenciasPorEmpleado = new Map<
    string,
    Array<{ inicio: string; fin: string; tipo: TipoLicencia; conCertificado: boolean }>
  >();
  for (const l of (licenciasRes.data || []) as any[]) {
    const list = licenciasPorEmpleado.get(l.empleado_id) || [];
    list.push({
      inicio: normalizeDateOnly(l.fecha_inicio),
      fin: normalizeDateOnly(l.fecha_fin),
      tipo: (l.tipo || 'enfermedad') as TipoLicencia,
      conCertificado: l.con_certificado !== false,
    });
    licenciasPorEmpleado.set(l.empleado_id, list);
  }

  const turnoPorEmpleado = new Map<string, Record<string, any>>();
  for (const t of (turnosRes.data || []) as any[]) turnoPorEmpleado.set(t.empleado_id, t);

  // No mostramos días futuros: no tienen estado real todavía.
  const now = new Date();
  const hoyIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const hasta = to > hoyIso ? hoyIso : to;

  for (const empleadoId of empleadoIds) {
    const dias: AsistenciaDia[] = [];
    const fichajesPorFecha = fichajesPorEmpleado.get(empleadoId);
    const ausenciaPorFecha = ausenciasPorEmpleado.get(empleadoId);
    const vacRanges = vacacionesPorEmpleado.get(empleadoId) || [];
    const licRanges = licenciasPorEmpleado.get(empleadoId) || [];
    const feriadoTrabajaFechas = feriadoTrabajaPorEmpleado.get(empleadoId);
    const turno = turnoPorEmpleado.get(empleadoId) || null;

    if (from <= hasta) {
      const cur = new Date(`${from}T00:00:00`);
      const fin = new Date(`${hasta}T00:00:00`);
      while (cur <= fin) {
        const iso = toIsoDate(cur.getFullYear(), cur.getMonth(), cur.getDate());
        const jsDay = cur.getDay();
        const fich = fichajesPorFecha?.get(iso);
        const feriadoDesc = feriadoPorFecha.get(iso);
        const ausJust = ausenciaPorFecha?.get(iso);
        const enVacaciones = vacRanges.some((r) => iso >= r.inicio && iso <= r.fin);
        const licencia = licRanges.find((r) => iso >= r.inicio && iso <= r.fin) || null;
        const trabajaEsteDia = turno ? turno[TRABAJA_KEY_POR_JSDAY[jsDay]] !== false : true;

        const trabajadoMin = fich?.trabajadoMin ?? 0;
        const extraMin = Math.max(0, trabajadoMin - JORNADA_MIN);

        let estado: AsistenciaEstado;
        let detalle: string | null = null;
        let justificacion: JustificacionAusencia | null = null;
        let tipoLicencia: TipoLicencia | null = null;
        let licenciaConCertificado: boolean | null = null;

        if (enVacaciones) {
          estado = 'vacaciones';
        } else if (licencia) {
          estado = 'licencia';
          tipoLicencia = licencia.tipo;
          licenciaConCertificado = licencia.conCertificado;
          const base = LICENCIA_LABELS[licencia.tipo] ?? LICENCIA_LABELS.otra;
          detalle = `${base} (${licencia.conCertificado ? 'con certificado' : 'sin certificado'})`;
        } else if (feriadoDesc) {
          detalle = feriadoDesc;
          if (feriadoTrabajaFechas?.has(iso) || fich?.entrada) estado = 'feriado_trabajado';
          else estado = 'feriado_libre';
        } else if (fich?.entrada) {
          estado = fich.tarde ? 'tarde' : 'presente';
        } else if (ausJust) {
          estado = 'falta';
          justificacion = ausJust as JustificacionAusencia;
          detalle = JUSTIFICACION_LABELS[ausJust] ?? null;
        } else if (!trabajaEsteDia) {
          estado = 'libre';
        } else {
          estado = 'sin_marcar';
        }

        dias.push({
          fecha: iso,
          jsDay,
          estado,
          entrada: fich?.entrada ?? null,
          salida: fich?.salida ?? null,
          trabajadoMin,
          extraMin,
          sinSalida: fich?.sinSalida ?? false,
          detalle,
          justificacion,
          tipoLicencia,
          licenciaConCertificado,
        });
        cur.setDate(cur.getDate() + 1);
      }
    }

    result.set(empleadoId, dias);
  }

  return result;
}

/** Agrega los días de un empleado a los contadores que muestran ficha y contabilidad. */
export function resumirAsistencias(dias: AsistenciaDia[]): ResumenAsistencias {
  const r: ResumenAsistencias = {
    presentes: 0,
    tardes: 0,
    faltas: 0,
    faltasConCert: 0,
    faltasSinCert: 0,
    faltasArt: 0,
    feriadosTrabajados: 0,
    vacaciones: 0,
    licencias: 0,
    licenciasSinCert: 0,
    sinMarcar: 0,
    extraMin: 0,
    vacacionesFechas: [],
    licenciasFechas: [],
  };
  for (const d of dias) {
    if (d.estado === 'presente' || d.estado === 'tarde') r.presentes += 1;
    if (d.estado === 'tarde') r.tardes += 1;
    if (d.estado === 'falta') {
      r.faltas += 1;
      if (d.justificacion === 'con_certificado') r.faltasConCert += 1;
      else if (d.justificacion === 'con_art') r.faltasArt += 1;
      else r.faltasSinCert += 1;
    }
    if (d.estado === 'feriado_trabajado') r.feriadosTrabajados += 1;
    if (d.estado === 'vacaciones') {
      r.vacaciones += 1;
      r.vacacionesFechas.push(d.fecha);
    }
    if (d.estado === 'licencia') {
      r.licencias += 1;
      r.licenciasFechas.push(d.fecha);
      if (d.licenciaConCertificado === false) r.licenciasSinCert += 1;
      // Una licencia cuenta como falta, igual que una ausencia cargada a mano.
      r.faltas += 1;
      const justificacion = clasificarLicenciaComoFalta(d.tipoLicencia, d.licenciaConCertificado);
      if (justificacion === 'con_certificado') r.faltasConCert += 1;
      else if (justificacion === 'con_art') r.faltasArt += 1;
      else r.faltasSinCert += 1;
    }
    if (d.estado === 'sin_marcar') r.sinMarcar += 1;
    r.extraMin += d.extraMin;
  }
  return r;
}
