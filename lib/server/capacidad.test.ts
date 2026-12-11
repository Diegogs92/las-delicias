import { describe, expect, it, vi } from 'vitest';
import { calcularDisponibilidad, verificarCupo } from './capacidad';

type Fila = Record<string, any>;

// Como en la base real: `variedad_precios` no tiene columna `id` (su clave es
// `variedad`). Ordenar por una columna que no existe es un error.
const SIN_COLUMNA: Record<string, string[]> = { variedad_precios: ['id'] };

/**
 * Supabase en memoria: aplica los filtros de verdad y corta cada respuesta en
 * `maxFilas`, como PostgREST con su límite de 1000.
 */
function supabaseFalso(tablas: Record<string, Fila[]>, opciones: { maxFilas?: number; falla?: string } = {}) {
  const maxFilas = opciones.maxFilas ?? 1000;
  const consultas: string[] = [];
  return {
    consultas,
    from(tabla: string) {
      consultas.push(tabla);
      let filas = [...(tablas[tabla] ?? [])];
      let desde = 0;
      let errorColumna: string | null = null;
      let hasta = Number.POSITIVE_INFINITY;
      const consulta: any = {
        select: () => consulta,
        eq: (columna: string, valor: unknown) => {
          filas = filas.filter((f) => f[columna] === valor);
          return consulta;
        },
        neq: (columna: string, valor: unknown) => {
          filas = filas.filter((f) => f[columna] !== valor);
          return consulta;
        },
        is: (columna: string, valor: unknown) => {
          filas = filas.filter((f) => (f[columna] ?? null) === valor);
          return consulta;
        },
        order: (columna: string) => {
          if (SIN_COLUMNA[tabla]?.includes(columna)) errorColumna = `column ${tabla}.${columna} does not exist`;
          return consulta;
        },
        range: (a: number, b: number) => {
          desde = a;
          hasta = b;
          return consulta;
        },
        then: (resolver: any, rechazar: any) =>
          Promise.resolve(
            opciones.falla === tabla || errorColumna
              ? { data: null, error: { message: errorColumna ?? 'boom' } }
              : { data: filas.slice(desde, Math.min(hasta + 1, desde + maxFilas)), error: null }
          ).then(resolver, rechazar),
      };
      return consulta;
    },
  };
}

const FECHA = '2026-12-24';

const pedido = (id: string, cantidad: number, extra: Fila = {}): Fila => ({
  id,
  fecha_retiro: FECHA,
  hora_retiro: '09:00:00',
  estado_pedido: 'Pendiente de cocina',
  sandwiches: [{ variedad: 'Ternera y queso', cantidad }],
  ...extra,
});

const orden = (id: string, cantidades: number[], extra: Fila = {}): Fila => ({
  id,
  tipo: 'sanguchitos',
  fecha_retiro: FECHA,
  hora_retiro: '12:00:00',
  estado: 'pendiente_comprobante',
  pedido_real_id: null,
  tienda_virtual_pedido_items: cantidades.map((cantidad) => ({ cantidad })),
  ...extra,
});

