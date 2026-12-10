import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  armarDisponibilidad,
  CAPACIDAD_POR_FRANJA,
  CAPACIDAD_PRODUCCION,
  categoriasPorVariedadDesdeFilas,
  consultarDisponibilidad,
  contarUnidadesProduccion,
  controlarCupoInterno,
  cuentaParaLimite,
  franjasDelTurno,
  descontarPedidoPropio,
  evaluarCupo,
  evaluarCupoDia,
  evaluarCupoFranja,
  franjaAgotada,
  resumenFranjas,
  franjaDeHora,
  getCapacidadFranja,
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

describe('CAPACIDAD_POR_FRANJA', () => {
  it('parte cada día con cupo en mañana y tarde iguales', () => {
    expect(CAPACIDAD_POR_FRANJA).toEqual({
      '2026-12-23': { manana: 6000, tarde: 6000 },
      '2026-12-24': { manana: 4000, tarde: 4000 },
      '2026-12-30': { manana: 6000, tarde: 6000 },
      '2026-12-31': { manana: 4000, tarde: 4000 },
    });
  });

  it('las dos mitades suman el cupo del día', () => {
    for (const [fecha, franjas] of Object.entries(CAPACIDAD_POR_FRANJA)) {
      expect(franjas.manana + franjas.tarde).toBe(CAPACIDAD_PRODUCCION[fecha]);
    }
  });

  it('getCapacidadFranja: null en fechas sin cupo', () => {
    expect(getCapacidadFranja('2026-12-24', 'tarde')).toBe(4000);
    expect(getCapacidadFranja('2026-12-23', 'manana')).toBe(6000);
    expect(getCapacidadFranja('2026-12-22', 'manana')).toBeNull();
    expect(getCapacidadFranja(null, 'tarde')).toBeNull();
  });
});

describe('franjaDeHora', () => {
  it.each([
    ['09:00:00', 'manana'],
    ['12:00:00', 'manana'],
    ['14:59', 'manana'],
    ['7:30', 'manana'],
    ['15:00', 'tarde'],
    ['18:00:00', 'tarde'],
    ['23:59:00', 'tarde'],
    ['Mañana', 'manana'],
    ['Mediodía', 'manana'],
    ['tarde', 'tarde'],
  ])('%s -> %s', (hora, franja) => {
    expect(franjaDeHora(hora)).toBe(franja);
  });

  it.each([null, undefined, '', '   ', 'a convenir', '25:00', '12:75', '1800'])('%s no tiene franja', (hora) => {
    expect(franjaDeHora(hora as string | null | undefined)).toBeNull();
  });
});

describe('armarDisponibilidad', () => {
  const FECHA = '2026-12-24';

  it('sin cupo para la fecha devuelve null', () => {
    expect(armarDisponibilidad('2026-12-22', { manana: 0, tarde: 0, sinHorario: 0 })).toBeNull();
  });

  it('arma el día y cada franja', () => {
    expect(armarDisponibilidad(FECHA, { manana: 1000, tarde: 300, sinHorario: 0 })).toEqual({
      fecha: FECHA,
      capacidad: 8000,
      usadas: 1300,
      restantes: 6700,
      sinHorario: 0,
      franjas: {
        manana: { capacidad: 4000, usadas: 1000, restantes: 3000 },
        tarde: { capacidad: 4000, usadas: 300, restantes: 3700 },
      },
    });
  });

  it('los pedidos sin horario cuentan una vez en el día y ocupan las dos franjas', () => {
    const disponibilidad = armarDisponibilidad(FECHA, { manana: 1000, tarde: 300, sinHorario: 200 })!;
    expect(disponibilidad.usadas).toBe(1500);
    expect(disponibilidad.restantes).toBe(6500);
    expect(disponibilidad.franjas.manana).toEqual({ capacidad: 4000, usadas: 1200, restantes: 2800 });
    expect(disponibilidad.franjas.tarde).toEqual({ capacidad: 4000, usadas: 500, restantes: 3500 });
  });

  it('una franja nunca ofrece más de lo que queda en el día ni baja de cero', () => {
    const disponibilidad = armarDisponibilidad(FECHA, { manana: 5000, tarde: 2900, sinHorario: 0 })!;
    expect(disponibilidad.restantes).toBe(100);
    expect(disponibilidad.franjas.manana.restantes).toBe(0);
    expect(disponibilidad.franjas.tarde.restantes).toBe(100);
  });
});

