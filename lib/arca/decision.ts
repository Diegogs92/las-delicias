import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

const TOPE_EFECTIVO_DIARIO = 700_000;

// Horario estimado de operación de Fanzolato (hora local Argentina)
const HORA_APERTURA = 8;
const HORA_CIERRE   = 20;

// Efectivo promedio diario para estimar distribución
const EFECTIVO_PROMEDIO_DIA = 1_000_000;

export async function debeFacturar(medio: string, importe: number, fechaCbte: string): Promise<boolean> {
  // Ventas no-efectivo: siempre se facturan
  if (medio !== 'Efectivo') return true;

  const db = getSupabaseAdmin();

  // Sumar lo ya facturado en efectivo hoy
  const { data } = await (db as any)
    .from('fanzolato_facturas')
    .select('importe_total')
    .eq('fecha_cbte', fechaCbte)
    .eq('medio_pago', 'Efectivo')
    .eq('estado', 'emitida');

  const facturadoHoy = (data ?? []).reduce((s: number, f: any) => s + Number(f.importe_total), 0);

  // Tope duro: si supera $700k, no facturar
  if (facturadoHoy + importe > TOPE_EFECTIVO_DIARIO) return false;

  // Probabilidad adaptativa: asegura distribución aleatoria durante el día
  // p = restante_a_facturar / efectivo_estimado_restante_del_dia
  const restante = TOPE_EFECTIVO_DIARIO - facturadoHoy;
  const ahora    = new Date();
  // Convertir a hora local Argentina (UTC-3) — el servidor corre en UTC
  const horaAR   = (ahora.getUTCHours() - 3 + 24) % 24;
  const hora     = horaAR + ahora.getUTCMinutes() / 60;

  const horasRestantes      = Math.max(HORA_CIERRE - hora, 0.5);
  const horasTotales        = HORA_CIERRE - HORA_APERTURA;
  const fraccionDiaRestante = horasRestantes / horasTotales;
  const efectivoEstimadoRestante = EFECTIVO_PROMEDIO_DIA * fraccionDiaRestante;

  const p = efectivoEstimadoRestante > 0
    ? Math.min(restante / efectivoEstimadoRestante, 0.95)
    : 0.7;

  return Math.random() < p;
}
