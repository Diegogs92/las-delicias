import { describe, expect, it } from 'vitest';
import {
  DELIVERY_ZONE_BOUNDS,
  DELIVERY_ZONE_POLYGON,
  MARGEN_BUSQUEDA_GRADOS,
  isDentroDeZonaEnvio,
  parametrosBusquedaDireccion,
  puntoEnPoligono,
  ubicacionDesdePin,
  ubicacionPin,
} from './zonaEnvio';
import { LOCALIDAD_ENVIOS } from './direcciones';

// Centro aproximado de la zona (promedio de los cuatro vértices).
const CENTRO = { lat: -26.8229, lon: -65.2233 };
// Yerba Buena: bien al oeste de Av. América.
const YERBA_BUENA = { lat: -26.81, lon: -65.3 };

describe('zona de envíos', () => {
  it('conserva los cuatro vértices del polígono real', () => {
    expect(DELIVERY_ZONE_POLYGON).toEqual([
      [-65.24799554855868, -26.807985454964314],
      [-65.19387972385401, -26.81864012645304],
      [-65.19850178502627, -26.838304614974888],
      [-65.25265968615113, -26.826499944921938],
    ]);
  });

  it('el bounding box envuelve al polígono', () => {
    expect(DELIVERY_ZONE_BOUNDS).toEqual({
      minLat: -26.838304614974888,
      maxLat: -26.807985454964314,
      minLon: -65.25265968615113,
      maxLon: -65.19387972385401,
    });
  });

  it('puntoEnPoligono distingue adentro de afuera', () => {
    expect(puntoEnPoligono(CENTRO.lat, CENTRO.lon, DELIVERY_ZONE_POLYGON)).toBe(true);
    expect(puntoEnPoligono(YERBA_BUENA.lat, YERBA_BUENA.lon, DELIVERY_ZONE_POLYGON)).toBe(false);
  });

  it('isDentroDeZonaEnvio acepta textos o números', () => {
    expect(isDentroDeZonaEnvio(String(CENTRO.lat), String(CENTRO.lon))).toBe(true);
    expect(isDentroDeZonaEnvio(CENTRO.lat, CENTRO.lon)).toBe(true);
    expect(isDentroDeZonaEnvio(YERBA_BUENA.lat, YERBA_BUENA.lon)).toBe(false);
  });

  it('sin coordenadas válidas no hay envío', () => {
    expect(isDentroDeZonaEnvio('', '')).toBe(false);
    expect(isDentroDeZonaEnvio('abc', '-65.22')).toBe(false);
    expect(isDentroDeZonaEnvio(null, undefined)).toBe(false);
    expect(isDentroDeZonaEnvio(Number.NaN, CENTRO.lon)).toBe(false);
  });
});

describe('parametrosBusquedaDireccion', () => {
  it('completa la localidad y acota la búsqueda a la zona con margen', () => {
    const params = parametrosBusquedaDireccion('San Martín 500');
    expect(params.get('q')).toBe(`San Martín 500, ${LOCALIDAD_ENVIOS}`);
    expect(params.get('bounded')).toBe('1');
    expect(params.get('countrycodes')).toBe('ar');
    expect(params.get('viewbox')).toBe(
      [
        DELIVERY_ZONE_BOUNDS.minLon - MARGEN_BUSQUEDA_GRADOS,
        DELIVERY_ZONE_BOUNDS.maxLat + MARGEN_BUSQUEDA_GRADOS,
        DELIVERY_ZONE_BOUNDS.maxLon + MARGEN_BUSQUEDA_GRADOS,
        DELIVERY_ZONE_BOUNDS.minLat - MARGEN_BUSQUEDA_GRADOS,
      ].join(',')
    );
  });
});

describe('ubicacionPin / ubicacionDesdePin', () => {
  it('guarda y recupera las coordenadas como "lat,lon"', () => {
    expect(ubicacionPin(CENTRO.lat, CENTRO.lon)).toBe('-26.8229,-65.2233');
    expect(ubicacionDesdePin('-26.8229,-65.2233')).toEqual({ lat: -26.8229, lon: -65.2233 });
  });

  it('un pin vacío o roto no da coordenadas', () => {
    expect(ubicacionDesdePin(null)).toBeNull();
    expect(ubicacionDesdePin('')).toBeNull();
    expect(ubicacionDesdePin('hola')).toBeNull();
    expect(ubicacionDesdePin('-26.8,')).toBeNull();
  });
});
