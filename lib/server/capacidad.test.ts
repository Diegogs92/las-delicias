import { describe, expect, it, vi } from 'vitest';
import { calcularDisponibilidad, verificarCupo } from './capacidad';

type Fila = Record<string, any>;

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
        order: () => consulta,
        range: (a: number, b: number) => {
          desde = a;
          hasta = b;
          return consulta;
        },
        then: (resolver: any, rechazar: any) =>
          Promise.resolve(
            opciones.falla === tabla
              ? { data: null, error: { message: 'boom' } }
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
  estado_pedido: 'Pendiente de cocina',
  sandwiches: [{ variedad: 'Ternera y queso', cantidad }],
  ...extra,
});

const orden = (id: string, cantidades: number[], extra: Fila = {}): Fila => ({
  id,
  tipo: 'sanguchitos',
  fecha_retiro: FECHA,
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
      capacidad: 8000,
      usadas: 132,
      restantes: 7868,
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
  const casiLleno = () => supabaseFalso({ pedidos: [pedido('a', 7960)] });

  it('deja pasar un pedido que entra justo', async () => {
    await expect(verificarCupo(FECHA, 40, casiLleno())).resolves.toEqual({ ok: true });
  });

  it('rechaza con 409 y dice cuántos quedan', async () => {
    await expect(verificarCupo(FECHA, 48, casiLleno())).resolves.toEqual({
      ok: false,
      status: 409,
      error: 'Para el 24/12 solo quedan 40 sanguchitos. Bajá la cantidad o elegí otro día.',
    });
  });

  it('rechaza el día agotado', async () => {
    const supabase = supabaseFalso({ pedidos: [pedido('a', 8000)] });
    await expect(verificarCupo(FECHA, 8, supabase)).resolves.toMatchObject({
      ok: false,
      status: 409,
      error: 'Ya no quedan sanguchitos para el 24/12. Elegí otro día.',
    });
  });

  it('si no se puede calcular, rechaza y pide reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(verificarCupo(FECHA, 8, supabaseFalso({}, { falla: 'pedidos' }))).resolves.toEqual({
      ok: false,
      status: 503,
      error: 'No pudimos verificar la disponibilidad para el 24/12. Probá de nuevo en un momento.',
    });
    vi.restoreAllMocks();
  });

  it('en una fecha sin cupo acepta sin consultar', async () => {
    const supabase = supabaseFalso({}, { falla: 'pedidos' });
    await expect(verificarCupo('2026-12-22', 960, supabase)).resolves.toEqual({ ok: true });
    expect(supabase.consultas).toEqual([]);
  });
});
