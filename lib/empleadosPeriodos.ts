import { supabase } from '@/lib/supabase';

type Periodo = {
  id: string;
  fecha_inicio: string;
  fecha_fin: string;
};

const CIERRE_DIA = 25;

function toLocalIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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

export async function getOrCreateOpenPeriodo(): Promise<Periodo> {
  const { data: openPeriodo, error: openError } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('abierto', true)
    .maybeSingle();

  if (openError) throw openError;
  if (openPeriodo?.id) return openPeriodo as Periodo;

  const range = getPeriodoLiquidacionRange();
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
