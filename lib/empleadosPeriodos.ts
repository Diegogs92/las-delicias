import { supabase } from '@/lib/supabase';

type Periodo = {
  id: string;
  fecha_inicio: string;
  fecha_fin: string;
};

type BrowserSupabase = typeof supabase;

export type PeriodoConfigurado = {
  from: string;
  to: string;
  source: 'auto';
};

function toLocalIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function lastDayOfMonth(year: number, month1to12: number): Date {
  return new Date(year, month1to12, 0);
}

export function getPeriodoRangeForMonth(year: number, month1to12: number): PeriodoConfigurado {
  const from = `${year}-${String(month1to12).padStart(2, '0')}-01`;
  const to = toLocalIsoDate(lastDayOfMonth(year, month1to12));
  return { from, to, source: 'auto' };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function getPeriodoRangeByMonthYearConfigured(
  year: number,
  month1to12: number,
  _client: BrowserSupabase = supabase
): Promise<PeriodoConfigurado> {
  return getPeriodoRangeForMonth(year, month1to12);
}

export function getPeriodoLiquidacionRange(baseDate: Date = new Date()) {
  const year = baseDate.getFullYear();
  const month1to12 = baseDate.getMonth() + 1;
  const range = getPeriodoRangeForMonth(year, month1to12);
  return { fecha_inicio: range.from, fecha_fin: range.to };
}

export async function getPeriodoLiquidacionRangeConfigured(baseDate: Date = new Date(), _client: BrowserSupabase = supabase) {
  return getPeriodoLiquidacionRange(baseDate);
}

export async function getPeriodoByRange(fecha_inicio: string, fecha_fin: string): Promise<Periodo> {
  const { data, error } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('fecha_inicio', fecha_inicio)
    .eq('fecha_fin', fecha_fin)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (data?.id) return data as Periodo;
  const { data: created, error: createError } = await (supabase as any)
    .from('empleados_periodos')
    .insert([{ fecha_inicio, fecha_fin, abierto: false }])
    .select('id, fecha_inicio, fecha_fin')
    .single();
  if (createError) throw createError;
  return created as Periodo;
}

export async function getOrCreateOpenPeriodo(): Promise<Periodo> {
  const range = getPeriodoLiquidacionRange();

  const { data: openPeriodos, error: openError } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('abierto', true)
    .order('fecha_inicio', { ascending: false });

  if (openError) throw openError;

  const openList = Array.isArray(openPeriodos) ? openPeriodos : [];
  const matchingOpen = openList.find((row: any) =>
    String(row?.fecha_inicio) === range.fecha_inicio &&
    String(row?.fecha_fin) === range.fecha_fin
  );

  if (matchingOpen?.id) {
    if (openList.length > 1) {
      const staleIds = openList
        .filter((row: any) => row.id !== matchingOpen.id)
        .map((row: any) => row.id)
        .filter(Boolean);
      if (staleIds.length) {
        const { error: closeStaleError } = await (supabase as any)
          .from('empleados_periodos')
          .update({ abierto: false })
          .in('id', staleIds);
        if (closeStaleError) throw closeStaleError;
      }
    }
    return matchingOpen as Periodo;
  }

  if (openList.length > 0) {
    const { error: closeError } = await (supabase as any)
      .from('empleados_periodos')
      .update({ abierto: false })
      .eq('abierto', true);
    if (closeError) throw closeError;
  }

  const { data: existingPeriodo, error: existingError } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('fecha_inicio', range.fecha_inicio)
    .eq('fecha_fin', range.fecha_fin)
    .order('fecha_inicio', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existingPeriodo?.id) {
    const { error: reopenError } = await (supabase as any)
      .from('empleados_periodos')
      .update({ abierto: true })
      .eq('id', existingPeriodo.id);
    if (reopenError) throw reopenError;
    return existingPeriodo as Periodo;
  }

  const { data: createdPeriodo, error: createError } = await (supabase as any)
    .from('empleados_periodos')
    .insert([{ ...range, abierto: true }])
    .select('id, fecha_inicio, fecha_fin')
    .single();

  if (!createError && createdPeriodo?.id) return createdPeriodo as Periodo;

  const { data: retryPeriodo, error: retryError } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('abierto', true)
    .eq('fecha_inicio', range.fecha_inicio)
    .eq('fecha_fin', range.fecha_fin)
    .limit(1)
    .maybeSingle();

  if (retryError) throw retryError;
  if (retryPeriodo?.id) return retryPeriodo as Periodo;

  throw createError || new Error('No se pudo obtener o crear un periodo de liquidacion abierto.');
}
