import { describe, expect, it } from 'vitest';
import { remanenteDe, resolverFondoInicial, type ArqueoCierre } from './fondoInicial';

const cierre = (
  fecha: string,
  turno: ArqueoCierre['turno'],
  totalCaja: number,
  enviadoCC: number,
): ArqueoCierre => ({ fecha, turno, totalCaja, enviadoCC });

describe('remanenteDe', () => {
  it('es lo que queda en el cajón tras enviar el sobre a Casa Central', () => {
    expect(remanenteDe(cierre('2026-08-24', 'Tarde', 180_000, 155_000))).toBe(25_000);
  });

  it('nunca es negativo aunque el enviado supere el conteo', () => {
    expect(remanenteDe(cierre('2026-08-24', 'Tarde', 100_000, 130_000))).toBe(0);
  });

  it('trata el envío nulo como cero', () => {
    expect(remanenteDe({ fecha: '2026-08-24', turno: 'Tarde', totalCaja: 40_000, enviadoCC: null })).toBe(40_000);
  });
});

describe('resolverFondoInicial', () => {
  it('la Tarde arranca con el remanente de la Mañana del mismo día', () => {
    const cierres = [cierre('2026-08-25', 'Mañana', 300_000, 275_000)];
    expect(resolverFondoInicial(cierres, '2026-08-25', 'Tarde')).toBe(25_000);
  });

  it('la Mañana arranca con el remanente de la Tarde del día anterior', () => {
    const cierres = [cierre('2026-08-25', 'Tarde', 210_000, 185_000)];
    expect(resolverFondoInicial(cierres, '2026-08-26', 'Mañana')).toBe(25_000);
  });

  it('cuando el día anterior fue de medio día, toma el remanente de esa Mañana', () => {
    // Domingo 2026-08-30: solo turno Mañana. El lunes 31 debe heredar ese remanente,
    // no arrancar en cero (bug del excedente falso de los lunes).
    const cierres = [
      cierre('2026-08-29', 'Tarde', 200_000, 175_000),
      cierre('2026-08-30', 'Mañana', 160_000, 135_000),
    ];
    expect(resolverFondoInicial(cierres, '2026-08-31', 'Mañana')).toBe(25_000);
  });

  it('salta días enteros sin actividad y usa el último turno cerrado', () => {
    const cierres = [cierre('2026-08-20', 'Tarde', 90_000, 65_000)];
    expect(resolverFondoInicial(cierres, '2026-08-27', 'Mañana')).toBe(25_000);
  });

  it('ignora los cierres posteriores al turno consultado', () => {
    const cierres = [
      cierre('2026-08-25', 'Mañana', 100_000, 60_000),
      cierre('2026-08-25', 'Tarde', 900_000, 0),
      cierre('2026-08-26', 'Mañana', 800_000, 0),
    ];
    expect(resolverFondoInicial(cierres, '2026-08-25', 'Tarde')).toBe(40_000);
  });

  it('no se deja confundir por el orden de entrada', () => {
    const cierres = [
      cierre('2026-08-26', 'Mañana', 800_000, 0),
      cierre('2026-08-25', 'Tarde', 210_000, 185_000),
      cierre('2026-08-25', 'Mañana', 100_000, 60_000),
    ];
    expect(resolverFondoInicial(cierres, '2026-08-26', 'Mañana')).toBe(25_000);
  });

  it('devuelve cero cuando no hay ningún cierre previo', () => {
    expect(resolverFondoInicial([], '2026-08-31', 'Mañana')).toBe(0);
    expect(resolverFondoInicial([cierre('2026-08-31', 'Mañana', 50_000, 0)], '2026-08-31', 'Mañana')).toBe(0);
  });
});
