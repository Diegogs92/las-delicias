import { supabase } from '@/lib/supabase';
import { formatDateDisplay } from '@/app/empleados/utils';
import { buildAsistenciasDias, resumirAsistencias } from '@/lib/empleados/asistencias';
import { tienePresentismo } from '@/lib/empleados/presentismo';

/**
 * Fuente única del resumen general de personal (mismo cálculo que el reporte PDF de empleados).
 * Antes vivía sólo dentro de app/empleados/components/EmpleadosDashboard.tsx.
 * Lo usa la subsección Empleados de Contabilidad (y queda disponible para deduplicar el PDF).
 *
 * Los datos de asistencia (faltas, llegadas tarde, feriados trabajados y vacaciones)
 * NO se calculan acá: salen de lib/empleados/asistencias.ts, la misma fuente que
 * alimenta el modal de Asistencias de la ficha del empleado. No reimplementar el
 * cruce de tablas acá — si los números no coinciden, se arregla en ese módulo.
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

  const [empleadosRes, consumosRes, valesRes] = await Promise.all([
    supabaseAny
      .from('empleados')
      .select('id, nombre, apellido')
      .order('apellido', { ascending: true })
      .order('nombre', { ascending: true }),
    supabaseAny.from('empleados_consumos').select('empleado_id, monto').gte('fecha', from).lte('fecha', to),
    supabaseAny.from('empleados_vales').select('empleado_id, monto, tipo').gte('fecha', from).lte('fecha', to),
  ]);

  if (empleadosRes.error) throw empleadosRes.error;
  if (consumosRes.error) throw consumosRes.error;
  if (valesRes.error) throw valesRes.error;

  const empleados = (empleadosRes.data || []) as Array<{ id: string; nombre: string; apellido: string | null }>;

  // Asistencia: misma fuente que el modal de Asistencias de la ficha.
  const asistenciasPorEmpleado = await buildAsistenciasDias(
    empleados.map((e) => e.id),
    from,
    to,
  );

  const montosMap = new Map<string, { totalGenerado: number; totalDescontado: number }>();
  const getMontos = (empleadoId: string) => {
    const cur = montosMap.get(empleadoId) || { totalGenerado: 0, totalDescontado: 0 };
    montosMap.set(empleadoId, cur);
    return cur;
  };

  (consumosRes.data || []).forEach((c: any) => {
    getMontos(c.empleado_id).totalGenerado += Number(c.monto || 0);
  });

  (valesRes.data || []).forEach((v: any) => {
    const montos = getMontos(v.empleado_id);
    const monto = Number(v.monto || 0);
    const tipo = String(v.tipo || '').toLowerCase();
    if (tipo.includes('descuento')) montos.totalDescontado += monto;
    else montos.totalGenerado += monto;
  });

  const rows: EmpleadoResumenRow[] = empleados.map((emp) => {
    const montos = montosMap.get(emp.id) || { totalGenerado: 0, totalDescontado: 0 };
    const asistencia = resumirAsistencias(asistenciasPorEmpleado.get(emp.id) || []);

    // Criterio único: lib/empleados/presentismo.ts
    const hasPresentismo = tienePresentismo({
      faltasSinCert: asistencia.faltasSinCert,
      llegadasTarde: asistencia.tardes,
      vacaciones: asistencia.vacaciones,
      licenciasSinCert: asistencia.licenciasSinCert,
    });

    return {
      empleado: formatEmpleadoName(emp.nombre || '', emp.apellido || null),
      totalGenerado: montos.totalGenerado,
      totalDescontado: montos.totalDescontado,
      faltasConCert: asistencia.faltasConCert,
      faltasSinCert: asistencia.faltasSinCert,
      art: asistencia.faltasArt,
      presentismo: hasPresentismo ? 'SI' : 'NO',
      llegadasTarde: asistencia.tardes,
      feriados: asistencia.feriadosTrabajados,
      vacaciones: asistencia.vacaciones,
      vacacionesDetalle: formatVacacionesRange(asistencia.vacacionesFechas),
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
