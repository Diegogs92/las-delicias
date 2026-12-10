import type { Pedido } from '@/types/database';
import { sumarDias } from '@/lib/fechas';
import { normalizeEstado } from '@/lib/pedidos/utils';

/**
 * Lógica pura de la lista de Sanguchitos (`/pedidos`).
 *
 * La pantalla ya no trae todo el historial: carga un período (por fecha de
 * retiro) más los pedidos abiertos de cualquier fecha, y lo va completando con
 * "Ver anteriores", la búsqueda en el historial y los cambios en tiempo real.
 * Todo lo que decide qué queda en la lista vive acá para poder testearlo.
 */

/** Días de fecha de retiro que trae cada tanda (la inicial y cada "Ver anteriores"). */
export const DIAS_POR_TANDA = 30;

/**
 * Valores de `estado_pedido` que cierran un pedido. El constraint de la base
 * (migración 20250106) solo admite 'Entregado' para el cierre, pero la app
 * también lee 'Cancelado' (producción, reportes) y el cupo descarta 'anulado';
 * se listan las variantes de mayúsculas para no depender de cómo se escribió.
 */
export const ESTADOS_CERRADOS = ['Entregado', 'Cancelado', 'Anulado', 'entregado', 'cancelado', 'anulado'];

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const FECHA_MINIMA_VALIDA = '2000-01-01';

export type CambioRealtime =
  | { tipo: 'DELETE'; id: string }
  | { tipo: 'INSERT' | 'UPDATE'; pedido: Pedido };

export interface FiltrosPedidos {
  termino: string;
  medioPago: string;
  estadoPago: string;
  fechaDesde: string;
  fechaHasta: string;
}

/** Primer día (fecha de retiro) de la carga inicial. */
export const rangoInicial = (hoyIso: string): string => sumarDias(hoyIso, -DIAS_POR_TANDA);

/** Nuevo comienzo del rango cargado al pedir "Ver anteriores". */
export const extenderRango = (desde: string): string => sumarDias(desde, -DIAS_POR_TANDA);

const tiempoCreacion = (pedido: Pedido) => new Date(pedido.created_at || '').getTime();

/** Más nuevo primero; los `created_at` inválidos van al final. No muta la lista. */
export function ordenarPorCreacionDesc(items: Pedido[]): Pedido[] {
  return [...items].sort((a, b) => {
    const timeA = tiempoCreacion(a);
    const timeB = tiempoCreacion(b);
    if (Number.isFinite(timeA) && Number.isFinite(timeB)) return timeB - timeA;
    if (!Number.isFinite(timeA) && !Number.isFinite(timeB)) return 0;
    return Number.isFinite(timeB) ? 1 : -1;
  });
}

/** Une por id (gana la versión de `nuevos`) y deja la lista ordenada por creación. */
export function fusionarPedidos(actuales: Pedido[], nuevos: Pedido[]): Pedido[] {
  if (nuevos.length === 0) return actuales;
  const porId = new Map<string, Pedido>();
  actuales.forEach((p) => porId.set(p.id, p));
  nuevos.forEach((p) => porId.set(p.id, p));
  return ordenarPorCreacionDesc(Array.from(porId.values()));
}

/**
 * Resultado de recargar la carga base (rango + abiertos). Lo que cae dentro del
 * rango se reemplaza por completo (así desaparecen los borrados); lo traído de
 * antes del rango (búsquedas en el historial, abiertos viejos) se conserva.
 */
export function reemplazarCarga(actuales: Pedido[], nuevos: Pedido[], desde: string): Pedido[] {
  const idsNuevos = new Set(nuevos.map((p) => p.id));
  const conservados = actuales.filter(
    (p) => !idsNuevos.has(p.id) && Boolean(p.fecha_retiro) && p.fecha_retiro < desde
  );
  return ordenarPorCreacionDesc([...conservados, ...nuevos]);
}

/** Aplica a la lista un cambio llegado por tiempo real. */
export function aplicarCambioRealtime(lista: Pedido[], cambio: CambioRealtime): Pedido[] {
  if (cambio.tipo === 'DELETE') {
    if (!lista.some((p) => p.id === cambio.id)) return lista;
    return lista.filter((p) => p.id !== cambio.id);
  }
  return fusionarPedidos(lista, [cambio.pedido]);
}

/**
 * Cambio optimista: aplica `cambios` al pedido en la lista sin esperar a la
 * base. No reordena (el orden depende de `created_at`, que no cambia) y no
 * muta la lista recibida. Si el pedido no está cargado, devuelve la misma lista.
 */
export function parchearPedido(lista: Pedido[], id: string, cambios: Partial<Pedido>): Pedido[] {
  const indice = lista.findIndex((p) => p.id === id);
  if (indice === -1) return lista;
  const siguiente = [...lista];
  siguiente[indice] = { ...lista[indice], ...cambios };
  return siguiente;
}

/**
 * Deshace un cambio optimista que no se pudo guardar. Solo devuelve a su valor
 * anterior los campos que siguen teniendo el valor optimista: si mientras tanto
 * llegó otro cambio (tiempo real), ese gana. Un pedido que ya no está en la
 * lista no se vuelve a agregar.
 */
