import { describe, expect, it } from 'vitest';
import { derivarRol, migrateRole, rolPermitido } from './roles';

describe('migrateRole', () => {
  it.each([
    ['user', 'empleado'],
    ['lector', 'estudio'],
    ['salon', 'tienda_virtual'],
    ['fanzolato', 'empleado'],
    ['admin', 'admin'],
    ['stock', 'stock'],
    ['sanguchitos', 'sanguchitos'],
    ['tienda_virtual', 'tienda_virtual'],
    ['cualquiera', 'empleado'],
    ['', 'empleado'],
  ])('%s -> %s', (crudo, esperado) => {
    expect(migrateRole(crudo)).toBe(esperado);
  });
});

describe('derivarRol', () => {
  it('dgarcias siempre es developer', () => {
    expect(derivarRol('dgarcias', 'empleado')).toBe('developer');
    expect(derivarRol('dgarcias', null)).toBe('developer');
  });

  it('el resto migra el rol guardado', () => {
    expect(derivarRol('juan', 'lector')).toBe('estudio');
    expect(derivarRol('juan', null)).toBe('empleado');
  });
});

describe('rolPermitido', () => {
  it('sin lista, cualquier rol con sesion pasa', () => {
    expect(rolPermitido('empleado')).toBe(true);
    expect(rolPermitido('stock', [])).toBe(true);
  });

  it('con lista, solo los roles incluidos', () => {
    expect(rolPermitido('admin', ['admin', 'developer'])).toBe(true);
    expect(rolPermitido('tienda_virtual', ['admin', 'developer'])).toBe(false);
  });
});
