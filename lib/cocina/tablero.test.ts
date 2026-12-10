import { describe, expect, it } from 'vitest';
import type { Pedido, Sandwich } from '@/types/database';
import {
  contarSandwiches,
  firmaTablero,
  lineasDeCocina,
  moverPedidoAListo,
  type TableroCocina,
} from './tablero';

const pedido = (id: string, sandwiches: Array<Partial<Sandwich>> = [], extra: Partial<Pedido> = {}) =>
  ({
    id,
    codigo: id,
    estado_pedido: 'En preparación',
    sandwiches,
    ...extra,
  }) as unknown as Pedido;

describe('contarSandwiches', () => {
  it('suma las cantidades de todas las lineas', () => {
    expect(contarSandwiches(pedido('a', [{ cantidad: 12 }, { cantidad: 6 }]))).toBe(18);
  });

  it('devuelve 0 si el pedido no trae sandwiches', () => {
    expect(contarSandwiches({ id: 'x' } as Pedido)).toBe(0);
  });
});

describe('lineasDeCocina', () => {
  it('agrupa por tipo de pan y suma variedades repetidas', () => {
    const p = pedido('a', [
      { variedad: 'Jamón y queso', tipo_pan: 'Miga blanco', cantidad: 6 },
      { variedad: 'Ananá', tipo_pan: 'Miga negro', cantidad: 4 },
      { variedad: 'Jamón y queso', tipo_pan: 'Miga blanco', cantidad: 6 },
      { variedad: 'Atún', tipo_pan: 'Miga blanco', cantidad: 3 },
    ]);

    expect(lineasDeCocina(p)).toEqual([
      { tipoPan: 'Miga blanco', items: [
        { variedad: 'Jamón y queso', cantidad: 12 },
        { variedad: 'Atún', cantidad: 3 },
      ] },
      { tipoPan: 'Miga negro', items: [{ variedad: 'Ananá', cantidad: 4 }] },
    ]);
  });

  it('deja las lineas sin pan al final y descarta cantidades en cero', () => {
    const p = pedido('a', [
      { variedad: 'Surtido', tipo_pan: null, cantidad: 2 },
      { variedad: 'Vacío', tipo_pan: 'Arolladito', cantidad: 0 },
      { variedad: 'Pollo', tipo_pan: 'Arolladito', cantidad: 5 },
    ]);

    expect(lineasDeCocina(p)).toEqual([
      { tipoPan: 'Arolladito', items: [{ variedad: 'Pollo', cantidad: 5 }] },
      { tipoPan: null, items: [{ variedad: 'Surtido', cantidad: 2 }] },
    ]);
  });
});

describe('moverPedidoAListo', () => {
  const base: TableroCocina = {
    enPreparacion: [pedido('a'), pedido('b')],
    listos: [pedido('c', [], { estado_pedido: 'Listo para entregar' })],
  };

  it('saca el pedido de preparacion y lo suma al final de listos con el nuevo estado', () => {
    const siguiente = moverPedidoAListo(base, 'a');
    expect(siguiente.enPreparacion.map((p) => p.id)).toEqual(['b']);
    expect(siguiente.listos.map((p) => p.id)).toEqual(['c', 'a']);
    expect(siguiente.listos[1].estado_pedido).toBe('Listo para entregar');
  });

  it('no muta el tablero original', () => {
    moverPedidoAListo(base, 'a');
    expect(base.enPreparacion.map((p) => p.id)).toEqual(['a', 'b']);
    expect(base.enPreparacion[0].estado_pedido).toBe('En preparación');
  });

  it('devuelve el mismo tablero si el pedido no esta en preparacion', () => {
    expect(moverPedidoAListo(base, 'zz')).toBe(base);
  });
});

describe('firmaTablero', () => {
  it('cambia cuando un pedido pasa de columna', () => {
    const antes: TableroCocina = { enPreparacion: [pedido('a')], listos: [] };
    const despues = moverPedidoAListo(antes, 'a');
    expect(firmaTablero(antes)).not.toBe(firmaTablero(despues));
  });

  it('es igual para tableros con los mismos pedidos en las mismas columnas', () => {
    const uno: TableroCocina = { enPreparacion: [pedido('a')], listos: [pedido('b')] };
    const otro: TableroCocina = { enPreparacion: [pedido('a', [{ cantidad: 2 }])], listos: [pedido('b')] };
    expect(firmaTablero(uno)).toBe(firmaTablero(otro));
  });
});
