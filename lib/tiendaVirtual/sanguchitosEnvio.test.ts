import { describe, expect, it } from 'vitest';
import {
  TURNO_ENVIO,
  armarFilasPedido,
  armarMensajeWhatsApp,
  calcularMontos,
  envioPermitidoEn,
  mensajeFechaSinEnvio,
  ordenDesdePedido,
  pedidoDesdeOrden,
  turnosPara,
  validarPedidoSanguchitos,
  type PedidoSanguchitosValidado,
} from './sanguchitos';

const PRECIOS = { 'Ternera y queso': 1300, 'Jamón cocido y queso': 1400 };

// Centro aproximado de la zona de envíos y un punto afuera (Yerba Buena).
const DENTRO = { lat: -26.8229, lon: -65.2233 };
const AFUERA = { lat: -26.81, lon: -65.3 };

const ENTRADA_RETIRO = {
  lineas: [
    { variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 16 },
    { variedad: 'Jamón cocido y queso', tipoPan: 'Miga negro', cantidad: 8 },
  ],
  fechaRetiro: '2026-11-19',
  turno: '12:00:00',
  modoPago: 'total',
  clienteNombre: 'María Pérez',
  telefono: '+54 381 555-1234',
};

const ENTRADA_ENVIO = {
  ...ENTRADA_RETIRO,
  turno: '09:00:00',
  // Un envío siempre se paga por completo.
  modoPago: 'total',
  modalidad: 'envio',
  direccion: '  San Martín 500, San Miguel de Tucumán ',
  lat: String(DENTRO.lat),
  lon: String(DENTRO.lon),
};

const CON_ENVIO = { costoEnvio: 2500 };

const PEDIDO_RETIRO: PedidoSanguchitosValidado = {
  lineas: [
    { variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 16, precioUnitario: 1300, subtotal: 20800 },
    { variedad: 'Jamón cocido y queso', tipoPan: 'Miga negro', cantidad: 8, precioUnitario: 1400, subtotal: 11200 },
  ],
  totalProductos: 32000,
  costoEnvio: 0,
  total: 32000,
  totalUnidades: 24,
  modoPago: 'sena',
  montoSena: 16000,
  fechaRetiro: '2026-11-19',
  turno: '12:00:00',
  clienteNombre: 'María Pérez',
  telefono: '543815551234',
  modalidad: 'retiro',
  direccion: null,
  ubicacion: null,
};

const PEDIDO_ENVIO: PedidoSanguchitosValidado = {
  ...PEDIDO_RETIRO,
  turno: '09:00:00',
  modalidad: 'envio',
  costoEnvio: 2500,
  total: 34500,
  montoSena: 17250,
  direccion: 'San Martín 500, San Miguel de Tucumán',
  ubicacion: DENTRO,
};

// Lo que devuelve la validación hoy: todo pedido nuevo se paga completo.
const RETIRO_PAGO_TOTAL: PedidoSanguchitosValidado = { ...PEDIDO_RETIRO, modoPago: 'total', montoSena: 32000 };

const CONTEXTO_FILAS = { clienteId: 'cli-1', codigo: 'X-1', hoy: '2026-11-18' };

describe('envioPermitidoEn', () => {
  it('no hay envíos el 23, 24, 30 y 31 de diciembre de cualquier año', () => {
    for (const fecha of ['2026-12-23', '2026-12-24', '2026-12-30', '2026-12-31', '2031-12-24']) {
      expect(envioPermitidoEn(fecha)).toBe(false);
    }
  });

  it('el resto de los días sí, incluidos los vecinos de los bloqueados', () => {
    for (const fecha of ['2026-12-22', '2026-12-25', '2026-12-29', '2027-01-01', '2026-11-24', '2026-11-30']) {
      expect(envioPermitidoEn(fecha)).toBe(true);
    }
  });

  it('una fecha inválida no permite envío', () => {
    expect(envioPermitidoEn('')).toBe(false);
    expect(envioPermitidoEn('2026-02-31')).toBe(false);
    expect(envioPermitidoEn('24/12/2026')).toBe(false);
  });

  it('el mensaje nombra el día y ofrece el retiro', () => {
    const mensaje = mensajeFechaSinEnvio('2026-12-24');
    expect(mensaje).toContain('24/12');
    expect(mensaje).toMatch(/retir/i);
  });
});

describe('turnosPara', () => {
  it('el envío es solo a la mañana', () => {
    expect(TURNO_ENVIO).toBe('09:00:00');
    expect(turnosPara('envio').map((t) => t.value)).toEqual(['09:00:00']);
  });

  it('el retiro mantiene los tres turnos', () => {
    expect(turnosPara('retiro').map((t) => t.value)).toEqual(['09:00:00', '12:00:00', '18:00:00']);
  });
});

