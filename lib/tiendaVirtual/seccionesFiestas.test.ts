import { describe, expect, it } from 'vitest';
import { esSeccionFiestas, esTemporadaFiestas, ordenarSecciones } from './seccionesFiestas';

const DICIEMBRE = new Date('2026-12-16T15:00:00Z');
const NOVIEMBRE = new Date('2026-11-20T15:00:00Z');

describe('esSeccionFiestas', () => {
  it('reconoce las secciones de fiestas sin importar mayúsculas', () => {
    expect(esSeccionFiestas('COMBOS FIESTAS')).toBe(true);
    expect(esSeccionFiestas('Navidad')).toBe(true);
    expect(esSeccionFiestas('PANADERIA')).toBe(false);
  });
});

describe('esTemporadaFiestas', () => {
  it('es temporada en diciembre, en hora de Argentina', () => {
    expect(esTemporadaFiestas(DICIEMBRE)).toBe(true);
    expect(esTemporadaFiestas(NOVIEMBRE)).toBe(false);
    // 1/12 a las 01:00 UTC todavía es 30/11 en Argentina.
    expect(esTemporadaFiestas(new Date('2026-12-01T01:00:00Z'))).toBe(false);
    // 1/1 a las 01:00 UTC todavía es 31/12 en Argentina.
    expect(esTemporadaFiestas(new Date('2027-01-01T01:00:00Z'))).toBe(true);
  });
});

describe('ordenarSecciones', () => {
  const SECCIONES = ['Promos', 'PANADERIA', 'NAVIDAD', 'PASTELERIA', 'COMBOS FIESTAS'];

  it('en diciembre las de fiestas van primero: combos y después navidad', () => {
    expect(ordenarSecciones(SECCIONES, DICIEMBRE)).toEqual([
      'COMBOS FIESTAS',
      'NAVIDAD',
      'Promos',
      'PANADERIA',
      'PASTELERIA',
    ]);
  });

  it('fuera de diciembre se respeta el orden original', () => {
    expect(ordenarSecciones(SECCIONES, NOVIEMBRE)).toEqual(SECCIONES);
  });

  it('sin secciones de fiestas no cambia nada', () => {
    expect(ordenarSecciones(['PANADERIA', 'PASTELERIA'], DICIEMBRE)).toEqual(['PANADERIA', 'PASTELERIA']);
  });
});
