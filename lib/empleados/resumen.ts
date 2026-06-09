import { supabase } from '@/lib/supabase';
import { formatDateDisplay } from '@/app/empleados/utils';

/**
 * Fuente única del resumen general de personal (mismo cálculo que el reporte PDF de empleados).
 * Antes vivía sólo dentro de app/empleados/components/EmpleadosDashboard.tsx.
 * Lo usa la subsección Empleados de Contabilidad (y queda disponible para deduplicar el PDF).
 */

export interface EmpleadoResumenRow {
  empleado: string;
  totalGenerado: number;
  totalDescontado: number;
  faltasConCert: number;
  faltasSinCert: number;
  art: number;
  presentismo: 'SI' | 'NO';
  llegadasTarde: number;
  feriados: number;
  vacaciones: number;
  vacacionesDetalle: string;
}

export interface EmpleadoResumenTotals {
  totalGenerado: number;
  totalDescontado: number;
  faltasConCert: number;
  faltasSinCert: number;
  art: number;
  llegadasTarde: number;
  feriados: number;
  vacaciones: number;
}

export interface EmpleadosResumenResult {
  rows: EmpleadoResumenRow[];
  totals: EmpleadoResumenTotals;
}

const formatEmpleadoName = (nombre: string, apellido: string | null) =>
  apellido ? `${apellido}, ${nombre}` : nombre;

const formatVacacionesRange = (dates: string[]) => {
  if (!dates.length) return '-';
  const sorted = [...new Set(dates)].sort((a, b) => a.localeCompare(b));
  return `Desde ${formatDateDisplay(sorted[0])} hasta ${formatDateDisplay(sorted[sorted.length - 1])}`;
};

export async function buildEmpleadosResumen(from: string, to: string): Promise<EmpleadosResumenResult> {
  const supabaseAny = supabase as any;

  const [empleadosRes, consumosRes, valesRes, planillaRes] = await Promise.all([
    supabaseAny
      .from('empleados')
      .select('id, nombre, apellido')
      .order('apellido', { ascending: true })
      .order('nombre', { ascending: true }),
    supabaseAny.from('empleados_consumos').select('empleado_id, monto').gte('fecha', from).lte('fecha', to),
    supabaseAny.from('empleados_vales').select('empleado_id, monto, tipo').gte('fecha', from).lte('fecha', to),
    supabaseAny
      .from('empleados_planilla_dias')
      .select('empleado_id, tipo, fecha')
      .gte('fecha', from)
      .lte('fecha', to),
  ]);

  if (empleadosRes.error) throw empleadosRes.error;
  if (consumosRes.error) throw consumosRes.error;
  if (valesRes.error) throw valesRes.error;
  if (planillaRes.error) throw planillaRes.error;

  const rowsMap = new Map<
    string,
    {
      empleado: string;
      totalGenerado: number;
      totalDescontado: number;
      faltasConCert: number;
      faltasSinCert: number;
      art: number;
      presentismo: 'SI' | 'NO';
      llegadasTarde: number;
      feriados: number;
      vacaciones: number;
      vacacionesDetalle: string;
      vacacionesFechas: string[];
    }
  >();

  (empleadosRes.data || []).forEach((emp: any) => {
    rowsMap.set(emp.id, {
      empleado: formatEmpleadoName(emp.nombre || '', emp.apellido || null),
      totalGenerado: 0,
      totalDescontado: 0,
      faltasConCert: 0,
      faltasSinCert: 0,
      art: 0,
      presentismo: 'SI',
      llegadasTarde: 0,
      feriados: 0,
      vacaciones: 0,
      vacacionesDetalle: '-',
      vacacionesFechas: [],
    });
  });

  (consumosRes.data || []).forEach((c: any) => {
    const row = rowsMap.get(c.empleado_id);
    if (!row) return;
    row.totalGenerado += Number(c.monto || 0);
  });

  (valesRes.data || []).forEach((v: any) => {
    const row = rowsMap.get(v.empleado_id);
    if (!row) return;
    const monto = Number(v.monto || 0);
    const tipo = String(v.tipo || '').toLowerCase();
    if (tipo.includes('descuento')) row.totalDescontado += monto;
    else row.totalGenerado += monto;
  });

  (planillaRes.data || []).forEach((d: any) => {
    const row = rowsMap.get(d.empleado_id);
    if (!row) return;
    const tipo = String(d.tipo || '');
    if (tipo === 'falta_con_cert') row.faltasConCert += 1;
    else if (tipo === 'falta_sin_cert' || tipo === 'falta_sin_aviso') row.faltasSinCert += 1;
    else if (tipo === 'falta_art') row.art += 1;
    else if (tipo === 'llegada_tarde') row.llegadasTarde += 1;
    else if (tipo === 'feriado') row.feriados += 1;
    else if (tipo === 'vacaciones') {
      row.vacaciones += 1;
      if (d.fecha) row.vacacionesFechas.push(String(d.fecha));
    }
  });

  const rows: EmpleadoResumenRow[] = Array.from(rowsMap.values()).map((row) => {
    const totalFaltas = row.faltasConCert + row.faltasSinCert + row.art;
    const hasPresentismo = totalFaltas < 1 && row.llegadasTarde < 3;
    const { vacacionesFechas, ...rest } = row;
    return {
      ...rest,
      presentismo: hasPresentismo ? 'SI' : 'NO',
      vacacionesDetalle: formatVacacionesRange(vacacionesFechas),
    };
  });

  const totals = rows.reduce<EmpleadoResumenTotals>(
    (acc, row) => ({
      totalGenerado: acc.totalGenerado + row.totalGenerado,
      totalDescontado: acc.totalDescontado + row.totalDescontado,
      faltasConCert: acc.faltasConCert + row.faltasConCert,
      faltasSinCert: acc.faltasSinCert + row.faltasSinCert,
      art: acc.art + row.art,
      llegadasTarde: acc.llegadasTarde + row.llegadasTarde,
      feriados: acc.feriados + row.feriados,
      vacaciones: acc.vacaciones + row.vacaciones,
    }),
    {
      totalGenerado: 0,
      totalDescontado: 0,
      faltasConCert: 0,
      faltasSinCert: 0,
      art: 0,
      llegadasTarde: 0,
      feriados: 0,
      vacaciones: 0,
    },
  );

  return { rows, totals };
}