describe('descontarPedidoPropio', () => {
  const FECHA = '2026-12-24';

  it('saca las unidades del pedido que se edita de su franja y del día', () => {
    const base = armarDisponibilidad(FECHA, { manana: 1000, tarde: 300, sinHorario: 0 })!;
    expect(descontarPedidoPropio(base, { franja: 'manana', unidades: 400 })).toEqual(
      armarDisponibilidad(FECHA, { manana: 600, tarde: 300, sinHorario: 0 })
    );
  });

  it('un pedido propio sin horario se descuenta de los sin horario', () => {
    const base = armarDisponibilidad(FECHA, { manana: 1000, tarde: 300, sinHorario: 200 })!;
    expect(descontarPedidoPropio(base, { franja: null, unidades: 200 })).toEqual(
      armarDisponibilidad(FECHA, { manana: 1000, tarde: 300, sinHorario: 0 })
    );
  });

  it('nunca deja usos negativos', () => {
    const base = armarDisponibilidad(FECHA, { manana: 100, tarde: 0, sinHorario: 0 })!;
    expect(descontarPedidoPropio(base, { franja: 'manana', unidades: 500 }).franjas.manana.usadas).toBe(0);
  });

  it('sin unidades propias devuelve lo mismo', () => {
    const base = armarDisponibilidad(FECHA, { manana: 100, tarde: 0, sinHorario: 0 })!;
    expect(descontarPedidoPropio(base, { franja: 'tarde', unidades: 0 })).toBe(base);
  });
});

describe('evaluarCupoFranja', () => {
  const FECHA = '2026-12-24';
  const disp = (manana: number, tarde: number, sinHorario = 0) =>
    armarDisponibilidad(FECHA, { manana, tarde, sinHorario })!;

  it('permite pedir justo lo que queda en la franja', () => {
    expect(evaluarCupoFranja({ disponibilidad: disp(3952, 0), franja: 'manana', unidades: 48 })).toEqual({
      estado: 'disponible',
    });
  });

  it('la tarde agotada no frena a la mañana', () => {
    expect(evaluarCupoFranja({ disponibilidad: disp(0, 4000), franja: 'manana', unidades: 48 })).toEqual({
      estado: 'disponible',
    });
  });

  it('avisa la tarde agotada y ofrece la mañana', () => {
    expect(evaluarCupoFranja({ disponibilidad: disp(0, 4000), franja: 'tarde', unidades: 8 })).toEqual({
      estado: 'agotado',
      mensaje: 'Ya no quedan sanguchitos para la tarde del 24/12. Elegí la mañana u otro día.',
    });
  });

  it('avisa la mañana agotada y ofrece la tarde', () => {
    expect(evaluarCupoFranja({ disponibilidad: disp(3995, 0), franja: 'manana', unidades: 8 })).toEqual({
      estado: 'agotado',
      mensaje: 'Ya no quedan sanguchitos para la mañana del 24/12. Elegí la tarde u otro día.',
    });
  });

  it('dice cuántos quedan en la franja cuando el pedido se pasa', () => {
    expect(evaluarCupoFranja({ disponibilidad: disp(0, 3960), franja: 'tarde', unidades: 48 })).toEqual({
      estado: 'excedido',
      mensaje: 'Para la tarde del 24/12 solo quedan 40 sanguchitos. Bajá la cantidad, elegí la mañana u otro día.',
    });
  });

  it('con las dos franjas agotadas avisa el día entero', () => {
    expect(evaluarCupoFranja({ disponibilidad: disp(0, 0, 4000), franja: 'tarde', unidades: 8 })).toEqual({
      estado: 'agotado',
      mensaje: 'Ya no quedan sanguchitos para el 24/12. Elegí otro día.',
    });
  });

  it('sin franja conocida exige lugar en las dos', () => {
    expect(evaluarCupoFranja({ disponibilidad: disp(0, 3960), franja: null, unidades: 48 })).toMatchObject({
      estado: 'excedido',
    });
    expect(evaluarCupoFranja({ disponibilidad: disp(0, 0), franja: null, unidades: 48 })).toEqual({
      estado: 'disponible',
    });
  });
});

describe('evaluarCupoDia', () => {
  const FECHA = '2026-12-24';
  const disp = (manana: number, tarde: number, sinHorario = 0) =>
    armarDisponibilidad(FECHA, { manana, tarde, sinHorario })!;

  it('con lugar en alguna franja el día está disponible', () => {
    expect(evaluarCupoDia(disp(4000, 0), 48)).toEqual({ estado: 'disponible' });
  });

  it('con las dos franjas agotadas el día está agotado aunque sobre total', () => {
    expect(evaluarCupoDia(disp(0, 0, 4000), 8)).toEqual({
      estado: 'agotado',
      mensaje: 'Ya no quedan sanguchitos para el 24/12. Elegí otro día.',
    });
  });

  it('respeta el total del día', () => {
    expect(evaluarCupoDia(disp(3000, 2000), 48)).toEqual({ estado: 'disponible' });
    expect(evaluarCupoDia(disp(3990, 3970), 48)).toMatchObject({ estado: 'excedido' });
  });
});

