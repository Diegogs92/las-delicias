import { describe, expect, it } from 'vitest';
import { resumirProduccion } from './resumenProduccion';

const pedido = (sandwiches: { cantidad: number | null; variedad: string | null; tipo_pan: string | null }[]) => ({
  sandwiches,
});

describe('resumirProduccion', () => {
  it('sin pedidos devuelve un resumen vacío', () => {
    expect(resumirProduccion([])).toEqual({ total: 0, panes: [] });
  });

  it('suma por pan y por variedad entre todos los pedidos', () => {
    const resumen = resumirProduccion([
      pedido([
        { cantidad: 16, variedad: 'Ternera y queso', tipo_pan: 'Miga blanco' },
        { cantidad: 8, variedad: 'Roquefort y nueces', tipo_pan: 'Miga negro' },
      ]),
      pedido([
        { cantidad: 8, variedad: 'Ternera y queso', tipo_pan: 'Miga blanco' },
        { cantidad: 24, variedad: 'Jamón cocido y queso', tipo_pan: 'Miga blanco' },
      ]),
    ]);

    expect(resumen.total).toBe(56);
    expect(resumen.panes).toEqual([
      {
        tipoPan: 'Miga blanco',
        total: 48,
        variedades: [
          { variedad: 'Jamón cocido y queso', cantidad: 24 },
          { variedad: 'Ternera y queso', cantidad: 24 },
        ],
      },
      { tipoPan: 'Miga negro', total: 8, variedades: [{ variedad: 'Roquefort y nueces', cantidad: 8 }] },
    ]);
  });

  it('ordena panes y variedades de mayor a menor cantidad', () => {
    const resumen = resumirProduccion([
      pedido([
        { cantidad: 8, variedad: 'A', tipo_pan: 'Miga negro' },
        { cantidad: 40, variedad: 'B', tipo_pan: 'Miga blanco' },
        { cantidad: 16, variedad: 'C', tipo_pan: 'Miga negro' },
      ]),
    ]);
    expect(resumen.panes.map((p) => p.tipoPan)).toEqual(['Miga blanco', 'Miga negro']);
    expect(resumen.panes[1].variedades.map((v) => v.variedad)).toEqual(['C', 'A']);
  });

  it('agrupa sin pan y sin variedad con etiquetas y descarta cantidades vacías', () => {
    const resumen = resumirProduccion([
      pedido([
        { cantidad: 8, variedad: null, tipo_pan: null },
        { cantidad: 0, variedad: 'X', tipo_pan: 'Miga blanco' },
        { cantidad: null, variedad: 'Y', tipo_pan: 'Miga blanco' },
      ]),
      { sandwiches: null },
    ]);
    expect(resumen).toEqual({
      total: 8,
      panes: [{ tipoPan: 'Sin pan indicado', total: 8, variedades: [{ variedad: 'Sin variedad', cantidad: 8 }] }],
    });
  });

  it('une variedades que solo difieren en espacios', () => {
    const resumen = resumirProduccion([
      pedido([
        { cantidad: 8, variedad: 'Ternera y queso ', tipo_pan: ' Miga blanco' },
        { cantidad: 8, variedad: 'Ternera y queso', tipo_pan: 'Miga blanco' },
      ]),
    ]);
    expect(resumen.panes).toEqual([
      { tipoPan: 'Miga blanco', total: 16, variedades: [{ variedad: 'Ternera y queso', cantidad: 16 }] },
    ]);
  });
});
