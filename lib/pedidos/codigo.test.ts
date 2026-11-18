import { describe, expect, it } from 'vitest';
import { armarCodigoPedido, prefijoDeCodigo } from './codigo';

describe('prefijoDeCodigo', () => {
  it('usa el prefijo del alcance de la fecha de retiro', () => {
    expect(prefijoDeCodigo('2025-12-24')).toBe('NAV-');
    expect(prefijoDeCodigo('2025-12-31')).toBe('FIN-');
    expect(prefijoDeCodigo('2026-11-19')).toBe('AÑO-');
    expect(prefijoDeCodigo('2025-11-01')).toBe('');
  });
});

describe('armarCodigoPedido', () => {
  it('suma uno al último número y rellena a 6 dígitos', () => {
    expect(armarCodigoPedido('2026-11-19', 122)).toBe('AÑO-000123');
    expect(armarCodigoPedido('2026-11-19', 0)).toBe('AÑO-000001');
  });

  it('sin prefijo para fechas sin alcance', () => {
    expect(armarCodigoPedido('2025-11-01', 9)).toBe('000010');
  });
});
