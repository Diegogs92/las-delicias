import { describe, expect, it } from 'vitest';

import { evaluarPresentismo, tienePresentismo } from './presentismo';

describe('evaluarPresentismo', () => {
  it('mantiene el presentismo cuando no hay novedades', () => {
    expect(evaluarPresentismo({})).toEqual({ mantiene: true, motivos: [] });
  });

  it('pierde el presentismo con cualquier falta, sin importar la justificación', () => {
    const resultado = evaluarPresentismo({ faltas: 1 });
    expect(resultado.mantiene).toBe(false);
    expect(resultado.motivos).toContain('Faltas en el período');
  });

  it('mantiene el presentismo con menos de 3 llegadas tarde', () => {
    expect(tienePresentismo({ llegadasTarde: 2 })).toBe(true);
  });

  it('pierde el presentismo con 3 llegadas tarde', () => {
    expect(tienePresentismo({ llegadasTarde: 3 })).toBe(false);
  });

  it('pierde el presentismo con cualquier día de vacaciones', () => {
    expect(tienePresentismo({ vacaciones: 1 })).toBe(false);
  });

  it('pierde el presentismo con licencia sin certificado', () => {
    expect(tienePresentismo({ licenciasSinCert: 1 })).toBe(false);
  });

  it('acumula todos los motivos aplicables', () => {
    const resultado = evaluarPresentismo({
      faltas: 2,
      llegadasTarde: 4,
      vacaciones: 1,
      licenciasSinCert: 1,
    });
    expect(resultado.mantiene).toBe(false);
    expect(resultado.motivos).toHaveLength(4);
  });
});