describe('resumenFranjas', () => {
  const FECHA = '2026-12-24';
  const disp = (manana: number, tarde: number) => armarDisponibilidad(FECHA, { manana, tarde, sinHorario: 0 })!;

  it('dice cuánto queda en cada franja', () => {
    expect(resumenFranjas(disp(132, 0))).toBe('Quedan 3868 sanguchitos para la mañana y 4000 para la tarde.');
  });

  it('avisa la franja agotada y lo que queda en la otra', () => {
    expect(resumenFranjas(disp(4000, 100))).toBe('La mañana está agotada. Quedan 3900 sanguchitos para la tarde.');
    expect(resumenFranjas(disp(10, 3995))).toBe('La tarde está agotada. Quedan 3990 sanguchitos para la mañana.');
  });

  it('con todo agotado lo dice', () => {
    expect(resumenFranjas(disp(4000, 4000))).toBe('Ya no quedan sanguchitos para el 24/12.');
  });
});

describe('franjasDelTurno', () => {
  it('sin turno no controla franjas; con turno, la suya; ilegible, las dos', () => {
    expect(franjasDelTurno('')).toEqual([]);
    expect(franjasDelTurno(null)).toEqual([]);
    expect(franjasDelTurno('12:00:00')).toEqual(['manana']);
    expect(franjasDelTurno('18:00:00')).toEqual(['tarde']);
    expect(franjasDelTurno('a convenir')).toEqual(['manana', 'tarde']);
  });
});

describe('controlarCupoInterno', () => {
  const FECHA = '2026-12-24';
  const disp = (manana: number, tarde: number, sinHorario = 0) =>
    armarDisponibilidad(FECHA, { manana, tarde, sinHorario })!;

  it('informa el día y la franja del turno', () => {
    expect(controlarCupoInterno(disp(1000, 500), ['manana'], 200)).toEqual({
      dia: { capacidad: 8000, total: 1700, restante: 6300 },
      franjas: [{ franja: 'manana', capacidad: 4000, total: 1200, restante: 2800 }],
      mensaje: null,
    });
  });

  it('frena si la franja del turno se pasa aunque el día tenga lugar', () => {
    expect(controlarCupoInterno(disp(0, 3900), ['tarde'], 200).mensaje).toBe(
      'No hay capacidad para la tarde del 24/12. Límite de la tarde: 4.000 sándwiches.'
    );
    expect(controlarCupoInterno(disp(0, 3900), ['manana'], 200).mensaje).toBeNull();
  });

  it('frena primero por el día', () => {
    expect(controlarCupoInterno(disp(3990, 3990), ['manana'], 100).mensaje).toBe(
      'No hay capacidad para el 24/12. Límite diario: 8.000 sándwiches.'
    );
  });

  it('con turno ilegible controla las dos franjas', () => {
    expect(controlarCupoInterno(disp(3950, 0), ['manana', 'tarde'], 100).mensaje).toBe(
      'No hay capacidad para la mañana del 24/12. Límite de la mañana: 4.000 sándwiches.'
    );
  });

  it('justo en el límite de la franja pasa', () => {
    expect(controlarCupoInterno(disp(3900, 0), ['manana'], 100).mensaje).toBeNull();
  });
});

describe('franjaAgotada', () => {
  it('una franja con menos que el mínimo está agotada', () => {
    const disponibilidad = armarDisponibilidad('2026-12-24', { manana: 3995, tarde: 0, sinHorario: 0 })!;
    expect(franjaAgotada(disponibilidad, 'manana')).toBe(true);
    expect(franjaAgotada(disponibilidad, 'tarde')).toBe(false);
  });
});

describe('consultarDisponibilidad', () => {
  afterEach(() => vi.unstubAllGlobals());

  const responder = (status: number, cuerpo: unknown) => {
    const fetchFalso = vi.fn(async () => new Response(JSON.stringify(cuerpo), { status }));
    vi.stubGlobal('fetch', fetchFalso);
    return fetchFalso;
  };

  const RESPUESTA = {
    ok: true,
    fecha: '2026-12-24',
    capacidad: 8000,
    usadas: 100,
    restantes: 7900,
    sinHorario: 0,
    franjas: {
      manana: { capacidad: 4000, usadas: 60, restantes: 3940 },
      tarde: { capacidad: 4000, usadas: 40, restantes: 3960 },
    },
  };

  it('devuelve el día y cada franja', async () => {
    const fetchFalso = responder(200, RESPUESTA);
    const { ok: _ok, ...esperado } = RESPUESTA;
    await expect(consultarDisponibilidad('2026-12-24')).resolves.toEqual(esperado);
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

  it('falla si falta una franja o trae algo que no es número', async () => {
    responder(200, { ...RESPUESTA, franjas: { manana: RESPUESTA.franjas.manana } });
    await expect(consultarDisponibilidad('2026-12-24')).rejects.toThrow();
    responder(200, { ...RESPUESTA, franjas: { ...RESPUESTA.franjas, tarde: { capacidad: 4000, usadas: '1', restantes: 1 } } });
    await expect(consultarDisponibilidad('2026-12-24')).rejects.toThrow();
  });
});
