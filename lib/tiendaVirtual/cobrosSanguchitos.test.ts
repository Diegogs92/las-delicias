import { describe, expect, it } from 'vitest';
import {
  armarRecordatorioPago,
  contarConSaldoPendiente,
  fechasDeRetiro,
  filtrarCobros,
  formatearTelefonoAR,
  partirEnLotes,
  situacionCobro,
  telefonoWhatsAppAR,
  urlWhatsApp,
  type OrdenCobro,
  type PagoPedidoReal,
} from '@/lib/tiendaVirtual/cobrosSanguchitos';

const orden = (cambios: Partial<OrdenCobro> = {}): OrdenCobro => ({
  id: 'abc123',
  tipo: 'sanguchitos',
  clienteNombre: 'María Pérez',
  clienteTelefono: '3815551234',
  fechaRetiro: '2026-12-24',
  horaRetiro: '12:00:00',
  modalidadEntrega: 'takeaway',
  total: 20000,
  costoEnvio: 0,
  modoPago: 'sena',
  montoSena: 10000,
  estado: 'pendiente_comprobante',
  pedidoRealId: null,
  ...cambios,
});

const pagoReal = (cambios: Partial<PagoPedidoReal> = {}): PagoPedidoReal => ({
  id: 'p-1',
  precioTotal: 20000,
  sena: 10000,
  estadoPago: 'Señado',
  saldoRestantePagado: false,
  ...cambios,
});

// ---------------------------------------------------------------------------
// Telefono
// ---------------------------------------------------------------------------

describe('telefonoWhatsAppAR', () => {
  it('arma 549 + area + numero desde un numero local de 10 digitos', () => {
    expect(telefonoWhatsAppAR('3815551234')).toBe('5493815551234');
    expect(telefonoWhatsAppAR('381 555-1234')).toBe('5493815551234');
  });

  it('acepta el numero con codigo de pais, con o sin el 9', () => {
    expect(telefonoWhatsAppAR('543815551234')).toBe('5493815551234');
    expect(telefonoWhatsAppAR('+54 9 381 555-1234')).toBe('5493815551234');
    expect(telefonoWhatsAppAR('005493815551234')).toBe('5493815551234');
  });

  it('saca el 0 de larga distancia y el 15 de celular', () => {
    expect(telefonoWhatsAppAR('0381 555 1234')).toBe('5493815551234');
    expect(telefonoWhatsAppAR('0381 15 555 1234')).toBe('5493815551234');
    expect(telefonoWhatsAppAR('381 15 5551234')).toBe('5493815551234');
    expect(telefonoWhatsAppAR('011 15 5555 1234')).toBe('5491155551234');
    expect(telefonoWhatsAppAR('3863 15 551234')).toBe('5493863551234');
    expect(telefonoWhatsAppAR('+54 9 381 15 555-1234')).toBe('5493815551234');
  });

  it('acepta el 9 de celular escrito sin el 54', () => {
    expect(telefonoWhatsAppAR('9 381 555 1234')).toBe('5493815551234');
  });

  it('devuelve null si no hay codigo de area o el numero no es argentino', () => {
    expect(telefonoWhatsAppAR('5551234')).toBeNull();
    expect(telefonoWhatsAppAR('155551234')).toBeNull();
    expect(telefonoWhatsAppAR('')).toBeNull();
    expect(telefonoWhatsAppAR(null)).toBeNull();
    expect(telefonoWhatsAppAR('0034612345678')).toBeNull();
    // Ningun codigo de area argentino empieza con 0, 4-9.
    expect(telefonoWhatsAppAR('5815551234')).toBeNull();
  });
});

describe('formatearTelefonoAR', () => {
  it('muestra area y numero legibles', () => {
    expect(formatearTelefonoAR('543815551234')).toBe('381 555-1234');
    expect(formatearTelefonoAR('1155551234')).toBe('11 5555-1234');
  });

  it('si no se puede normalizar devuelve lo que escribio el cliente', () => {
    expect(formatearTelefonoAR('5551234')).toBe('5551234');
    expect(formatearTelefonoAR(null)).toBe('');
  });
});

describe('urlWhatsApp', () => {
  it('codifica el mensaje', () => {
    expect(urlWhatsApp('5493815551234', 'Hola & chau')).toBe('https://wa.me/5493815551234?text=Hola%20%26%20chau');
  });
});

// ---------------------------------------------------------------------------
// Situacion de cobro
// ---------------------------------------------------------------------------

