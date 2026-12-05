import { describe, expect, it } from 'vitest';
import { esVariedadVeggie } from './veggie';

describe('esVariedadVeggie', () => {
  it('reconoce las variedades marcadas como veggie en el catálogo base', () => {
    expect(esVariedadVeggie('Roquefort y nueces')).toBe(true);
    expect(esVariedadVeggie('Queso y roquefort')).toBe(true);
  });

  it('ignora mayúsculas, tildes y espacios de más', () => {
    expect(esVariedadVeggie('  QUESO,  huevo y MORRONES ')).toBe(true);
  });

  it('no marca las variedades con carne ni las surtidas', () => {
    expect(esVariedadVeggie('Jamón cocido y roquefort')).toBe(false);
    expect(esVariedadVeggie('Pollo, huevo y aceitunas')).toBe(false);
    expect(esVariedadVeggie('Surtidos sin verduras')).toBe(false);
  });

  it('una variedad desconocida no se marca', () => {
    expect(esVariedadVeggie('Variedad nueva')).toBe(false);
    expect(esVariedadVeggie('')).toBe(false);
  });
});
