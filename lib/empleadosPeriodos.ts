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
  const range = await getPeriodoLiquidacionRangeConfigured();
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
