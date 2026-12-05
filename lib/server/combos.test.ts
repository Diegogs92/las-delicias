import { describe, expect, it, vi } from 'vitest';
import { verificarLimiteCombos } from './combos';

const PROMO_1 = '11111111-1111-4111-8111-111111111111';
const PROMO_2 = '22222222-2222-4222-8222-222222222222';
const PRODUCTO_COMBO = '33333333-3333-4333-8333-333333333333';
const PIZZA = '44444444-4444-4444-8444-444444444444';

const tablas: Record<string, any[]> = {
  tienda_virtual_promos: [{ id: PROMO_1 }, { id: PROMO_2 }],
  tienda_virtual_productos: [
    { id: PRODUCTO_COMBO, nombre: 'Combo 3', categoria: 'Varios' },
    { id: PIZZA, nombre: 'Pizza', categoria: 'Pizzas' },
  ],
};

const supabaseFalso = (falla = false) => ({
  from: (tabla: string) => ({
    select: () => ({
      in: async (_columna: string, ids: string[]) =>
        falla
          ? { data: null, error: { message: 'boom' } }
          : { data: (tablas[tabla] ?? []).filter((fila) => ids.includes(fila.id)), error: null },
    }),
  }),
});

const item = (id: string, cantidad: number, nombre = 'x') => ({ id, cantidad, nombre });

describe('verificarLimiteCombos', () => {
  it('acepta dos combos y cualquier cantidad de otros productos', async () => {
    await expect(
      verificarLimiteCombos([item(PROMO_1, 1), item(PROMO_2, 1), item(PIZZA, 20)], supabaseFalso())
    ).resolves.toEqual({ ok: true });
  });

  it('rechaza tres combos sumando promos y productos del catálogo', async () => {
    await expect(
      verificarLimiteCombos([item(PROMO_1, 2), item(PRODUCTO_COMBO, 1)], supabaseFalso())
    ).resolves.toEqual({ ok: false, status: 409, error: 'Podés llevar hasta 2 combos por pedido.' });
  });

  it('manda el catálogo, no el nombre que mande el cliente', async () => {
    await expect(verificarLimiteCombos([item(PRODUCTO_COMBO, 3, 'Pizza')], supabaseFalso())).resolves.toMatchObject({
      ok: false,
    });
    await expect(verificarLimiteCombos([item(PIZZA, 3, 'Combo falso')], supabaseFalso())).resolves.toEqual({
      ok: true,
    });
  });

  it('un id que ya no está en la base se juzga por su nombre', async () => {
    await expect(verificarLimiteCombos([item('viejo', 3, 'Combo 1')], supabaseFalso())).resolves.toMatchObject({
      ok: false,
      status: 409,
    });
  });

  it('si no puede verificar, rechaza y pide reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(verificarLimiteCombos([item(PROMO_1, 1)], supabaseFalso(true))).resolves.toMatchObject({
      ok: false,
      status: 503,
    });
    vi.restoreAllMocks();
  });
});
