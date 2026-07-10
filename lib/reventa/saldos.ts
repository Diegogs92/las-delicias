import type { ReventaPagoAjuste } from '@/types/database';

/**
 * Cálculo puro de saldos de clientes de reventa.
 * Extraído de app/reventa/hooks/useSaldos.ts para poder reutilizarlo
 * server-side (agente de consultas) con la MISMA lógica de carga inicial
 * (cutoff) que usa la UI de Reventa y el dashboard.
 */

const INITIAL_BALANCE_NOTE_PREFIX = 'carga_inicial_reventa_';

export const isInitialBalanceAjuste = (ajuste: ReventaPagoAjuste) =>
  (ajuste.nota ?? '').trim().toLowerCase().startsWith(INITIAL_BALANCE_NOTE_PREFIX);

const getCreatedAtMs = (ajuste: ReventaPagoAjuste) => {
  const value = (ajuste.created_at ?? '').trim();
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
};

const getFallbackMs = (ajuste: ReventaPagoAjuste) => {
  const pedidoFecha = (ajuste.pedido_fecha ?? '').trim();
  if (pedidoFecha) {
    const pedidoTimestamp = new Date(`${pedidoFecha}T00:00:00`).getTime();
    if (!Number.isNaN(pedidoTimestamp)) return pedidoTimestamp;
  }

  const alertaFecha = (ajuste.alertar_en_fecha ?? '').trim();
  if (alertaFecha) {
    const alertaTimestamp = new Date(`${alertaFecha}T00:00:00`).getTime();
    if (!Number.isNaN(alertaTimestamp)) return alertaTimestamp;
  }

  return 0;
};

export const getSortMs = (ajuste: ReventaPagoAjuste) => getCreatedAtMs(ajuste) ?? getFallbackMs(ajuste);

export const sortAjustesChronologically = (ajustes: ReventaPagoAjuste[]) => {
  return [...ajustes].sort((a, b) => {
    const timeDiff = getSortMs(a) - getSortMs(b);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id, 'es');
  });
};

export const getGlobalCutoffMs = (ajustes: ReventaPagoAjuste[]) => {
  const initiales = ajustes.filter(isInitialBalanceAjuste);
  if (!initiales.length) return null;
  return initiales.reduce((max, ajuste) => Math.max(max, getSortMs(ajuste)), Number.NEGATIVE_INFINITY);
};

export const buildSaldoFromCutoff = (
  ajustesCliente: ReventaPagoAjuste[],
  globalCutoffMs: number | null
) => {
  const ordered = sortAjustesChronologically(ajustesCliente);
  const initialesCliente = ordered.filter(isInitialBalanceAjuste);
  const initialCliente = initialesCliente.length ? initialesCliente[initialesCliente.length - 1] : null;

  const saldoInicial = Number(initialCliente?.monto ?? 0);
  const cutoffCliente = initialCliente ? getSortMs(initialCliente) : null;
  const hasCutoff = globalCutoffMs !== null || cutoffCliente !== null;

  if (!hasCutoff) {
    return {
      saldoTotal: ordered.reduce((acc, ajuste) => acc + Number(ajuste.monto ?? 0), 0),
      ajustes: ordered,
    };
  }

  const effectiveCutoff = Math.max(
    globalCutoffMs ?? Number.NEGATIVE_INFINITY,
    cutoffCliente ?? Number.NEGATIVE_INFINITY
  );

  const movimientosPosteriores = ordered.filter(
    (ajuste) => !isInitialBalanceAjuste(ajuste) && getSortMs(ajuste) > effectiveCutoff
  );

  return {
    saldoTotal:
      saldoInicial +
      movimientosPosteriores.reduce((acc, ajuste) => acc + Number(ajuste.monto ?? 0), 0),
    ajustes: initialCliente ? [initialCliente, ...movimientosPosteriores] : movimientosPosteriores,
  };
};

/** Trae TODOS los ajustes de pago paginando (misma estrategia que useSaldos). */
export async function fetchTodosLosAjustes(supabaseClient: any): Promise<ReventaPagoAjuste[]> {
  const PAGE_SIZE = 1000;
  let allData: ReventaPagoAjuste[] = [];
  let from = 0;
  let hasMore = true;

  while (hasMore) {
    const { data, error } = await supabaseClient
      .from('reventa_pagos_ajustes')
      .select('*')
      .order('alertar_en_fecha', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;
    const rows: ReventaPagoAjuste[] = data ?? [];
    allData = allData.concat(rows);
    hasMore = rows.length === PAGE_SIZE;
    from += PAGE_SIZE;
  }

  return allData;
}