describe('situacionCobro', () => {
  it('con seña sin aprobar: falta la seña y no hay nada pagado', () => {
    const s = situacionCobro(orden());
    expect(s).toMatchObject({
      estado: 'pendiente_aprobacion',
      motivo: 'falta_sena',
      total: 20000,
      pagado: 0,
      saldo: 20000,
      montoARecordar: 10000,
    });
  });

  it('pago total sin aprobar: falta la seña por el total', () => {
    const s = situacionCobro(orden({ modoPago: 'total', montoSena: 20000 }));
    expect(s).toMatchObject({ motivo: 'falta_sena', montoARecordar: 20000 });
  });

  it('el envio se suma a lo que paga el cliente', () => {
    const s = situacionCobro(
      orden({ modalidadEntrega: 'delivery', costoEnvio: 3000, montoSena: 11500 })
    );
    expect(s.total).toBe(23000);
    expect(s.montoARecordar).toBe(11500);
  });

  it('sin seña y sin aprobar: falta el saldo completo', () => {
    const s = situacionCobro(orden({ modoPago: 'sin_sena', montoSena: 0 }));
    expect(s).toMatchObject({ estado: 'pendiente_aprobacion', motivo: 'falta_saldo', pagado: 0, montoARecordar: 20000 });
  });

  it('aprobado con seña: falta el saldo segun el pedido real', () => {
    const s = situacionCobro(orden({ estado: 'confirmada', pedidoRealId: 'p-1' }), pagoReal());
    expect(s).toMatchObject({ estado: 'aprobado', motivo: 'falta_saldo', pagado: 10000, saldo: 10000, montoARecordar: 10000 });
  });

  it('usa los importes del pedido real si el personal los cambio', () => {
    const s = situacionCobro(
      orden({ estado: 'confirmada', pedidoRealId: 'p-1' }),
      pagoReal({ precioTotal: 24000, sena: 10000 })
    );
    expect(s).toMatchObject({ total: 24000, saldo: 14000, montoARecordar: 14000 });
  });

  it('saldo pagado en el pedido real: no debe nada', () => {
    for (const cambios of [{ saldoRestantePagado: true }, { estadoPago: 'Pagado totalmente' }]) {
      const s = situacionCobro(orden({ estado: 'confirmada', pedidoRealId: 'p-1' }), pagoReal(cambios));
      expect(s).toMatchObject({ estado: 'saldo_pagado', motivo: null, saldo: 0, pagado: 20000, montoARecordar: 0 });
    }
  });

  it('aprobado con pago total sin pedido real cargado: no debe nada', () => {
    const s = situacionCobro(orden({ estado: 'confirmada', modoPago: 'total', montoSena: 20000, pedidoRealId: 'p-1' }));
    expect(s).toMatchObject({ estado: 'saldo_pagado', motivo: null, saldo: 0 });
  });

  it('aprobado sin pedido real disponible: calcula con la orden', () => {
    const s = situacionCobro(orden({ estado: 'confirmada', pedidoRealId: null }));
    expect(s).toMatchObject({ estado: 'aprobado', motivo: 'falta_saldo', pagado: 10000, saldo: 10000 });
  });

  it('rechazada: no se cobra nada', () => {
    const s = situacionCobro(orden({ estado: 'rechazada' }));
    expect(s).toMatchObject({ estado: 'rechazado', motivo: null, montoARecordar: 0 });
  });
});

// ---------------------------------------------------------------------------
// Listado
// ---------------------------------------------------------------------------

