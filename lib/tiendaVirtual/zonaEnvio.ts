/**
 * Zona de envíos de la tienda virtual: única fuente para la tienda, los
 * Sanguchitos y la validación del servidor. Funciones puras.
 */

import { LOCALIDAD_ENVIOS } from '@/lib/tiendaVirtual/direcciones';

/**
 * Polígono real delimitado por Av. Avellaneda, General Paz, Av. América y
 * España. Vértices en [lon, lat], recorriendo el perímetro en orden.
 */
export const DELIVERY_ZONE_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-65.24799554855868, -26.807985454964314], // NO
  [-65.19387972385401, -26.81864012645304], // NE
  [-65.19850178502627, -26.838304614974888], // SE
  [-65.25265968615113, -26.826499944921938], // SO
];

/** Bounding box del polígono, para orientar (viewbox) las sugerencias de Nominatim. */
export const DELIVERY_ZONE_BOUNDS = DELIVERY_ZONE_POLYGON.reduce(
  (acc, [lon, lat]) => ({
    minLat: Math.min(acc.minLat, lat),
    maxLat: Math.max(acc.maxLat, lat),
    minLon: Math.min(acc.minLon, lon),
    maxLon: Math.max(acc.maxLon, lon),
  }),
  { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity }
);

/** Margen alrededor de la zona para buscar direcciones (~1 km). */
export const MARGEN_BUSQUEDA_GRADOS = 0.01;

/** Ray casting: ¿el punto (lat, lon) cae dentro del polígono? */
export function puntoEnPoligono(lat: number, lon: number, poly: ReadonlyArray<readonly [number, number]>): boolean {
  let dentro = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [lonI, latI] = poly[i];
    const [lonJ, latJ] = poly[j];
    const cruza = latI > lat !== latJ > lat && lon < ((lonJ - lonI) * (lat - latI)) / (latJ - latI) + lonI;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

const aCoordenada = (valor: unknown): number | null => {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor !== 'string' || valor.trim() === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
};

/**
 * true solo si hay coordenadas válidas Y caen dentro del polígono. Sin
 * coordenadas válidas => false (bloqueo duro: no se puede confirmar el envío).
 */
export function isDentroDeZonaEnvio(lat: unknown, lon: unknown): boolean {
  const latNum = aCoordenada(lat);
  const lonNum = aCoordenada(lon);
  if (latNum == null || lonNum == null) return false;
  return puntoEnPoligono(latNum, lonNum, DELIVERY_ZONE_POLYGON);
}

/** Coordenadas leídas de la entrada, o null si no son números válidos. */
export function coordenadasValidas(lat: unknown, lon: unknown): { lat: number; lon: number } | null {
  const latNum = aCoordenada(lat);
  const lonNum = aCoordenada(lon);
  if (latNum == null || lonNum == null) return null;
  return { lat: latNum, lon: lonNum };
}

/**
 * Consulta a Nominatim: solo resultados dentro de la zona de envíos más un
 * margen. Así no aparece la misma calle en otras localidades, y una dirección
 * apenas afuera igual se sugiere y se marca como fuera de zona.
 */
export function parametrosBusquedaDireccion(consulta: string): URLSearchParams {
  const b = DELIVERY_ZONE_BOUNDS;
  const m = MARGEN_BUSQUEDA_GRADOS;
  return new URLSearchParams({
    q: `${consulta}, ${LOCALIDAD_ENVIOS}`,
    format: 'jsonv2',
    addressdetails: '1',
    countrycodes: 'ar',
    limit: '5',
    viewbox: `${b.minLon - m},${b.maxLat + m},${b.maxLon + m},${b.minLat - m}`,
    bounded: '1',
  });
}

/** Forma en que se guardan las coordenadas en `ubicacion_pin`: "lat,lon". */
export const ubicacionPin = (lat: number, lon: number): string => `${lat},${lon}`;

export function ubicacionDesdePin(pin: string | null | undefined): { lat: number; lon: number } | null {
  const partes = String(pin ?? '').split(',');
  if (partes.length !== 2) return null;
  return coordenadasValidas(partes[0].trim(), partes[1].trim());
}
