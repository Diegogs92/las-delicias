import { describe, it, expect } from 'vitest';
import { normalizeOrder } from './tiendaVirtualOrders';

// El id de una promo tiene exactamente la misma forma que el de un producto:
// las dos tablas usan gen_random_uuid(). Ese es el nucleo del bug que este
// archivo cubre — no se puede distinguir por formato.
const UUID_PRODUCTO = '11111111-2222-3333-4444-555555555555';
const UUID_PROMO = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

const base = {
  clienteNombre: 'Test',
  modalidadEntrega: 'takeaway',
  medioPago: 'efectivo',
  sucursal: 'don_bosco',
  total: 1000,
  totalUnidades: 1,
  items: [{ id: UUID_PRODUCTO, nombre: 'Producto', precio: 1000, cantidad: 1, subtotal: 1000 }],
};

describe('normalizeOrder — franja horaria', () => {
  it('conserva una franja valida', () => {
    expect(normalizeOrder({ ...base, franjaHoraria: '1630_19' }).franjaHoraria).toBe('1630_19');
  });

  // Una franja desconocida no puede llegar a la BD: el CHECK la rechaza con un
  // 500 crudo de Postgres en vez de un error util.
  it('descarta una franja que no existe en el catalogo', () => {
    expect(normalizeOrder({ ...base, franjaHoraria: '23_24' }).franjaHoraria).toBeNull();
  });

  it('deja null si no vino franja', () => {
    expect(normalizeOrder(base).franjaHoraria).toBeNull();
  });

  it('no rompe si viene basura en el campo', () => {
    expect(normalizeOrder({ ...base, franjaHoraria: { a: 1 } }).franjaHoraria).toBeNull();
  });
});

describe('normalizeOrder — ids de items', () => {
  // Regresion: el id de la promo se guardaba en `producto_id` porque pasaba un
  // test de formato UUID, y el FK contra tienda_virtual_productos rechazaba el
  // insert entero. Todo pedido con una promo fallaba, dejando ticket impreso y
  // pedido borrado por el rollback. El id crudo tiene que sobrevivir intacto
  // para que el mapeo posterior pueda resolverlo contra la tabla real.
  it('conserva el id crudo de cada item, sea producto o promo', () => {
    const order = normalizeOrder({
      ...base,
      items: [
        { id: UUID_PRODUCTO, nombre: 'Producto', precio: 1000, cantidad: 1, subtotal: 1000 },
        { id: UUID_PROMO, nombre: 'Promo del dia', precio: 500, cantidad: 2, subtotal: 1000 },
      ],
    });

    expect(order.items.map((i) => i.id)).toEqual([UUID_PRODUCTO, UUID_PROMO]);
  });

  it('acepta items con id no-UUID sin descartarlos', () => {
    const order = normalizeOrder({
      ...base,
      items: [{ id: 'promo-legacy-3', nombre: 'Vieja', precio: 100, cantidad: 1, subtotal: 100 }],
    });
    expect(order.items[0].id).toBe('promo-legacy-3');
  });
});
