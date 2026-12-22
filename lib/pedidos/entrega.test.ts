import { describe, expect, it } from 'vitest';
import { estadoEntrega } from './entrega';

const pedido = (estado_pedido: string | null, estado_pago = 'Pagado totalmente') => ({ estado_pedido, estado_pago });

describe('estadoEntrega', () => {
  it.each(['Pendiente cocina', 'Pendiente de cocina', 'En preparación', 'Listo para entregar', null])(
    'un pedido pagado en "%s" se puede entregar directo',
    (estado) => {
      expect(estadoEntrega(pedido(estado))).toEqual({ ok: true });
    }
  );

  it('sin el pago completo no se entrega', () => {
    expect(estadoEntrega(pedido('Listo para entregar', 'Señado'))).toEqual({ ok: false, motivo: 'pago' });
  });

  it('un pedido entregado o cancelado no se vuelve a entregar', () => {
    expect(estadoEntrega(pedido('Entregado'))).toEqual({ ok: false, motivo: 'entregado' });
    expect(estadoEntrega(pedido('Cancelado'))).toEqual({ ok: false, motivo: 'cancelado' });
  });
});
