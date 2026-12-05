import { formatearFechaAR } from '@/lib/fechas';
import { MIN_CANTIDAD } from '@/lib/pedidos/form-constants';
import { getCategoriaBase } from '@/lib/variedades';

/**
 * Cupo diario de producción: sándwiches TOTALES del día, sumando los pedidos
 * del local y los Sanguchitos online. Las fechas que no figuran no tienen cupo.
 */
export const CAPACIDAD_PRODUCCION: Record<string, number> = {
  '2026-12-23': 12000,
  '2026-12-24': 8000,
  '2026-12-30': 12000,
  '2026-12-31': 8000,
};

export const FECHAS_CAPACIDAD_DESTACADAS = Object.entries(CAPACIDAD_PRODUCCION).map(([date, capacidad]) => ({
  date,
  capacidad,
  label: formatFechaLargaEs(date),
}));

export const getCapacidadPorFecha = (fecha?: string | null) => {
  if (!fecha) return null;
  return CAPACIDAD_PRODUCCION[fecha] ?? null;
};

// ---------------------------------------------------------------------------
// Qué cuenta para el cupo
// ---------------------------------------------------------------------------

export type CategoriasPorVariedad = Record<string, string>;

/** `variedad -> categoría` a partir de las filas activas de `variedad_precios`. */
export function categoriasPorVariedadDesdeFilas(
  filas: Array<{ variedad?: string | null; categoria?: string | null }>
): CategoriasPorVariedad {
  const mapa: CategoriasPorVariedad = {};
  for (const fila of filas) {
    const variedad = String(fila.variedad ?? '').trim();
    if (!variedad) continue;
    mapa[variedad] = fila.categoria || getCategoriaBase(variedad);
  }
  return mapa;
}

/** Solo los sándwiches ocupan cupo: Picadas y Bocaditos no. */
export function cuentaParaLimite(variedad: string | null | undefined, categorias: CategoriasPorVariedad): boolean {
  if (!variedad) return true;
  const categoria = categorias[variedad] ?? getCategoriaBase(variedad);
  return categoria !== 'Picadas' && categoria !== 'Bocaditos';
}

export function contarUnidadesProduccion(
  sandwiches: Array<{ variedad?: string | null; cantidad?: number | null }> | null | undefined,
  categorias: CategoriasPorVariedad
): number {
  return (sandwiches ?? []).reduce(
    (total, item) => (cuentaParaLimite(item.variedad, categorias) ? total + Number(item.cantidad ?? 0) : total),
    0
  );
}

export const unidadesRestantes = (capacidad: number, usadas: number): number => Math.max(0, capacidad - usadas);

// ---------------------------------------------------------------------------
// Mensajes
// ---------------------------------------------------------------------------

const diaYMes = (fecha: string) => formatearFechaAR(fecha, { day: '2-digit', month: '2-digit' });

export type EvaluacionCupo =
  | { estado: 'disponible'; mensaje?: undefined }
  | { estado: 'agotado' | 'excedido'; mensaje: string };

/**
 * ¿Entra un pedido online de `unidades` en lo que queda del día? Si queda menos
 * que el mínimo por variedad ya no se puede armar ningún pedido: está agotado.
 */
export function evaluarCupo({
  fecha,
  restantes,
  unidades,
}: {
  fecha: string;
  restantes: number;
  unidades: number;
}): EvaluacionCupo {
  if (restantes < MIN_CANTIDAD) {
    return { estado: 'agotado', mensaje: `Ya no quedan sanguchitos para el ${diaYMes(fecha)}. Elegí otro día.` };
  }
  if (unidades > restantes) {
    return {
      estado: 'excedido',
      mensaje: `Para el ${diaYMes(fecha)} solo quedan ${restantes} sanguchitos. Bajá la cantidad o elegí otro día.`,
    };
  }
  return { estado: 'disponible' };
}

export const mensajeCupoNoVerificado = (fecha: string): string =>
  `No pudimos verificar la disponibilidad para el ${diaYMes(fecha)}. Probá de nuevo en un momento.`;

// ---------------------------------------------------------------------------
// Consulta desde el navegador
// ---------------------------------------------------------------------------

export type DisponibilidadCupo = {
  fecha: string;
  capacidad: number;
  usadas: number;
  restantes: number;
};

/** Pide al servidor el cupo de una fecha con cupo. Cualquier respuesta dudosa es un error. */
export async function consultarDisponibilidad(fecha: string, signal?: AbortSignal): Promise<DisponibilidadCupo> {
  const respuesta = await fetch(`/api/tienda-virtual/capacidad?fecha=${encodeURIComponent(fecha)}`, {
    cache: 'no-store',
    signal,
  });
  const json: any = await respuesta.json().catch(() => null);
  const numeros = [json?.capacidad, json?.usadas, json?.restantes];
  if (!respuesta.ok || !json?.ok || !numeros.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error(mensajeCupoNoVerificado(fecha));
  }
  return { fecha, capacidad: json.capacidad, usadas: json.usadas, restantes: json.restantes };
}

export function formatFechaCortaEs(fecha: string) {
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return fecha;
  }
}

export function formatFechaLargaEs(fecha: string) {
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return fecha;
  }
}
