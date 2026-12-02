/**
 * Sugerencias de dirección para envíos (Nominatim / OpenStreetMap).
 *
 * Funciones puras: la página hace el fetch y usa esto para armar la consulta,
 * elegir qué resultados mostrar y cómo rotularlos.
 */

export type SugerenciaNominatim = {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    house_number?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
};

/**
 * Localidad con la que se completa la búsqueda. "Tucumán" a secas es la
 * provincia, y Nominatim devolvía la misma calle en Monteros o Tafí Viejo.
 */
export const LOCALIDAD_ENVIOS = 'San Miguel de Tucumán, Tucumán, Argentina';

/**
 * Altura escrita por el cliente: el número del FINAL. El primero puede ser
 * parte del nombre de la calle ("25 de Mayo 145", "9 de Julio 1200").
 */
export function alturaEscrita(consulta: string): string {
  return (consulta.trim().match(/\s(\d+[a-zA-Z]?)$/) ?? [])[1] ?? '';
}

/** Etiqueta legible: "Calle altura, ciudad, provincia, país". */
export function etiquetaSugerencia(consulta: string, item: SugerenciaNominatim): string {
  const crudo = String(item.display_name ?? '').trim();
  const address = item.address ?? {};
  const altura = String(address.house_number ?? '').trim() || alturaEscrita(consulta);
  const calle = String(address.road ?? '').trim();
  if (!calle) return normalizarTucuman(crudo);

  const ciudad = String(address.city ?? address.town ?? address.village ?? '').trim();
  const provincia = String(address.state ?? '').trim() || 'Tucumán';
  const pais = String(address.country ?? '').trim() || 'Argentina';
  const primeraLinea = [calle, altura].filter(Boolean).join(' ');
  return normalizarTucuman([primeraLinea, ciudad, provincia, pais].filter(Boolean).join(', '));
}

/**
 * Si el mapa encontró la altura exacta que escribió el cliente, muestra solo
 * esa: los tramos de la misma calle sin altura llevan a otro punto. Si no hay
 * coincidencia exacta (la altura no está cargada en el mapa), quedan los tramos.
 */
export function filtrarSugerencias<T extends SugerenciaNominatim>(consulta: string, items: T[]): T[] {
  const altura = alturaEscrita(consulta).toLowerCase();
  if (!altura) return items;
  const exactas = items.filter((item) => String(item.address?.house_number ?? '').trim().toLowerCase() === altura);
  return exactas.length > 0 ? exactas : items;
}

const normalizarTucuman = (texto: string) => texto.replace(/\bTucuman\b/gi, 'Tucumán');

export type SugerenciaDireccion = { displayName: string; lat: string; lon: string };

const claveEtiqueta = (valor: string) =>
  valor
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Lo que se muestra en la lista: filtrado por altura, rotulado y sin etiquetas repetidas. */
export function sugerenciasParaMostrar(consulta: string, items: SugerenciaNominatim[]): SugerenciaDireccion[] {
  const vistas = new Set<string>();
  const resultado: SugerenciaDireccion[] = [];
  for (const item of filtrarSugerencias(consulta, items)) {
    const displayName = etiquetaSugerencia(consulta, item);
    if (!displayName) continue;
    const clave = claveEtiqueta(displayName);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    resultado.push({ displayName, lat: String(item.lat ?? ''), lon: String(item.lon ?? '') });
  }
  return resultado;
}
