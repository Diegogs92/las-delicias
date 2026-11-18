import { describe, it, expect } from 'vitest';
import { normalizeOrder, orderToRow, rowToOrder } from './tiendaVirtualOrders';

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

describe('normalizeOrder — pedidos de Sanguchitos', () => {
  const sanguchitos = {
    ...base,
    tipo: 'sanguchitos',
    clienteTelefono: '543815551234',
    modoPago: 'sena',
    montoSena: 500,
    fechaRetiro: '2026-11-19',
    horaRetiro: '12:00:00',
    items: [
      { id: 'Ternera y queso', nombre: 'Ternera y queso · Miga blanco', precio: 1300, cantidad: 16, subtotal: 20800, tipoPan: 'Miga blanco' },
    ],
  };

  it('un pedido sin tipo es de la tienda y no lleva datos de sanguchitos', () => {
    const order = normalizeOrder(base);
    expect(order.tipo).toBe('tienda');
    expect(order.clienteTelefono).toBeNull();
    expect(order.modoPago).toBeNull();
    expect(order.montoSena).toBeNull();
    expect(order.fechaRetiro).toBeNull();
    expect(order.horaRetiro).toBeNull();
  });

  it('conserva los datos de un pedido de sanguchitos', () => {
    const order = normalizeOrder(sanguchitos);
    expect(order.tipo).toBe('sanguchitos');
    expect(order.clienteTelefono).toBe('543815551234');
    expect(order.modoPago).toBe('sena');
    expect(order.montoSena).toBe(500);
    expect(order.fechaRetiro).toBe('2026-11-19');
    expect(order.horaRetiro).toBe('12:00:00');
    expect(order.items[0].tipoPan).toBe('Miga blanco');
  });

  it('descarta un modo de pago o un tipo desconocidos', () => {
    const order = normalizeOrder({ ...sanguchitos, tipo: 'otro', modoPago: 'gratis' });
    expect(order.tipo).toBe('tienda');
    expect(order.modoPago).toBeNull();
  });

  it('sobrevive al viaje fila -> pedido -> fila (si no, subir el comprobante lo borraria)', () => {
    const order = normalizeOrder({ ...sanguchitos, fechaPedido: '2026-11-19' });
    const fila = orderToRow(order);
    expect(fila).toMatchObject({
      tipo: 'sanguchitos',
      cliente_telefono: '543815551234',
      modo_pago: 'sena',
      monto_sena: 500,
      fecha_retiro: '2026-11-19',
      hora_retiro: '12:00:00',
    });
    const vuelta = rowToOrder({ ...fila, created_at: order.createdAt }, [
      { item_ref: 'Ternera y queso', nombre: 'x', precio: 1300, cantidad: 16, subtotal: 20800, orden: 0, tipo_pan: 'Miga blanco' },
    ]);
    expect(vuelta.tipo).toBe('sanguchitos');
    expect(vuelta.modoPago).toBe('sena');
    expect(vuelta.items[0].tipoPan).toBe('Miga blanco');
  });

  it('un pedido de la tienda se guarda con tipo tienda y sin datos de retiro', () => {
    expect(orderToRow(normalizeOrder(base))).toMatchObject({
      tipo: 'tienda',
      modo_pago: null,
      monto_sena: null,
      fecha_retiro: null,
      hora_retiro: null,
    });
  });
});

describe('pedidoRealId', () => {
  it('se conserva en el viaje orden -> fila -> orden', () => {
    const order = normalizeOrder({ ...base, pedidoRealId: '11111111-2222-3333-4444-555555555555' });
    expect(order.pedidoRealId).toBe('11111111-2222-3333-4444-555555555555');
    expect(orderToRow(order)).toMatchObject({ pedido_real_id: '11111111-2222-3333-4444-555555555555' });
    expect(rowToOrder({ ...orderToRow(order), created_at: order.createdAt }, []).pedidoRealId).toBe(order.pedidoRealId);
  });

  it('por defecto es null', () => {
    expect(normalizeOrder(base).pedidoRealId).toBeNull();
  });
});
