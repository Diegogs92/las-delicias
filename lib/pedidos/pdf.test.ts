import { describe, expect, it } from 'vitest';
import type { Pedido } from '@/types/database';
import { buildPedidoPdfHtml } from './pdf';

const pedidoCon = (variedades: number) =>
  ({
    id: 'abcd1234',
    codigo: 'NAV-1',
    fecha_retiro: '2026-12-24',
    hora_retiro: '09:00:00',
    cliente: { apellido_nombre: 'Ana' },
    sandwiches: Array.from({ length: variedades }, (_, i) => ({
      variedad: `Variedad ${i + 1}`,
      tipo_pan: 'Miga blanco',
      cantidad: 8,
    })),
  }) as unknown as Pedido;

describe('comanda impresa', () => {
  it('imprime todas las variedades, sin recortar los pedidos largos', () => {
    const html = buildPedidoPdfHtml(pedidoCon(30));
    for (let i = 1; i <= 30; i += 1) expect(html).toContain(`8 x Variedad ${i} - Pan: Miga blanco`);
    expect(html).not.toMatch(/\(\+\d+ mas\)/);
    expect(html).toContain('240 unidades');
  });

  it('sin variedades lo aclara', () => {
    expect(buildPedidoPdfHtml(pedidoCon(0))).toContain('Sin variedades registradas');
  });
});
