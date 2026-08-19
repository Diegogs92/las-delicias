import { describe, it, expect } from 'vitest';
import { componerAviso } from './notificacion';

describe('componerAviso', () => {
  it('no arma nada si no hay pedidos', () => {
    expect(componerAviso([])).toBeNull();
  });

  it('con un pedido pone el cliente y el total', () => {
    const aviso = componerAviso([{ id: 'ped-000123', clienteNombre: 'Marta', total: 12500 }]);
    expect(aviso?.titulo).toBe('Pedido nuevo · Tienda virtual');
    expect(aviso?.cuerpo).toContain('Marta');
    expect(aviso?.cuerpo).toContain('·');
  });

  // Sin esto quedaria un cuerpo que arranca con " · $0".
  it('omite el nombre vacio en vez de dejar el separador colgado', () => {
    const aviso = componerAviso([{ id: 'ped-000123', clienteNombre: '   ', total: 500 }]);
    expect(aviso?.cuerpo.startsWith(' · ')).toBe(false);
  });

  it('con varios pedidos resume la cantidad', () => {
    const aviso = componerAviso([
      { id: 'ped-1', clienteNombre: 'A', total: 100 },
      { id: 'ped-2', clienteNombre: 'B', total: 200 },
    ]);
    expect(aviso?.titulo).toBe('Pedidos nuevos · Tienda virtual');
    expect(aviso?.cuerpo).toBe('2 pedidos esperando confirmacion.');
  });

  // El tag es lo que evita la burbuja duplicada cuando el poll y el evento
  // realtime llegan juntos: tiene que ser estable por pedido.
  it('el tag de un pedido lo identifica; el de varios es unico', () => {
    expect(componerAviso([{ id: 'ped-000123', total: 1 }])?.tag).toBe('tienda-virtual-pedido-ped-000123');
    expect(componerAviso([{ id: 'a', total: 1 }, { id: 'b', total: 1 }])?.tag).toBe('tienda-virtual-pedidos');
  });
});
