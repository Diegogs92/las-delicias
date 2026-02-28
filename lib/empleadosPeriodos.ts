import { supabase } from '@/lib/supabase';

type Periodo = {
  id: string;
  fecha_inicio: string;
  fecha_fin: string;
};

const CIERRE_DIA = 25;

type BrowserSupabase = typeof supabase;

export type PeriodoConfigurado = {
  from: string;
  to: string;
  source: 'manual';
};

function toLocalIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function getPeriodoRangeByMonthYearConfigured(
  year: number,
  month1to12: number,
  client: BrowserSupabase = supabase
): Promise<PeriodoConfigurado | null> {
  const { data: periodData, error: periodError } = await (client as any)
    .from('empleados_periodos_config')
    .select('fecha_inicio, fecha_fin')
    .eq('anio', year)
    .eq('mes', month1to12)
    .maybeSingle();
  if (periodError) throw periodError;

  if (periodData?.fecha_inicio && periodData?.fecha_fin) {
    return {
      from: String(periodData.fecha_inicio),
      to: String(periodData.fecha_fin),
      source: 'manual',
    };
  }

  return null;
}

export function getPeriodoLiquidacionRange(baseDate: Date = new Date()) {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth();
  const day = baseDate.getDate();

  const start = day <= CIERRE_DIA
    ? new Date(year, month - 1, CIERRE_DIA + 1)
    : new Date(year, month, CIERRE_DIA + 1);
  const end = day <= CIERRE_DIA
    ? new Date(year, month, CIERRE_DIA)
    : new Date(year, month + 1, CIERRE_DIA);

  return { fecha_inicio: toLocalIsoDate(start), fecha_fin: toLocalIsoDate(end) };
}

export async function getPeriodoLiquidacionRangeConfigured(baseDate: Date = new Date(), client: BrowserSupabase = supabase) {
  const today = toLocalIsoDate(baseDate);
  const { data: currentPeriod, error } = await (client as any)
    .from('empleados_periodos_config')
    .select('fecha_inicio, fecha_fin')
    .lte('fecha_inicio', today)
    .gte('fecha_fin', today)
    .order('fecha_inicio', { ascending: false })
    .maybeSingle();
  if (error) throw error;
  if (!currentPeriod?.fecha_inicio || !currentPeriod?.fecha_fin) {
    throw new Error('No hay un periodo manual configurado que incluya la fecha actual.');
  }
  return { fecha_inicio: String(currentPeriod.fecha_inicio), fecha_fin: String(currentPeriod.fecha_fin) };
}

export async function getOrCreateOpenPeriodo(): Promise<Periodo> {
  const { data: openPeriodo, error: openError } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('abierto', true)
    .maybeSingle();

  if (openError) throw openError;
  if (openPeriodo?.id) return openPeriodo as Periodo;

  const range = await getPeriodoLiquidacionRangeConfigured();
  const { data: createdPeriodo, error: createError } = await (supabase as any)
    .from('empleados_periodos')
    .insert([{ ...range, abierto: true }])
    .select('id, fecha_inicio, fecha_fin')
    .single();

  if (!createError && createdPeriodo?.id) return createdPeriodo as Periodo;

  // Handle race: if another request created it first, read again.
  const { data: retryPeriodo, error: retryError } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('abierto', true)
    .maybeSingle();

  if (retryError) throw retryError;
  if (retryPeriodo?.id) return retryPeriodo as Periodo;

  throw createError || new Error('No se pudo obtener o crear un periodo de liquidacion abierto.');
}