describe('filtrarCobros y contarConSaldoPendiente', () => {
  const pagos = new Map<string, PagoPedidoReal>([['p-pagado', pagoReal({ id: 'p-pagado', saldoRestantePagado: true })]]);
  const ordenes = [
    orden({ id: 'a1', fechaRetiro: '2026-12-24', clienteNombre: 'Ana Gómez', clienteTelefono: '3815550001' }),
    orden({ id: 'b2', fechaRetiro: '2026-12-23', clienteNombre: 'Bruno Díaz', clienteTelefono: '543815550002', estado: 'confirmada', pedidoRealId: 'p-pagado' }),
    orden({ id: 'c3', fechaRetiro: '2026-12-31', clienteNombre: 'Carla Ruiz', clienteTelefono: '3815550003', estado: 'rechazada' }),
    orden({ id: 'd4', fechaRetiro: '2026-12-23', clienteNombre: 'Diego López', clienteTelefono: '3815550004', estado: 'confirmada' }),
    orden({ id: 't5', tipo: 'tienda', clienteNombre: 'Tienda' }),
  ];

  it('por defecto muestra solo los que deben plata, ordenados por retiro', () => {
    const filas = filtrarCobros(ordenes, pagos, { filtro: 'pendientes' });
    expect(filas.map((f) => f.orden.id)).toEqual(['d4', 'a1']);
  });

  it('"todos" muestra tambien pagados y rechazados, nunca pedidos de la tienda', () => {
    const filas = filtrarCobros(ordenes, pagos, { filtro: 'todos' });
    expect(filas.map((f) => f.orden.id)).toEqual(['b2', 'd4', 'a1', 'c3']);
  });

  it('filtra por fecha de retiro', () => {
    const filas = filtrarCobros(ordenes, pagos, { filtro: 'todos', fecha: '2026-12-23' });
    expect(filas.map((f) => f.orden.id)).toEqual(['b2', 'd4']);
  });

  it('busca por nombre sin tildes ni mayusculas, o por telefono', () => {
    expect(filtrarCobros(ordenes, pagos, { filtro: 'todos', busqueda: 'diaz' }).map((f) => f.orden.id)).toEqual(['b2']);
    expect(filtrarCobros(ordenes, pagos, { filtro: 'todos', busqueda: '555-0004' }).map((f) => f.orden.id)).toEqual(['d4']);
    expect(filtrarCobros(ordenes, pagos, { filtro: 'todos', busqueda: '0381 5550002' }).map((f) => f.orden.id)).toEqual(['b2']);
  });

  it('cuenta los que tienen plata pendiente', () => {
    expect(contarConSaldoPendiente(ordenes, pagos)).toBe(2);
  });

  it('lista las fechas de retiro con cuantos deben plata, sin rechazados', () => {
    expect(fechasDeRetiro(ordenes, pagos)).toEqual([
      { fecha: '2026-12-23', cantidad: 2, pendientes: 1 },
      { fecha: '2026-12-24', cantidad: 1, pendientes: 1 },
    ]);
  });
});

describe('partirEnLotes', () => {
  it('parte en lotes del tamaño pedido', () => {
    expect(partirEnLotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(partirEnLotes([], 2)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Mensaje
// ---------------------------------------------------------------------------

describe('armarRecordatorioPago', () => {
  it('falta la seña: pide la seña con alias, numero de pedido, fecha y turno', () => {
    const o = orden();
    const msg = armarRecordatorioPago(o, situacionCobro(o), { alias: 'DELICIAS.TIENDA' });
    expect(msg).toContain('Hola María');
    expect(msg).toContain('#ABC123');
    expect(msg).toContain('jueves 24 de diciembre');
    expect(msg).toContain('Mediodía');
    expect(msg).toContain('Retiro en el local');
    expect(msg).toMatch(/seña de \$\s?10\.000/);
    expect(msg).toContain('DELICIAS.TIENDA');
  });

  it('pago total pendiente: habla del pago, no de la seña', () => {
    const o = orden({ modoPago: 'total', montoSena: 20000 });
    const msg = armarRecordatorioPago(o, situacionCobro(o), { alias: 'X' });
    expect(msg).toMatch(/pago de \$\s?20\.000/);
    expect(msg).not.toContain('seña');
  });

  it('falta el saldo en un envio: pide el saldo y dice envio', () => {
    const o = orden({ estado: 'confirmada', pedidoRealId: 'p-1', modalidadEntrega: 'delivery', horaRetiro: '09:00:00' });
    const msg = armarRecordatorioPago(o, situacionCobro(o, pagoReal()), { alias: null });
    expect(msg).toContain('Envío a domicilio');
    expect(msg).toMatch(/saldo de \$\s?10\.000/);
    expect(msg).not.toContain('alias');
  });

  it('el 24 de diciembre la tarde va hasta las 17 y avisa el horario', () => {
    const o = orden({ horaRetiro: '18:00:00' });
    const msg = armarRecordatorioPago(o, situacionCobro(o), { alias: 'X' });
    expect(msg).toContain('Tarde (13 a 17 hs)');
    expect(msg).toMatch(/atendemos de 7 a 17 hs/);
  });

  it('otro día no avisa horario especial', () => {
    const o = orden({ fechaRetiro: '2026-12-23', horaRetiro: '18:00:00' });
    const msg = armarRecordatorioPago(o, situacionCobro(o), { alias: 'X' });
    expect(msg).toContain('Tarde (16:30 a 19 hs)');
    expect(msg).not.toMatch(/atendemos de/);
  });

  it('sin nombre saluda igual', () => {
    const o = orden({ clienteNombre: '' });
    expect(armarRecordatorioPago(o, situacionCobro(o), {})).toMatch(/^¡Hola!/);
  });
});