export function revertirParche(lista: Pedido[], anterior: Pedido, cambios: Partial<Pedido>): Pedido[] {
  const indice = lista.findIndex((p) => p.id === anterior.id);
  if (indice === -1) return lista;
  const actual = lista[indice];
  const restaurado: Pedido = { ...actual };
  const campos = Object.keys(cambios) as (keyof Pedido)[];
  campos.forEach((campo) => {
    if (actual[campo] === cambios[campo]) {
      (restaurado as unknown as Record<string, unknown>)[campo] = anterior[campo];
    }
  });
  const siguiente = [...lista];
  siguiente[indice] = restaurado;
  return siguiente;
}

/** Búsqueda en lo ya cargado: nombre, teléfono, código crudo y código mostrado. */
export function buscarPedidosLocal(
  pedidos: Pedido[],
  termino: string,
  getCodigoDisplay: (pedido: Pedido) => string
): Pedido[] {
  if (!termino.trim()) return pedidos;
  const term = termino.toLowerCase();
  return pedidos.filter((pedido) => {
    const nombre = pedido.cliente?.apellido_nombre?.toLowerCase() ?? '';
    const telefono = pedido.cliente?.telefono ?? '';
    const codigo = pedido.codigo?.toLowerCase() ?? '';
    const codigoNormalizado = getCodigoDisplay(pedido).toLowerCase();
    return (
      nombre.includes(term) ||
      telefono.includes(term) ||
      codigo.includes(term) ||
      codigoNormalizado.includes(term)
    );
  });
}

/** Todos los filtros de la barra, en el mismo orden que antes, ordenado por creación. */
export function filtrarPedidos(
  pedidos: Pedido[],
  filtros: FiltrosPedidos,
  getCodigoDisplay: (pedido: Pedido) => string
): Pedido[] {
  let filtrados = buscarPedidosLocal(pedidos, filtros.termino, getCodigoDisplay);

  if (filtros.medioPago) {
    filtrados = filtrados.filter(
      (p) => p.medio_pago_sena === filtros.medioPago || p.medio_pago_saldo === filtros.medioPago
    );
  }
  if (filtros.estadoPago) {
    filtrados = filtrados.filter((p) => p.estado_pago === filtros.estadoPago);
  }
  if (filtros.fechaDesde) {
    filtrados = filtrados.filter((p) => p.fecha_retiro >= filtros.fechaDesde);
  }
  if (filtros.fechaHasta) {
    filtrados = filtrados.filter((p) => p.fecha_retiro <= filtros.fechaHasta);
  }

  return ordenarPorCreacionDesc(filtrados);
}

/**
 * ¿El filtro "desde" pide fechas anteriores a lo cargado? Ignora fechas a medio
 * tipear (el input de fecha emite "0002-12-10" mientras se escribe el año),
 * para no disparar una consulta de todo el historial por accidente.
 */
export function necesitaConsultarRango(desdeCargado: string, fechaDesdeFiltro: string): boolean {
  if (!fechaDesdeFiltro || !FECHA_ISO.test(fechaDesdeFiltro)) return false;
  if (fechaDesdeFiltro < FECHA_MINIMA_VALIDA) return false;
  return fechaDesdeFiltro < desdeCargado;
}

const ESTADOS_SELECCIONABLES = new Set(['pendiente de cocina', 'en preparacion', 'listo para entregar']);

/**
 * Deja en la selección solo los pedidos que siguen en la lista y que todavía se
 * pueden seleccionar. Devuelve la misma referencia si no cambió nada.
 */
export function podarSeleccion(seleccion: string[], pedidos: Pedido[]): string[] {
  if (seleccion.length === 0) return seleccion;
  const porId = new Map(pedidos.map((p) => [p.id, p]));
  const podada = seleccion.filter((id) => {
    const pedido = porId.get(id);
    if (!pedido) return false;
    return ESTADOS_SELECCIONABLES.has(normalizeEstado(pedido.estado_pedido));
  });
  return podada.length === seleccion.length ? seleccion : podada;
}

const ESTADOS_CERRADOS_NORMALIZADOS = new Set(ESTADOS_CERRADOS.map((e) => normalizeEstado(e)));

/**
 * ¿Este pedido forma parte de la carga base? Sirve para decidir si un cambio en
 * tiempo real de un pedido que no estaba en pantalla se agrega o se ignora.
 */
export function perteneceALista(pedido: Pedido, desdeCargado: string): boolean {
  if (pedido.fecha_retiro && pedido.fecha_retiro >= desdeCargado) return true;
  return !ESTADOS_CERRADOS_NORMALIZADOS.has(normalizeEstado(pedido.estado_pedido));
}

/** Filtro `or` de PostgREST para los pedidos abiertos (sin estado o no cerrados). */
export const filtroPendientesOr = (): string =>
  `estado_pedido.is.null,estado_pedido.not.in.(${ESTADOS_CERRADOS.map((e) => `"${e}"`).join(',')})`;

/** Escapa los comodines de `ilike` para buscar el texto tal cual. */
export const patronIlike = (texto: string): string =>
  `%${texto.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
