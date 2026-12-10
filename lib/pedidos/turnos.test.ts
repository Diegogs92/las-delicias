import { describe, expect, it } from 'vitest';
import { formatTurnoConRango, rangoTurnoRetiro } from './turnos';

describe('rangoTurnoRetiro', () => {
  it('devuelve el rango de cada turno', () => {
    expect(rangoTurnoRetiro('09:00:00')).toBe('9 a 11 hs');
    expect(rangoTurnoRetiro('12:00:00')).toBe('11 a 13 hs');
    expect(rangoTurnoRetiro('18:00:00')).toBe('16:30 a 19 hs');
  });

  it('entiende también la etiqueta y devuelve vacío si no conoce el turno', () => {
    expect(rangoTurnoRetiro('Mañana')).toBe('9 a 11 hs');
    expect(rangoTurnoRetiro('10:00:00')).toBe('');
    expect(rangoTurnoRetiro(null)).toBe('');
  });
});

describe('formatTurnoConRango', () => {
  it('une la etiqueta con el rango', () => {
    expect(formatTurnoConRango('12:00:00')).toBe('Mediodía (11 a 13 hs)');
  });

  it('sin rango conocido deja solo lo que ya mostraba', () => {
    expect(formatTurnoConRango('10:00:00')).toBe('10:00');
  });
});
