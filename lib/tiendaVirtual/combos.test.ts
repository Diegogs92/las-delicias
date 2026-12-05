import { describe, expect, it } from 'vitest';
import {
  MAX_COMBOS_POR_PEDIDO,
  MENSAJE_LIMITE_COMBOS,
  contarCombos,
  contarCombosEnCarrito,
  entranCombos,
  esProductoCombo,
} from './combos';

describe('regla', () => {
  it('son hasta 2 combos por pedido', () => {
    expect(MAX_COMBOS_POR_PEDIDO).toBe(2);
    expect(MENSAJE_LIMITE_COMBOS).toBe('Podés llevar hasta 2 combos por pedido.');
  });
});

describe('esProductoCombo', () => {
  it('reconoce por nombre', () => {
    expect(esProductoCombo({ nombre: 'Combo 1' })).toBe(true);
    expect(esProductoCombo({ nombre: '  COMBO familiar' })).toBe(true);
  });

  it('reconoce por categoría o etiqueta de promo del día, con o sin tilde y emoji', () => {
    expect(esProductoCombo({ nombre: 'Merienda', categoria: '🔥 PROMOS DEL DIA' })).toBe(true);
    expect(esProductoCombo({ nombre: 'Merienda', etiqueta: 'Promo del día' })).toBe(true);
  });

  it('no limita otros productos', () => {
    expect(esProductoCombo({ nombre: 'Pizza muzzarella', categoria: 'Pizzas', etiqueta: 'Nuevo' })).toBe(false);
    expect(esProductoCombo({ nombre: 'Combinado de fiambres' })).toBe(false);
    expect(esProductoCombo({ nombre: 'Bandeja para combo' })).toBe(false);
    expect(esProductoCombo({})).toBe(false);
  });
});

describe('contarCombos', () => {
  const esCombo = (id: string) => id.startsWith('c');

  it('suma unidades entre todos los combos e ignora el resto', () => {
    expect(
      contarCombos(
        [
          { id: 'c1', cantidad: 1 },
          { id: 'c2', cantidad: 1 },
          { id: 'p1', cantidad: 10 },
        ],
        esCombo
      )
    ).toBe(2);
  });

  it('una cantidad negativa no descuenta', () => {
    expect(contarCombos([{ id: 'c1', cantidad: 3 }, { id: 'c2', cantidad: -5 }], esCombo)).toBe(3);
  });
});

describe('contarCombosEnCarrito', () => {
  it('suma las promos y las líneas de productos combo, con cualquier sabor o pan', () => {
    expect(
      contarCombosEnCarrito({ c1__bdl__123: 1, 'c1____Miga blanco': 1, p1: 4 }, { promo: 2 }, new Set(['c1']))
    ).toBe(4);
  });

  it('un carrito vacío no tiene combos', () => {
    expect(contarCombosEnCarrito({}, {}, new Set())).toBe(0);
  });
});

describe('entranCombos', () => {
  it('permite hasta el segundo y frena el tercero', () => {
    expect(entranCombos(0, 2)).toBe(true);
    expect(entranCombos(1, 1)).toBe(true);
    expect(entranCombos(2, 1)).toBe(false);
    expect(entranCombos(1, 2)).toBe(false);
  });
});