describe('calcularMontos con envío', () => {
  it('la seña y el pago total se calculan sobre productos + envío', () => {
    expect(calcularMontos(32000 + 2500, 'sena')).toEqual({ total: 34500, sena: 17250, saldo: 17250 });
    expect(calcularMontos(32000 + 2500, 'total')).toEqual({ total: 34500, sena: 34500, saldo: 0 });
    expect(calcularMontos(32000 + 2500, 'sin_sena')).toEqual({ total: 34500, sena: 0, saldo: 34500 });
  });
});

describe('validarPedidoSanguchitos — modalidad', () => {
  it('sin modalidad se toma como retiro (clientes que todavía no la mandan)', () => {
    const r = validarPedidoSanguchitos(ENTRADA_RETIRO, PRECIOS, '2026-11-18', CON_ENVIO);
    expect(r).toEqual({ ok: true, pedido: RETIRO_PAGO_TOTAL });
  });

  it('rechaza una modalidad desconocida', () => {
    expect(
      validarPedidoSanguchitos({ ...ENTRADA_RETIRO, modalidad: 'drone' }, PRECIOS, '2026-11-18', CON_ENVIO)
    ).toMatchObject({ ok: false });
  });

  it('el retiro ignora dirección y coordenadas que lleguen igual', () => {
    const r = validarPedidoSanguchitos(
      { ...ENTRADA_RETIRO, modalidad: 'retiro', direccion: 'X 1', lat: '1', lon: '1' },
      PRECIOS,
      '2026-11-18',
      CON_ENVIO
    );
    expect(r).toEqual({ ok: true, pedido: RETIRO_PAGO_TOTAL });
  });
});

describe('validarPedidoSanguchitos — envío', () => {
  it('usa el costo de envío del servidor (no el del cliente) y transfiere el total con envío (pago total)', () => {
    const r = validarPedidoSanguchitos({ ...ENTRADA_ENVIO, costoEnvio: 1 }, PRECIOS, '2026-11-18', CON_ENVIO);
    expect(r).toEqual({ ok: true, pedido: { ...PEDIDO_ENVIO, modoPago: 'total', montoSena: 34500 } });
  });

  it('sin contexto el envío no tiene costo', () => {
    const r = validarPedidoSanguchitos(ENTRADA_ENVIO, PRECIOS, '2026-11-18');
    expect(r).toMatchObject({ ok: true, pedido: { costoEnvio: 0, total: 32000, montoSena: 32000 } });
  });

  it('exige dirección', () => {
    expect(
      validarPedidoSanguchitos({ ...ENTRADA_ENVIO, direccion: '  ' }, PRECIOS, '2026-11-18', CON_ENVIO)
    ).toMatchObject({ ok: false });
  });

  it('exige coordenadas elegidas de las sugerencias', () => {
    expect(
      validarPedidoSanguchitos({ ...ENTRADA_ENVIO, lat: '', lon: '' }, PRECIOS, '2026-11-18', CON_ENVIO)
    ).toMatchObject({ ok: false });
  });

  it('rechaza una dirección fuera de la zona', () => {
    const r = validarPedidoSanguchitos(
      { ...ENTRADA_ENVIO, lat: String(AFUERA.lat), lon: String(AFUERA.lon) },
      PRECIOS,
      '2026-11-18',
      CON_ENVIO
    );
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toMatch(/zona/i);
  });

  it('solo se entrega en el turno Mañana', () => {
    for (const turno of ['12:00:00', '18:00:00']) {
      const r = validarPedidoSanguchitos({ ...ENTRADA_ENVIO, turno }, PRECIOS, '2026-11-18', CON_ENVIO);
      expect(r).toMatchObject({ ok: false });
      expect((r as { error: string }).error).toMatch(/mañana/i);
    }
  });

  it('no hay envíos el 23, 24, 30 y 31 de diciembre; el retiro sí', () => {
    for (const fecha of ['2026-12-23', '2026-12-24', '2026-12-30', '2026-12-31']) {
      const envio = validarPedidoSanguchitos({ ...ENTRADA_ENVIO, fechaRetiro: fecha }, PRECIOS, '2026-12-02', CON_ENVIO);
      expect(envio).toMatchObject({ ok: false });
      expect((envio as { error: string }).error).toMatch(/retir/i);
      const retiro = validarPedidoSanguchitos({ ...ENTRADA_RETIRO, fechaRetiro: fecha }, PRECIOS, '2026-12-02');
      expect(retiro).toMatchObject({ ok: true });
    }
  });

  it('también exige desde mañana', () => {
    expect(
      validarPedidoSanguchitos({ ...ENTRADA_ENVIO, fechaRetiro: '2026-11-18' }, PRECIOS, '2026-11-18', CON_ENVIO)
    ).toMatchObject({ ok: false });
  });
});

