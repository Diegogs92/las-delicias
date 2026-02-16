import { supabase } from '@/lib/supabase';

type Periodo = {
  id: string;
  fecha_inicio: string;
  fecha_fin: string;
};

function getCurrentMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const toIsoDate = (d: Date) => d.toISOString().split('T')[0];
  return { fecha_inicio: toIsoDate(start), fecha_fin: toIsoDate(end) };
}

export async function getOrCreateOpenPeriodo(): Promise<Periodo> {
  const { data: openPeriodo, error: openError } = await (supabase as any)
    .from('empleados_periodos')
    .select('id, fecha_inicio, fecha_fin')
    .eq('abierto', true)
    .maybeSingle();

  if (openError) throw openError;
  if (openPeriodo?.id) return openPeriodo as Periodo;

  const range = getCurrentMonthRange();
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

