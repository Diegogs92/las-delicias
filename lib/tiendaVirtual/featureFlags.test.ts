import { describe, expect, it } from 'vitest';
import { sanguchitosHabilitado } from './featureFlags';

describe('sanguchitosHabilitado', () => {
  it('está apagado por defecto', () => {
    expect(sanguchitosHabilitado(undefined)).toBe(false);
    expect(sanguchitosHabilitado('')).toBe(false);
  });

  it('solo se prende con "true" o "1"', () => {
    expect(sanguchitosHabilitado('true')).toBe(true);
    expect(sanguchitosHabilitado('1')).toBe(true);
  });

  it('cualquier otro valor lo deja apagado', () => {
    expect(sanguchitosHabilitado('false')).toBe(false);
    expect(sanguchitosHabilitado('0')).toBe(false);
    expect(sanguchitosHabilitado('si')).toBe(false);
  });
});
