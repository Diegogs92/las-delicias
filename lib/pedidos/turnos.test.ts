import { describe, expect, it } from 'vitest';
import { formatTurnoConRango, horarioAtencionEspecial, rangoTurnoRetiro } from './turnos';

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

describe('horario especial 24 y 31 de diciembre (7 a 17 hs)', () => {
  it('la tarde termina a las 17 hs', () => {
    expect(rangoTurnoRetiro('18:00:00', '2026-12-24')).toBe('13 a 17 hs');
    expect(rangoTurnoRetiro('18:00:00', '2026-12-31')).toBe('13 a 17 hs');
    expect(formatTurnoConRango('18:00:00', '2026-12-24')).toBe('Tarde (13 a 17 hs)');
  });

  it('la mañana y el mediodía no cambian', () => {
    expect(rangoTurnoRetiro('09:00:00', '2026-12-24')).toBe('9 a 11 hs');
    expect(rangoTurnoRetiro('12:00:00', '2026-12-31')).toBe('11 a 13 hs');
  });

  it('el resto de los días sigue igual', () => {
    expect(rangoTurnoRetiro('18:00:00', '2026-12-23')).toBe('16:30 a 19 hs');
    expect(rangoTurnoRetiro('18:00:00', null)).toBe('16:30 a 19 hs');
  });

  it('avisa el horario de atención solo esos días', () => {
    expect(horarioAtencionEspecial('2026-12-24')).toBe('7 a 17 hs');
    expect(horarioAtencionEspecial('2027-12-31')).toBe('7 a 17 hs');
    expect(horarioAtencionEspecial('2026-12-23')).toBeNull();
    expect(horarioAtencionEspecial(null)).toBeNull();
  });
});
