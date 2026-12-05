import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CAPACIDAD_PRODUCCION,
  categoriasPorVariedadDesdeFilas,
  consultarDisponibilidad,
  contarUnidadesProduccion,
  cuentaParaLimite,
  evaluarCupo,
  getCapacidadPorFecha,
  mensajeCupoNoVerificado,
  unidadesRestantes,
} from './capacidad';

describe('CAPACIDAD_PRODUCCION', () => {
  it('tiene los cupos de las fiestas 2026 y nada más', () => {
    expect(CAPACIDAD_PRODUCCION).toEqual({
      '2026-12-23': 12000,
      '2026-12-24': 8000,
      '2026-12-30': 12000,
      '2026-12-31': 8000,
    });
  });

  it('el resto de las fechas no tiene cupo', () => {
    expect(getCapacidadPorFecha('2026-12-22')).toBeNull();
    expect(getCapacidadPorFecha('2025-12-24')).toBeNull();
    expect(getCapacidadPorFecha('')).toBeNull();
    expect(getCapacidadPorFecha(null)).toBeNull();
  });
});

describe('cuentaParaLimite', () => {
  it('no cuentan Picadas ni Bocaditos', () => {
    expect(cuentaParaLimite('Picada', {})).toBe(false);
    expect(cuentaParaLimite('Bocaditos', {})).toBe(false);
  });

  it('cuentan los sándwiches, incluidos los surtidos y las variedades desconocidas', () => {
    expect(cuentaParaLimite('Ternera y queso', {})).toBe(true);
    expect(cuentaParaLimite('Surtidos', {})).toBe(true);
    expect(cuentaParaLimite('Variedad nueva', {})).toBe(true);
  });

  it('manda la categoría del catálogo sobre la de base', () => {
    expect(cuentaParaLimite('Tabla de fiambres', { 'Tabla de fiambres': 'Picadas' })).toBe(false);
    expect(cuentaParaLimite('Bocaditos', { Bocaditos: 'Sandwiches' })).toBe(true);
  });
});

describe('categoriasPorVariedadDesdeFilas', () => {
  it('arma variedad -> categoría y cae en la de base si la fila no la trae', () => {
    expect(
      categoriasPorVariedadDesdeFilas([
        { variedad: ' Tabla ', categoria: 'Picadas' },
        { variedad: 'Picada', categoria: null },
        { variedad: '', categoria: 'Picadas' },
      ])
    ).toEqual({ Tabla: 'Picadas', Picada: 'Picadas' });
  });
});

describe('contarUnidadesProduccion', () => {
  it('suma solo las unidades de sándwiches', () => {
    expect(
      contarUnidadesProduccion(
        [
          { variedad: 'Ternera y queso', cantidad: 48 },
          { variedad: 'Surtidos', cantidad: 5 },
          { variedad: 'Picada', cantidad: 3 },
          { variedad: 'Bocaditos', cantidad: 100 },
          { variedad: 'Pollo y verdura', cantidad: null },
        ],
        {}
      )
    ).toBe(53);
  });

  it('sin filas suma cero', () => {
    expect(contarUnidadesProduccion(null, {})).toBe(0);
  });
});

describe('unidadesRestantes', () => {
  it('resta lo usado del cupo y nunca baja de cero', () => {
    expect(unidadesRestantes(8000, 7900)).toBe(100);
    expect(unidadesRestantes(8000, 8000)).toBe(0);
    expect(unidadesRestantes(8000, 9000)).toBe(0);
  });
});

describe('evaluarCupo', () => {
  const FECHA = '2026-12-24';

  it('permite pedir justo lo que queda', () => {
    expect(evaluarCupo({ fecha: FECHA, restantes: 48, unidades: 48 })).toEqual({ estado: 'disponible' });
  });

  it('avisa que el día está agotado', () => {
    expect(evaluarCupo({ fecha: FECHA, restantes: 0, unidades: 8 })).toEqual({
      estado: 'agotado',
      mensaje: 'Ya no quedan sanguchitos para el 24/12. Elegí otro día.',
    });
  });

  it('si queda menos que el pedido mínimo, el día está agotado', () => {
    expect(evaluarCupo({ fecha: FECHA, restantes: 7, unidades: 0 }).estado).toBe('agotado');
  });

  it('dice cuántos quedan cuando el pedido se pasa', () => {
    expect(evaluarCupo({ fecha: FECHA, restantes: 40, unidades: 48 })).toEqual({
      estado: 'excedido',
      mensaje: 'Para el 24/12 solo quedan 40 sanguchitos. Bajá la cantidad o elegí otro día.',
    });
  });

  it('el mensaje de verificación fallida pide reintentar', () => {
    expect(mensajeCupoNoVerificado(FECHA)).toBe(
      'No pudimos verificar la disponibilidad para el 24/12. Probá de nuevo en un momento.'
    );
  });
});

describe('consultarDisponibilidad', () => {
  afterEach(() => vi.unstubAllGlobals());

  const responder = (status: number, cuerpo: unknown) => {
    const fetchFalso = vi.fn(async () => new Response(JSON.stringify(cuerpo), { status }));
    vi.stubGlobal('fetch', fetchFalso);
    return fetchFalso;
  };

  it('devuelve cupo, usadas y restantes', async () => {
    const fetchFalso = responder(200, { ok: true, fecha: '2026-12-24', capacidad: 8000, usadas: 100, restantes: 7900 });
    await expect(consultarDisponibilidad('2026-12-24')).resolves.toEqual({
      fecha: '2026-12-24',
      capacidad: 8000,
      usadas: 100,
      restantes: 7900,
    });
    expect(fetchFalso).toHaveBeenCalledWith(
      '/api/tienda-virtual/capacidad?fecha=2026-12-24',
      expect.objectContaining({ cache: 'no-store' })
    );
  });

  it('falla si el servidor no pudo calcular', async () => {
    responder(503, { ok: false, error: 'sin datos' });
    await expect(consultarDisponibilidad('2026-12-24')).rejects.toThrow();
  });

  it('falla si la respuesta no trae números', async () => {
    responder(200, { ok: true, capacidad: 8000 });
    await expect(consultarDisponibilidad('2026-12-24')).rejects.toThrow();
  });
});
