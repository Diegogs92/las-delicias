import { formatearFechaAR } from '@/lib/fechas';
import { MIN_CANTIDAD } from '@/lib/pedidos/form-constants';
import { normalizeHoraRetiro } from '@/lib/pedidos/turnos';
import { getCategoriaBase } from '@/lib/variedades';

/**
 * Cupo diario de producción: sándwiches TOTALES del día, sumando los pedidos
 * del local y los Sanguchitos online. Las fechas que no figuran no tienen cupo.
 */
export const CAPACIDAD_PRODUCCION: Record<string, number> = {
  '2026-12-23': 10000,
  '2026-12-24': 10000,
  '2026-12-30': 10000,
  '2026-12-31': 10000,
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
// Franjas: el cupo del día se parte en mañana y tarde
// ---------------------------------------------------------------------------

/** MAÑANA = turnos 09:00 y 12:00 (el Mediodía cuenta como mañana). TARDE = 18:00. */
export type FranjaCupo = 'manana' | 'tarde';
export const FRANJAS_CUPO: readonly FranjaCupo[] = ['manana', 'tarde'];

/** Desde esta hora (inclusive) un pedido es de la tarde. */
export const HORA_INICIO_TARDE = 15;

/**
 * Cada franja se agota por su lado y el total del día nunca pasa de
 * CAPACIDAD_PRODUCCION. Mismas fechas que CAPACIDAD_PRODUCCION.
 */
export const CAPACIDAD_POR_FRANJA: Record<string, Record<FranjaCupo, number>> = {
  '2026-12-23': { manana: 3000, tarde: 7000 },
  '2026-12-24': { manana: 4000, tarde: 6000 },
  '2026-12-30': { manana: 3000, tarde: 7000 },
  '2026-12-31': { manana: 4000, tarde: 6000 },
};

export const getCapacidadFranja = (fecha: string | null | undefined, franja: FranjaCupo): number | null => {
  if (!fecha) return null;
  return CAPACIDAD_POR_FRANJA[fecha]?.[franja] ?? null;
};

/**
 * Franja de un `hora_retiro` (turno '09:00:00', hora libre 'HH:MM' o etiqueta
 * 'Mañana'/'Mediodía'/'Tarde'). Antes de las 15 es mañana, desde las 15 tarde.
 * `null` si no hay hora o no se entiende.
 */
export function franjaDeHora(hora: string | null | undefined): FranjaCupo | null {
  const normalizada = normalizeHoraRetiro(hora);
  const coincidencia = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(normalizada);
  if (!coincidencia) return null;
  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  if (horas > 23 || minutos > 59) return null;
  return horas < HORA_INICIO_TARDE ? 'manana' : 'tarde';
}

const NOMBRE_FRANJA: Record<FranjaCupo, string> = { manana: 'mañana', tarde: 'tarde' };
const otraFranja = (franja: FranjaCupo): FranjaCupo => (franja === 'manana' ? 'tarde' : 'manana');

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
// Disponibilidad del día y de cada franja
// ---------------------------------------------------------------------------

/**
 * Unidades usadas en el día, separadas por franja. `sinHorario` son las de
 * pedidos sin hora o con una hora que no se entiende.
 */
export type UsoCupo = { manana: number; tarde: number; sinHorario: number };

export type CupoFranja = { capacidad: number; usadas: number; restantes: number };

export type DisponibilidadCupo = {
  fecha: string;
  /** Día completo. */
  capacidad: number;
  usadas: number;
  restantes: number;
  /** Unidades sin franja conocida: ya están sumadas en `usadas` y en las dos franjas. */
  sinHorario: number;
  franjas: Record<FranjaCupo, CupoFranja>;
};

/**
 * Arma la disponibilidad de una fecha con cupo (`null` si no tiene).
 *
 * Los pedidos sin horario cuentan una sola vez en el total del día y, para no
 * ignorarlos nunca, ocupan lugar en LAS DOS franjas (no se sabe en cuál van a
 * salir). Lo que queda en una franja nunca supera lo que queda en el día.
 */
export function armarDisponibilidad(fecha: string, uso: UsoCupo): DisponibilidadCupo | null {
  const capacidad = getCapacidadPorFecha(fecha);
  const porFranja = CAPACIDAD_POR_FRANJA[fecha];
  if (capacidad == null || !porFranja) return null;

  const usadas = uso.manana + uso.tarde + uso.sinHorario;
  const restantes = unidadesRestantes(capacidad, usadas);
  const franja = (cual: FranjaCupo): CupoFranja => {
    const usadasFranja = uso[cual] + uso.sinHorario;
    return {
      capacidad: porFranja[cual],
      usadas: usadasFranja,
      restantes: Math.min(unidadesRestantes(porFranja[cual], usadasFranja), restantes),
    };
  };

  return {
    fecha,
    capacidad,
    usadas,
    restantes,
    sinHorario: uso.sinHorario,
    franjas: { manana: franja('manana'), tarde: franja('tarde') },
  };
}

const usoDesdeDisponibilidad = (d: DisponibilidadCupo): UsoCupo => ({
  manana: Math.max(0, d.franjas.manana.usadas - d.sinHorario),
  tarde: Math.max(0, d.franjas.tarde.usadas - d.sinHorario),
  sinHorario: d.sinHorario,
});

/**
 * Al editar un pedido ya guardado, sus unidades no tienen que contarse dos
 * veces: se sacan de la franja en la que estaba guardado (o de los sin horario).
 */
export function descontarPedidoPropio(
  disponibilidad: DisponibilidadCupo,
  propio: { franja: FranjaCupo | null; unidades: number }
): DisponibilidadCupo {
  if (!(propio.unidades > 0)) return disponibilidad;
  const uso = usoDesdeDisponibilidad(disponibilidad);
  const clave: keyof UsoCupo = propio.franja ?? 'sinHorario';
  uso[clave] = Math.max(0, uso[clave] - propio.unidades);
  return armarDisponibilidad(disponibilidad.fecha, uso) ?? disponibilidad;
}

export const franjaAgotada = (disponibilidad: DisponibilidadCupo, franja: FranjaCupo): boolean =>
  disponibilidad.franjas[franja].restantes < MIN_CANTIDAD;

function evaluarUnaFranja(
  disponibilidad: DisponibilidadCupo,
  franja: FranjaCupo,
  unidades: number
): EvaluacionCupo {
  const { fecha } = disponibilidad;
  const nombre = NOMBRE_FRANJA[franja];
  const otra = NOMBRE_FRANJA[otraFranja(franja)];
  const restantes = disponibilidad.franjas[franja].restantes;
  if (franjaAgotada(disponibilidad, franja)) {
    return {
      estado: 'agotado',
      mensaje: `Ya no quedan sanguchitos para la ${nombre} del ${diaYMes(fecha)}. Elegí la ${otra} u otro día.`,
    };
  }
  if (unidades > restantes) {
    return {
      estado: 'excedido',
      mensaje: `Para la ${nombre} del ${diaYMes(fecha)} solo quedan ${restantes} sanguchitos. Bajá la cantidad, elegí la ${otra} u otro día.`,
    };
  }
  return { estado: 'disponible' };
}

/**
 * Solo el día (todavía sin turno elegido): el total y que quede lugar en
 * alguna de las dos franjas.
 */
export function evaluarCupoDia(disponibilidad: DisponibilidadCupo, unidades: number): EvaluacionCupo {
  const { fecha } = disponibilidad;
  const delDia = evaluarCupo({ fecha, restantes: disponibilidad.restantes, unidades });
  if (delDia.estado !== 'agotado' && FRANJAS_CUPO.every((f) => franjaAgotada(disponibilidad, f))) {
    return { estado: 'agotado', mensaje: `Ya no quedan sanguchitos para el ${diaYMes(fecha)}. Elegí otro día.` };
  }
  return delDia;
}

/** Texto de lo que queda en cada franja, para mostrar junto al día elegido. */
export function resumenFranjas(disponibilidad: DisponibilidadCupo): string {
  const [manana, tarde] = FRANJAS_CUPO.map((f) => franjaAgotada(disponibilidad, f));
  const quedan = (f: FranjaCupo) => disponibilidad.franjas[f].restantes;
  if (manana && tarde) return `Ya no quedan sanguchitos para el ${diaYMes(disponibilidad.fecha)}.`;
  if (manana) return `La mañana está agotada. Quedan ${quedan('tarde')} sanguchitos para la tarde.`;
  if (tarde) return `La tarde está agotada. Quedan ${quedan('manana')} sanguchitos para la mañana.`;
  return `Quedan ${quedan('manana')} sanguchitos para la mañana y ${quedan('tarde')} para la tarde.`;
}

/**
 * ¿Entra un pedido de `unidades` en la franja elegida? Controla el día y la
 * franja. Sin franja conocida (`null`) se exige lugar en las dos.
 */
export function evaluarCupoFranja({
  disponibilidad,
  franja,
  unidades,
}: {
  disponibilidad: DisponibilidadCupo;
  franja: FranjaCupo | null;
  unidades: number;
}): EvaluacionCupo {
  const delDia = evaluarCupoDia(disponibilidad, unidades);
  if (delDia.estado === 'agotado') return delDia;
  for (const cual of franja ? [franja] : FRANJAS_CUPO) {
    const evaluacion = evaluarUnaFranja(disponibilidad, cual, unidades);
    if (evaluacion.estado !== 'disponible') return evaluacion;
  }
  return delDia;
}

// ---------------------------------------------------------------------------
// Formulario interno (pedidos del local)
// ---------------------------------------------------------------------------

/**
 * Franjas a controlar según el turno elegido: ninguna si todavía no hay turno
 * (el formulario igual lo exige para guardar), la suya si se entiende y las dos
 * si no se entiende (no se sabe en cuál va a salir).
 */
export function franjasDelTurno(turno: string | null | undefined): FranjaCupo[] {
  if (!String(turno ?? '').trim()) return [];
  const franja = franjaDeHora(turno);
  return franja ? [franja] : [...FRANJAS_CUPO];
}

export type ControlCupoInterno = {
  dia: { capacidad: number; total: number; restante: number };
  franjas: Array<{ franja: FranjaCupo; capacidad: number; total: number; restante: number }>;
  /** `null` = entra. */
  mensaje: string | null;
};

const miles = (n: number) => n.toLocaleString('es-AR');

/**
 * ¿Entra un pedido del local de `unidades` en el día y en las franjas dadas?
 * `disponibilidad` ya tiene que venir sin el propio pedido (al editar).
 */
export function controlarCupoInterno(
  disponibilidad: DisponibilidadCupo,
  franjas: readonly FranjaCupo[],
  unidades: number
): ControlCupoInterno {
  const { fecha } = disponibilidad;
  const totalDia = disponibilidad.usadas + unidades;
  const restanteDia = unidadesRestantes(disponibilidad.capacidad, totalDia);
  const detalle = franjas.map((franja) => {
    const { capacidad, usadas } = disponibilidad.franjas[franja];
    const total = usadas + unidades;
    return { franja, capacidad, total, restante: Math.min(unidadesRestantes(capacidad, total), restanteDia) };
  });

  let mensaje: string | null = null;
  if (totalDia > disponibilidad.capacidad) {
    mensaje = `No hay capacidad para el ${diaYMes(fecha)}. Límite diario: ${miles(disponibilidad.capacidad)} sándwiches.`;
  } else {
    const excedida = detalle.find((f) => f.total > f.capacidad);
    if (excedida) {
      const nombre = NOMBRE_FRANJA[excedida.franja];
      mensaje = `No hay capacidad para la ${nombre} del ${diaYMes(fecha)}. Límite de la ${nombre}: ${miles(excedida.capacidad)} sándwiches.`;
    }
  }

  return { dia: { capacidad: disponibilidad.capacidad, total: totalDia, restante: restanteDia }, franjas: detalle, mensaje };
}

// ---------------------------------------------------------------------------
// Consulta desde el navegador
// ---------------------------------------------------------------------------

const esNumero = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

const esCupoFranja = (valor: any): valor is CupoFranja =>
  esNumero(valor?.capacidad) && esNumero(valor?.usadas) && esNumero(valor?.restantes);

/** Pide al servidor el cupo de una fecha con cupo. Cualquier respuesta dudosa es un error. */
export async function consultarDisponibilidad(fecha: string, signal?: AbortSignal): Promise<DisponibilidadCupo> {
  const respuesta = await fetch(`/api/tienda-virtual/capacidad?fecha=${encodeURIComponent(fecha)}`, {
    cache: 'no-store',
    signal,
  });
  const json: any = await respuesta.json().catch(() => null);
  const numeros = [json?.capacidad, json?.usadas, json?.restantes, json?.sinHorario];
  if (
    !respuesta.ok ||
    !json?.ok ||
    !numeros.every(esNumero) ||
    !FRANJAS_CUPO.every((f) => esCupoFranja(json?.franjas?.[f]))
  ) {
    throw new Error(mensajeCupoNoVerificado(fecha));
  }
  const franja = (f: FranjaCupo): CupoFranja => ({
    capacidad: json.franjas[f].capacidad,
    usadas: json.franjas[f].usadas,
    restantes: json.franjas[f].restantes,
  });
  return {
    fecha,
    capacidad: json.capacidad,
    usadas: json.usadas,
    restantes: json.restantes,
    sinHorario: json.sinHorario,
    franjas: { manana: franja('manana'), tarde: franja('tarde') },
  };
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
