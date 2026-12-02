import { describe, expect, it } from 'vitest';
import {
  alturaEscrita,
  etiquetaSugerencia,
  filtrarSugerencias,
  sugerenciasParaMostrar,
  type SugerenciaNominatim,
} from './direcciones';

const calle = (houseNumber?: string, extra: Partial<SugerenciaNominatim['address']> = {}): SugerenciaNominatim => ({
  display_name: 'x',
  lat: '-26.83',
  lon: '-65.20',
  address: { road: '25 de Mayo de 1810', house_number: houseNumber, city: 'San Miguel de Tucumán', state: 'Tucumán', ...extra },
});

describe('alturaEscrita', () => {
  it('toma el número del final, no el que es parte del nombre de la calle', () => {
    expect(alturaEscrita('25 de Mayo 145')).toBe('145');
    expect(alturaEscrita('9 de Julio 1200')).toBe('1200');
  });

  it('acepta una letra pegada a la altura', () => {
    expect(alturaEscrita('Laprida 410B')).toBe('410B');
  });

  it('sin altura al final devuelve vacío', () => {
    expect(alturaEscrita('25 de Mayo')).toBe('');
    expect(alturaEscrita('Av. Mate de Luna')).toBe('');
  });
});

describe('etiquetaSugerencia', () => {
  it('usa la altura que devolvió el mapa', () => {
    expect(etiquetaSugerencia('25 de Mayo 145', calle('145'))).toBe('25 de Mayo de 1810 145, San Miguel de Tucumán, Tucumán, Argentina');
  });

  it('si el mapa no trae altura usa la escrita (la del final)', () => {
    expect(etiquetaSugerencia('25 de Mayo 145', calle(undefined))).toBe('25 de Mayo de 1810 145, San Miguel de Tucumán, Tucumán, Argentina');
  });

  it('nunca usa el número del nombre de la calle como altura', () => {
    expect(etiquetaSugerencia('25 de Mayo', calle(undefined))).toBe('25 de Mayo de 1810, San Miguel de Tucumán, Tucumán, Argentina');
  });
});

describe('filtrarSugerencias', () => {
  it('si hay coincidencia exacta de altura, muestra solo esas', () => {
    const exacta = calle('145');
    const tramos = [calle(undefined), calle(undefined)];
    expect(filtrarSugerencias('25 de Mayo 145', [...tramos, exacta])).toEqual([exacta]);
  });

  it('si no hay coincidencia exacta, deja los tramos de la calle', () => {
    const tramos = [calle(undefined), calle('147')];
    expect(filtrarSugerencias('25 de Mayo 145', tramos)).toEqual(tramos);
  });

  it('sin altura escrita no filtra', () => {
    const tramos = [calle(undefined), calle('25')];
    expect(filtrarSugerencias('25 de Mayo', tramos)).toEqual(tramos);
  });
});

describe('sugerenciasParaMostrar', () => {
  it('rotula, conserva coordenadas y no repite la misma etiqueta', () => {
    const r = sugerenciasParaMostrar('25 de Mayo 145', [calle('145'), calle('145'), { display_name: '', lat: '1', lon: '1' }]);
    expect(r).toEqual([
      { displayName: '25 de Mayo de 1810 145, San Miguel de Tucumán, Tucumán, Argentina', lat: '-26.83', lon: '-65.20' },
    ]);
  });

  it('sin resultados devuelve una lista vacía', () => {
    expect(sugerenciasParaMostrar('x', [])).toEqual([]);
  });
});