describe('calcularDisponibilidad', () => {
  it('sin cupo para la fecha no consulta nada', async () => {
    const supabase = supabaseFalso({});
    await expect(calcularDisponibilidad('2026-12-22', supabase)).resolves.toBeNull();
    expect(supabase.consultas).toEqual([]);
  });

  it('suma los pedidos del local y los online en espera', async () => {
    const supabase = supabaseFalso({
      pedidos: [pedido('a', 100), pedido('b', 50, { fecha_retiro: '2026-12-23' })],
      tienda_virtual_pedidos: [
        orden('ped-1', [16, 8]),
        // Confirmada a medias: sin pedido real todavía, sigue reservando.
        orden('ped-2', [8], { estado: 'confirmada' }),
      ],
    });
    await expect(calcularDisponibilidad(FECHA, supabase)).resolves.toEqual({
      fecha: FECHA,
      capacidad: 10000,
      usadas: 132,
      restantes: 9868,
      sinHorario: 0,
      franjas: {
        manana: { capacidad: 4000, usadas: 132, restantes: 3868 },
        tarde: { capacidad: 6000, usadas: 0, restantes: 6000 },
      },
    });
  });

  it('separa por franja: antes de las 15 mañana, desde las 15 tarde', async () => {
    const supabase = supabaseFalso({
      pedidos: [
        pedido('a', 100, { hora_retiro: '09:00:00' }),
        pedido('b', 40, { hora_retiro: '14:59' }),
        pedido('c', 30, { hora_retiro: '15:00' }),
        pedido('d', 20, { hora_retiro: '18:00:00' }),
      ],
      tienda_virtual_pedidos: [orden('ped-1', [16], { hora_retiro: '18:00:00' }), orden('ped-2', [8])],
    });
    const disponibilidad = await calcularDisponibilidad(FECHA, supabase);
    expect(disponibilidad?.usadas).toBe(214);
    expect(disponibilidad?.franjas.manana.usadas).toBe(148);
    expect(disponibilidad?.franjas.tarde.usadas).toBe(66);
  });

  it('los pedidos sin horario o con uno ilegible cuentan en el día y en las dos franjas', async () => {
    const supabase = supabaseFalso({
      pedidos: [
        pedido('a', 100),
        pedido('b', 30, { hora_retiro: null }),
        pedido('c', 20, { hora_retiro: 'a convenir' }),
      ],
      tienda_virtual_pedidos: [orden('ped-1', [8], { hora_retiro: null })],
    });
    await expect(calcularDisponibilidad(FECHA, supabase)).resolves.toMatchObject({
      usadas: 158,
      sinHorario: 58,
      franjas: {
        manana: { usadas: 158 },
        tarde: { usadas: 58 },
      },
    });
  });

  it('no cuenta rechazadas, ya convertidas, de la tienda común ni de otro día', async () => {
    const supabase = supabaseFalso({
      pedidos: [pedido('a', 96)],
      tienda_virtual_pedidos: [
        orden('ped-1', [96], { estado: 'confirmada', pedido_real_id: 'a' }),
        orden('ped-2', [8], { estado: 'rechazada' }),
        orden('ped-3', [8], { tipo: 'tienda' }),
        orden('ped-4', [8], { fecha_retiro: '2026-12-31' }),
      ],
    });
    await expect(calcularDisponibilidad(FECHA, supabase)).resolves.toMatchObject({ usadas: 96 });
  });

  it('no cuenta pedidos cancelados, Picadas ni Bocaditos (según el catálogo)', async () => {
    const supabase = supabaseFalso({
      variedad_precios: [{ variedad: 'Tabla', categoria: 'Picadas', activo: true }],
      pedidos: [
        pedido('a', 40, { estado_pedido: 'Cancelado' }),
        pedido('b', 0, {
          sandwiches: [
            { variedad: 'Tabla', cantidad: 3 },
            { variedad: 'Bocaditos', cantidad: 200 },
            { variedad: 'Surtidos', cantidad: 24 },
          ],
        }),
      ],
    });
    await expect(calcularDisponibilidad(FECHA, supabase)).resolves.toMatchObject({ usadas: 24 });
  });

  it('pagina: no trunca en el límite de filas de Supabase', async () => {
    const supabase = supabaseFalso({
      pedidos: Array.from({ length: 2500 }, (_, i) => pedido(`p${i}`, 1)),
      tienda_virtual_pedidos: Array.from({ length: 1200 }, (_, i) => orden(`ped-${i}`, [1])),
    });
    await expect(calcularDisponibilidad(FECHA, supabase)).resolves.toMatchObject({ usadas: 3700 });
  });

  it('tampoco trunca si el servidor corta en menos filas que la página pedida', async () => {
    const supabase = supabaseFalso(
      { pedidos: Array.from({ length: 250 }, (_, i) => pedido(`p${i}`, 1)) },
      { maxFilas: 100 }
    );
    await expect(calcularDisponibilidad(FECHA, supabase)).resolves.toMatchObject({ usadas: 250 });
  });

  it.each(['pedidos', 'tienda_virtual_pedidos', 'variedad_precios'])('propaga el error de %s', async (tabla) => {
    const supabase = supabaseFalso({}, { falla: tabla });
    await expect(calcularDisponibilidad(FECHA, supabase)).rejects.toThrow('boom');
  });
});

describe('verificarCupo', () => {
  // Mañana: 3960 de 4000. Tarde libre.
  const mananaCasiLlena = () => supabaseFalso({ pedidos: [pedido('a', 3960, { hora_retiro: '12:00:00' })] });

  it('deja pasar un pedido que entra justo en la franja', async () => {
    await expect(verificarCupo(FECHA, '09:00:00', 40, mananaCasiLlena())).resolves.toEqual({ ok: true });
  });

  it('rechaza con 409 y dice cuántos quedan en la franja', async () => {
    await expect(verificarCupo(FECHA, '12:00:00', 48, mananaCasiLlena())).resolves.toEqual({
      ok: false,
      status: 409,
      error: 'Para la mañana del 24/12 solo quedan 40 sanguchitos. Bajá la cantidad, elegí la tarde u otro día.',
    });
  });

  it('la mañana llena no frena la tarde', async () => {
    const supabase = supabaseFalso({ pedidos: [pedido('a', 4000)] });
    await expect(verificarCupo(FECHA, '18:00:00', 960, supabase)).resolves.toEqual({ ok: true });
  });

  it('rechaza la franja agotada', async () => {
    const supabase = supabaseFalso({ pedidos: [pedido('a', 6000, { hora_retiro: '18:00:00' })] });
    await expect(verificarCupo(FECHA, '18:00:00', 8, supabase)).resolves.toEqual({
      ok: false,
      status: 409,
      error: 'Ya no quedan sanguchitos para la tarde del 24/12. Elegí la mañana u otro día.',
    });
  });

  it('rechaza el día agotado', async () => {
    const supabase = supabaseFalso({
      pedidos: [pedido('a', 4000), pedido('b', 6000, { hora_retiro: '18:00:00' })],
    });
    await expect(verificarCupo(FECHA, '09:00:00', 8, supabase)).resolves.toMatchObject({
      ok: false,
      status: 409,
      error: 'Ya no quedan sanguchitos para el 24/12. Elegí otro día.',
    });
  });

  it('sin turno reconocible exige lugar en las dos franjas', async () => {
    await expect(verificarCupo(FECHA, null, 48, mananaCasiLlena())).resolves.toMatchObject({
      ok: false,
      status: 409,
    });
  });

  it('si no se puede calcular, rechaza y pide reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(verificarCupo(FECHA, '09:00:00', 8, supabaseFalso({}, { falla: 'pedidos' }))).resolves.toEqual({
      ok: false,
      status: 503,
      error: 'No pudimos verificar la disponibilidad para el 24/12. Probá de nuevo en un momento.',
    });
    vi.restoreAllMocks();
  });

  it('en una fecha sin cupo acepta sin consultar', async () => {
    const supabase = supabaseFalso({}, { falla: 'pedidos' });
    await expect(verificarCupo('2026-12-22', '18:00:00', 960, supabase)).resolves.toEqual({ ok: true });
    expect(supabase.consultas).toEqual([]);
  });
});
