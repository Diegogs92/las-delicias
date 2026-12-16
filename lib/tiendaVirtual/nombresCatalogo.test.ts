import { describe, expect, it } from 'vitest';
import { existeNombre, normalizarNombreCatalogo } from './nombresCatalogo';

const SECCIONES = ['PANADERIA', 'PASTELERIA', 'PRODUCTOS SIN TACC'];

describe('existeNombre', () => {
  it('reconoce un nombre existente sin importar mayúsculas ni espacios', () => {
    expect(existeNombre(SECCIONES, 'panaderia')).toBe(true);
    expect(existeNombre(SECCIONES, '  Productos   sin tacc ')).toBe(true);
  });

  it('un nombre nuevo no existe', () => {
    expect(existeNombre(SECCIONES, 'Navidad')).toBe(false);
  });
});

describe('normalizarNombreCatalogo', () => {
  it('usa el nombre existente tal como está guardado', () => {
    expect(normalizarNombreCatalogo(SECCIONES, ' pasteleria ')).toBe('PASTELERIA');
  });

  it('un nombre nuevo se guarda en mayúsculas y sin espacios de más', () => {
    expect(normalizarNombreCatalogo(SECCIONES, '  combos   fiestas ')).toBe('COMBOS FIESTAS');
  });

  it('vacío queda vacío', () => {
    expect(normalizarNombreCatalogo(SECCIONES, '   ')).toBe('');
  });
});