describe('armarFilasPedido — envío', () => {
  it('el retiro no escribe columnas de envío', () => {
    const { pedido } = armarFilasPedido(PEDIDO_RETIRO, CONTEXTO_FILAS);
    expect('modalidad_entrega' in pedido).toBe(false);
    expect(pedido.observaciones).toBeNull();
  });

  it('el envío cobra productos + envío y deja la dirección a la vista de quien prepara', () => {
    const { pedido } = armarFilasPedido(PEDIDO_ENVIO, CONTEXTO_FILAS);
    expect(pedido).toMatchObject({
      precio_total: 34500,
      sena: 17250,
      hora_retiro: '09:00:00',
      estado_pago: 'Señado',
      modalidad_entrega: 'envio',
      direccion_entrega: 'San Martín 500, San Miguel de Tucumán',
      ubicacion_pin: '-26.8229,-65.2233',
      costo_envio: 2500,
    });
    expect(pedido.observaciones).toContain('San Martín 500');
    expect(pedido.observaciones).toMatch(/2\.500/);
  });

  it('pago total con envío queda Pagado totalmente', () => {
    const { pedido } = armarFilasPedido({ ...PEDIDO_ENVIO, modoPago: 'total', montoSena: 34500 }, CONTEXTO_FILAS);
    expect(pedido).toMatchObject({ saldo_restante_pagado: true, estado_pago: 'Pagado totalmente' });
  });
});

describe('ordenDesdePedido / pedidoDesdeOrden — envío', () => {
  const orden = ordenDesdePedido(PEDIDO_ENVIO, { id: 'ped-123456', creadoEn: '2026-11-18T15:00:00.000Z' });

  it('guarda el envío en las columnas de la tienda: total de productos y costo aparte', () => {
    expect(orden).toMatchObject({
      modalidadEntrega: 'delivery',
      medioPago: 'transferencia',
      total: 32000,
      costoEnvio: 2500,
      montoSena: 17250,
      direccionEntrega: 'San Martín 500, San Miguel de Tucumán',
      ubicacionPin: '-26.8229,-65.2233',
      horaRetiro: '09:00:00',
    });
  });

  it('el retiro sigue sin envío', () => {
    const retiro = ordenDesdePedido(PEDIDO_RETIRO, { id: 'ped-123456', creadoEn: '2026-11-18T15:00:00.000Z' });
    expect(retiro).toMatchObject({ modalidadEntrega: 'takeaway', costoEnvio: 0, direccionEntrega: null, ubicacionPin: null });
  });

  it('al aprobar se reconstruye el mismo pedido', () => {
    expect(pedidoDesdeOrden(orden)).toEqual({ ok: true, pedido: PEDIDO_ENVIO });
  });

  it('un envío guardado sin dirección no se puede aprobar', () => {
    expect(pedidoDesdeOrden({ ...orden, direccionEntrega: null })).toMatchObject({ ok: false });
  });
});

describe('armarMensajeWhatsApp — modalidad', () => {
  const base = {
    id: 'ped-123456',
    clienteNombre: 'Ana',
    fechaRetiro: '2026-11-19',
    turno: '09:00:00',
    modoPago: 'sena' as const,
    total: 32000,
    montoSena: 17250,
    lineas: PEDIDO_RETIRO.lineas,
  };

  it('el retiro lo dice', () => {
    const mensaje = armarMensajeWhatsApp({ ...base, modalidad: 'retiro' });
    expect(mensaje).toMatch(/Retiro en el local/);
    expect(mensaje).not.toMatch(/env[ií]o/i);
  });

  it('el envío incluye dirección, costo de envío y el total con envío', () => {
    const mensaje = armarMensajeWhatsApp({
      ...base,
      modalidad: 'envio',
      direccion: 'San Martín 500',
      costoEnvio: 2500,
    });
    expect(mensaje).toMatch(/Envío a domicilio/);
    expect(mensaje).toContain('San Martín 500');
    expect(mensaje).toMatch(/Costo de envío: \$\s?2\.500/);
    expect(mensaje).toMatch(/Total: \$\s?34\.500/);
    expect(mensaje).toMatch(/Saldo al recibir/);
    expect(mensaje).not.toMatch(/adjunto el comprobante/i);
    expect(mensaje).toContain('El pedido se confirmará cuando se reciba el comprobante de la transferencia.');
  });
});
