import { describe, expect, it } from 'vitest';
import {
  armarFilasPedido,
  claveTelefono,
  decidirAprobacion,
  sufijoTelefono,
  telefonosCoinciden,
  armarMensajeWhatsApp,
  calcularMontos,
  calcularSena,
  etiquetaBotonConfirmar,
  etiquetaModoPago,
  ordenDesdePedido,
  pedidoDesdeOrden,
  fechaMinimaRetiro,
  preciosVigentesDesdeFilas,
  requiereComprobante,
  resolverLineas,
  validarFechaRetiro,
  validarPedidoSanguchitos,
  validarTurno,
  variantesTelefono,
  type PedidoSanguchitosValidado,
} from './sanguchitos';

const PRECIOS = { 'Ternera y queso': 1300, 'Jamón cocido y queso': 1400 };

describe('calcularSena', () => {
  it('seña es el 50% del total', () => {
    expect(calcularSena(10400, 'sena')).toBe(5200);
  });

  it('seña con total impar redondea hacia arriba al peso', () => {
    expect(calcularSena(10401, 'sena')).toBe(5201);
  });

  it('pago total transfiere todo', () => {
    expect(calcularSena(10400, 'total')).toBe(10400);
  });

  it('sin seña no transfiere nada', () => {
    expect(calcularSena(10400, 'sin_sena')).toBe(0);
  });

  it('total cero o inválido da cero', () => {
    expect(calcularSena(0, 'sena')).toBe(0);
    expect(calcularSena(Number.NaN, 'total')).toBe(0);
  });
});

describe('calcularMontos', () => {
  it('calcula lo que se transfiere y el saldo al retirar', () => {
    expect(calcularMontos(10400, 'sena')).toEqual({ total: 10400, sena: 5200, saldo: 5200 });
    expect(calcularMontos(10400, 'total')).toEqual({ total: 10400, sena: 10400, saldo: 0 });
    expect(calcularMontos(10400, 'sin_sena')).toEqual({ total: 10400, sena: 0, saldo: 10400 });
  });
});

describe('requiereComprobante / etiquetas', () => {
  it('sin seña no pide comprobante; seña y total sí', () => {
    expect(requiereComprobante('sin_sena')).toBe(false);
    expect(requiereComprobante('sena')).toBe(true);
    expect(requiereComprobante('total')).toBe(true);
  });

  it('etiqueta del modo de pago', () => {
    expect(etiquetaModoPago('sena')).toBe('Seña 50%');
    expect(etiquetaModoPago('total')).toBe('Pago total');
    expect(etiquetaModoPago('sin_sena')).toBe('Sin seña');
  });

  it('el botón dice Aprobar solo para sin seña de sanguchitos', () => {
    expect(etiquetaBotonConfirmar({ tipo: 'sanguchitos', modoPago: 'sin_sena' })).toBe('Aprobar');
    expect(etiquetaBotonConfirmar({ tipo: 'sanguchitos', modoPago: 'sena' })).toBe('Confirmar');
    expect(etiquetaBotonConfirmar({ tipo: 'tienda', modoPago: null })).toBe('Confirmar');
    expect(etiquetaBotonConfirmar({})).toBe('Confirmar');
  });
});

describe('fechaMinimaRetiro / validarFechaRetiro', () => {
  it('la fecha mínima es mañana en Argentina, no en UTC', () => {
    // 2026-11-19 01:30 UTC es 2026-11-18 22:30 en Argentina: hoy es el 18.
    expect(fechaMinimaRetiro(new Date('2026-11-19T01:30:00Z'))).toBe('2026-11-19');
    // 2026-11-19 03:30 UTC es 2026-11-19 00:30 en Argentina: hoy es el 19.
    expect(fechaMinimaRetiro(new Date('2026-11-19T03:30:00Z'))).toBe('2026-11-20');
  });

  it('rechaza el mismo día y fechas pasadas', () => {
    expect(validarFechaRetiro('2026-11-18', '2026-11-18')).toMatchObject({ ok: false });
    expect(validarFechaRetiro('2026-11-17', '2026-11-18')).toMatchObject({ ok: false });
  });

  it('acepta desde mañana', () => {
    expect(validarFechaRetiro('2026-11-19', '2026-11-18')).toEqual({ ok: true, fecha: '2026-11-19' });
  });

  it('rechaza formatos inválidos y fechas imposibles', () => {
    expect(validarFechaRetiro('', '2026-11-18')).toMatchObject({ ok: false });
    expect(validarFechaRetiro('19/11/2026', '2026-11-18')).toMatchObject({ ok: false });
    expect(validarFechaRetiro('2026-02-31', '2026-11-18')).toMatchObject({ ok: false });
  });
});

describe('validarTurno', () => {
  it('acepta los valores de RETIRO_TURNOS', () => {
    expect(validarTurno('09:00:00')).toEqual({ ok: true, turno: '09:00:00' });
    expect(validarTurno('12:00:00')).toEqual({ ok: true, turno: '12:00:00' });
    expect(validarTurno('18:00:00')).toEqual({ ok: true, turno: '18:00:00' });
  });

  it('rechaza turnos que no existen', () => {
    expect(validarTurno('10:00:00')).toMatchObject({ ok: false });
    expect(validarTurno('')).toMatchObject({ ok: false });
    expect(validarTurno(undefined)).toMatchObject({ ok: false });
  });
});

describe('resolverLineas', () => {
  it('toma el precio vigente del servidor, nunca el del cliente', () => {
    const r = resolverLineas(
      [{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 16, precio: 1 } as any],
      PRECIOS
    );
    expect(r).toEqual({
      ok: true,
      lineas: [
        { variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 16, precioUnitario: 1300, subtotal: 20800 },
      ],
    });
  });

  it('rechaza cantidades que no son múltiplo de 8', () => {
    const r = resolverLineas([{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 12 }], PRECIOS);
    expect(r).toMatchObject({ ok: false });
  });

  it('rechaza cantidades fuera de 8 a 96', () => {
    expect(resolverLineas([{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 0 }], PRECIOS)).toMatchObject({ ok: false });
    expect(resolverLineas([{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 104 }], PRECIOS)).toMatchObject({ ok: false });
    expect(resolverLineas([{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 96 }], PRECIOS)).toMatchObject({ ok: true });
    expect(resolverLineas([{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 8 }], PRECIOS)).toMatchObject({ ok: true });
  });

  it('rechaza cantidades no enteras', () => {
    expect(resolverLineas([{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 8.5 }], PRECIOS)).toMatchObject({ ok: false });
  });

  it('rechaza un pan que no está en TIPOS_PAN', () => {
    const r = resolverLineas([{ variedad: 'Ternera y queso', tipoPan: 'Tarteleta', cantidad: 8 }], PRECIOS);
    expect(r).toMatchObject({ ok: false });
  });

  it('rechaza variedades inactivas o inexistentes', () => {
    const r = resolverLineas([{ variedad: 'Salame', tipoPan: 'Miga blanco', cantidad: 8 }], PRECIOS);
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toContain('Salame');
  });

  it('rechaza un pedido sin líneas', () => {
    expect(resolverLineas([], PRECIOS)).toMatchObject({ ok: false });
  });

  it('rechaza la misma variedad con el mismo pan repetida', () => {
    const linea = { variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 8 };
    expect(resolverLineas([linea, linea], PRECIOS)).toMatchObject({ ok: false });
  });

  it('permite la misma variedad con panes distintos', () => {
    const r = resolverLineas(
      [
        { variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 8 },
        { variedad: 'Ternera y queso', tipoPan: 'Miga negro', cantidad: 8 },
      ],
      PRECIOS
    );
    expect(r).toMatchObject({ ok: true });
  });

  it('no tiene tope de líneas: acepta más de 12 variedades', () => {
    const variedades = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`V${i}`, 1000]));
    const lineas = Object.keys(variedades).map((variedad) => ({ variedad, tipoPan: 'Miga blanco', cantidad: 8 }));
    const r = resolverLineas(lineas, variedades);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.lineas).toHaveLength(30);
  });
});

const ENTRADA_OK = {
  lineas: [
    { variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 16 },
    { variedad: 'Jamón cocido y queso', tipoPan: 'Miga negro', cantidad: 8 },
  ],
  fechaRetiro: '2026-11-19',
  turno: '12:00:00',
  modoPago: 'total',
  clienteNombre: '  María Pérez ',
  telefono: '+54 381 555-1234',
};

describe('validarPedidoSanguchitos', () => {
  it('arma el pedido con el total recalculado y lo cobra completo', () => {
    const r = validarPedidoSanguchitos(ENTRADA_OK, PRECIOS, '2026-11-18');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pedido.total).toBe(16 * 1300 + 8 * 1400);
    expect(r.pedido.montoSena).toBe(16 * 1300 + 8 * 1400);
    expect(r.pedido.totalUnidades).toBe(24);
    expect(r.pedido.clienteNombre).toBe('María Pérez');
    expect(r.pedido.telefono).toBe('543815551234');
    expect(r.pedido.fechaRetiro).toBe('2026-11-19');
    expect(r.pedido.turno).toBe('12:00:00');
    expect(r.pedido.modoPago).toBe('total');
  });

  it('rechaza modo de pago desconocido', () => {
    expect(validarPedidoSanguchitos({ ...ENTRADA_OK, modoPago: 'gratis' }, PRECIOS, '2026-11-18')).toMatchObject({ ok: false });
  });

  it('rechaza nombre vacío y teléfono corto', () => {
    expect(validarPedidoSanguchitos({ ...ENTRADA_OK, clienteNombre: '   ' }, PRECIOS, '2026-11-18')).toMatchObject({ ok: false });
    expect(validarPedidoSanguchitos({ ...ENTRADA_OK, telefono: '123' }, PRECIOS, '2026-11-18')).toMatchObject({ ok: false });
  });

  it('rechaza fecha del mismo día o turno inválido', () => {
    expect(validarPedidoSanguchitos({ ...ENTRADA_OK, fechaRetiro: '2026-11-18' }, PRECIOS, '2026-11-18')).toMatchObject({ ok: false });
    expect(validarPedidoSanguchitos({ ...ENTRADA_OK, turno: '07:00:00' }, PRECIOS, '2026-11-18')).toMatchObject({ ok: false });
  });

  it('rechaza entrada que no es un objeto', () => {
    expect(validarPedidoSanguchitos(null, PRECIOS, '2026-11-18')).toMatchObject({ ok: false });
  });
});

const PEDIDO_WEB: PedidoSanguchitosValidado = {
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

describe('armarFilasPedido', () => {
  it('mapea seña: Señado, con la seña cargada y saldo pendiente', () => {
    const { pedido, sandwiches } = armarFilasPedido(PEDIDO_WEB, { clienteId: 'cli-1', codigo: 'AÑO-000123', hoy: '2026-11-18' });
    expect(pedido).toMatchObject({
      cliente_id: 'cli-1',
      codigo: 'AÑO-000123',
      precio_total: 32000,
      sena: 16000,
      fecha_pago_sena: '2026-11-18',
      medio_pago_sena: 'Transferencia',
      fecha_retiro: '2026-11-19',
      hora_retiro: '12:00:00',
      saldo_restante_pagado: false,
      medio_pago_saldo: null,
      fecha_pago_saldo: null,
      estado_pago: 'Señado',
      estado_pedido: 'Pendiente de cocina',
      empleado_toma_pedido_id: null,
    });
    expect(sandwiches).toEqual([
      { variedad: 'Ternera y queso', cantidad: 16, precio_unitario: 1300, tipo_pan: 'Miga blanco' },
      { variedad: 'Jamón cocido y queso', cantidad: 8, precio_unitario: 1400, tipo_pan: 'Miga negro' },
    ]);
  });

  it('mapea pago total: Pagado totalmente y saldo cubierto', () => {
    const { pedido } = armarFilasPedido(
      { ...PEDIDO_WEB, modoPago: 'total', montoSena: 32000 },
      { clienteId: 'cli-1', codigo: 'AÑO-000123', hoy: '2026-11-18' }
    );
    expect(pedido).toMatchObject({
      sena: 32000,
      saldo_restante_pagado: true,
      medio_pago_saldo: 'Transferencia',
      fecha_pago_saldo: '2026-11-18',
      estado_pago: 'Pagado totalmente',
    });
  });

  it('mapea sin seña: seña cero y Señado', () => {
    const { pedido } = armarFilasPedido(
      { ...PEDIDO_WEB, modoPago: 'sin_sena', montoSena: 0 },
      { clienteId: 'cli-1', codigo: 'AÑO-000123', hoy: '2026-11-18' }
    );
    expect(pedido).toMatchObject({ sena: 0, saldo_restante_pagado: false, estado_pago: 'Señado' });
  });

  it('acepta el id del empleado que aprueba', () => {
    const { pedido } = armarFilasPedido(PEDIDO_WEB, {
      clienteId: 'cli-1',
      codigo: 'X-1',
      hoy: '2026-11-18',
      empleadoId: 'emp-9',
    });
    expect(pedido.empleado_toma_pedido_id).toBe('emp-9');
  });
});

describe('armarMensajeWhatsApp', () => {
  it('el 24 y el 31 de diciembre avisa el horario de 7 a 17 hs y la tarde hasta las 17', () => {
    for (const fechaRetiro of ['2026-12-24', '2026-12-31']) {
      const mensaje = armarMensajeWhatsApp({
        id: 'ped-123456',
        clienteNombre: 'Ana',
        fechaRetiro,
        turno: '18:00:00',
        modoPago: 'sena',
        total: 32000,
        montoSena: 16000,
        lineas: PEDIDO_WEB.lineas,
      });
      expect(mensaje).toContain('Tarde (13 a 17 hs)');
      expect(mensaje).not.toContain('16:30 a 19 hs');
      expect(mensaje).toMatch(/atendemos de 7 a 17 hs/);
    }
  });

  it('los demás días no agrega el aviso de horario', () => {
    const mensaje = armarMensajeWhatsApp({
      id: 'ped-123456',
      clienteNombre: 'Ana',
      fechaRetiro: '2026-12-23',
      turno: '18:00:00',
      modoPago: 'sena',
      total: 32000,
      montoSena: 16000,
      lineas: PEDIDO_WEB.lineas,
    });
    expect(mensaje).toContain('Tarde (16:30 a 19 hs)');
    expect(mensaje).not.toMatch(/atendemos de/);
  });

  it('resume pedido, retiro, montos y detalle', () => {
    const mensaje = armarMensajeWhatsApp({
      id: 'ped-123456',
      clienteNombre: 'María Pérez',
      fechaRetiro: '2026-11-19',
      turno: '12:00:00',
      modoPago: 'sena',
      total: 32000,
      montoSena: 16000,
      lineas: PEDIDO_WEB.lineas,
    });
    expect(mensaje).toContain('PED-123456');
    expect(mensaje).toContain('María Pérez');
    expect(mensaje).toContain('19/11/2026');
    expect(mensaje).toContain('Mediodía');
    expect(mensaje).toMatch(/^Seña: \$/m);
    expect(mensaje).toContain('16 x Ternera y queso (Miga blanco)');
    expect(mensaje).toMatch(/Saldo al retirar/);
  });

  it('para sin seña avisa que espera aprobación', () => {
    const mensaje = armarMensajeWhatsApp({
      id: 'ped-123456',
      clienteNombre: 'Ana',
      fechaRetiro: '2026-11-19',
      turno: '09:00:00',
      modoPago: 'sin_sena',
      total: 32000,
      montoSena: 0,
      lineas: PEDIDO_WEB.lineas,
    });
    expect(mensaje).toMatch(/aprobaci/i);
    expect(mensaje).not.toMatch(/comprobante/i);
  });

  it('con seña o pago total pide adjuntar el comprobante en el mismo chat', () => {
    for (const modoPago of ['sena', 'total'] as const) {
      const mensaje = armarMensajeWhatsApp({
        id: 'ped-123456',
        clienteNombre: 'Ana',
        fechaRetiro: '2026-11-19',
        turno: '09:00:00',
        modoPago,
        total: 32000,
        montoSena: modoPago === 'sena' ? 16000 : 32000,
        lineas: PEDIDO_WEB.lineas,
      });
      expect(mensaje).not.toMatch(/adjunto el comprobante/i);
      expect(mensaje.endsWith('El pedido se confirmará cuando se reciba el comprobante de la transferencia.')).toBe(true);
      expect(mensaje).not.toMatch(/Transferido/);
      const monto = modoPago === 'sena' ? '16\\.000' : '32\\.000';
      expect(mensaje).toMatch(new RegExp(`^Seña: \\$\\s?${monto}$`, 'm'));
    }
  });
});

describe('preciosVigentesDesdeFilas', () => {
  it('toma solo variedades activas de Sandwiches con precio válido', () => {
    const precios = preciosVigentesDesdeFilas([
      { variedad: 'Ternera y queso', precio: 1300, activo: true, categoria: 'Sandwiches', destino: 'pedidos' },
      { variedad: 'Inactiva', precio: 1300, activo: false, categoria: 'Sandwiches', destino: 'pedidos' },
      { variedad: 'Sin precio', precio: 0, activo: true, categoria: 'Sandwiches', destino: 'pedidos' },
      { variedad: 'Picada', precio: 17000, activo: true, categoria: 'Picadas', destino: 'pedidos' },
      { variedad: 'Bocaditos', precio: 900, activo: true, categoria: 'Bocaditos', destino: 'pedidos' },
      { variedad: 'De salón', precio: 1500, activo: true, categoria: 'Sandwiches', destino: 'salon' },
    ]);
    expect(precios).toEqual({ 'Ternera y queso': 1300 });
  });

  it('deduce la categoría por nombre cuando la fila no la trae', () => {
    const precios = preciosVigentesDesdeFilas([
      { variedad: 'Jamón cocido y queso', precio: 1400.4, activo: true, categoria: null, destino: 'pedidos' },
      { variedad: 'Picada', precio: 17000, activo: true, categoria: null, destino: 'pedidos' },
    ]);
    expect(precios).toEqual({ 'Jamón cocido y queso': 1400 });
  });
});

describe('variantesTelefono', () => {
  it('incluye el número tal cual y sin el código de país', () => {
    expect(variantesTelefono('543815551234')).toEqual(expect.arrayContaining(['543815551234', '3815551234']));
  });

  it('quita el 9 de celulares y el 0 inicial', () => {
    expect(variantesTelefono('5493815551234')).toEqual(
      expect.arrayContaining(['5493815551234', '93815551234', '3815551234'])
    );
    expect(variantesTelefono('03815551234')).toEqual(expect.arrayContaining(['03815551234', '3815551234']));
  });

  it('no duplica y descarta vacíos', () => {
    expect(variantesTelefono('3815551234')).toEqual(['3815551234']);
    expect(variantesTelefono('')).toEqual([]);
  });
});

describe('pedidoDesdeOrden', () => {
  const orden = {
    tipo: 'sanguchitos' as const,
    clienteNombre: 'María Pérez',
    clienteTelefono: '543815551234',
    fechaRetiro: '2026-11-19',
    horaRetiro: '12:00:00',
    modoPago: 'sena' as const,
    montoSena: 16000,
    total: 32000,
    items: [
      { id: 'Ternera y queso', nombre: 'Ternera y queso · Miga blanco', precio: 1300, cantidad: 16, subtotal: 20800, tipoPan: 'Miga blanco' },
      { id: 'Jamón cocido y queso', nombre: 'x', precio: 1400, cantidad: 8, subtotal: 11200, tipoPan: 'Miga negro' },
    ],
  };

  it('reconstruye el pedido validado desde la orden guardada', () => {
    const r = pedidoDesdeOrden(orden);
    expect(r).toEqual({ ok: true, pedido: PEDIDO_WEB });
  });

  it('falla si la orden no es de sanguchitos', () => {
    expect(pedidoDesdeOrden({ ...orden, tipo: 'tienda' })).toMatchObject({ ok: false });
  });

  it('falla si faltan retiro, turno, teléfono o pan', () => {
    expect(pedidoDesdeOrden({ ...orden, fechaRetiro: null })).toMatchObject({ ok: false });
    expect(pedidoDesdeOrden({ ...orden, horaRetiro: null })).toMatchObject({ ok: false });
    expect(pedidoDesdeOrden({ ...orden, clienteTelefono: null })).toMatchObject({ ok: false });
    expect(pedidoDesdeOrden({ ...orden, items: [{ ...orden.items[0], tipoPan: null }] })).toMatchObject({ ok: false });
  });
});

describe('ordenDesdePedido', () => {
  const orden = ordenDesdePedido(PEDIDO_WEB, { id: 'ped-123456', creadoEn: '2026-11-18T15:00:00.000Z' });

  it('queda esperando comprobante, como retiro por transferencia', () => {
    expect(orden).toMatchObject({
      id: 'ped-123456',
      createdAt: '2026-11-18T15:00:00.000Z',
      estado: 'pendiente_comprobante',
      comprobanteRecibido: false,
      modalidadEntrega: 'takeaway',
      medioPago: 'transferencia',
      costoEnvio: 0,
      tipo: 'sanguchitos',
      total: 32000,
      totalUnidades: 24,
      modoPago: 'sena',
      montoSena: 16000,
      clienteNombre: 'María Pérez',
      clienteTelefono: '543815551234',
      fechaRetiro: '2026-11-19',
      horaRetiro: '12:00:00',
    });
  });

  it('usa el retiro como fecha del pedido para la agenda y el ticket', () => {
    expect(orden.fechaPedido).toBe('2026-11-19');
    expect(orden.franjaHoraria).toBeNull();
  });

  it('guarda variedad, pan y cantidad en cada item', () => {
    expect(orden.items[0]).toEqual({
      id: 'Ternera y queso',
      nombre: 'Ternera y queso · Miga blanco',
      precio: 1300,
      cantidad: 16,
      subtotal: 20800,
      categoria: 'Sanguchitos',
      tipoPan: 'Miga blanco',
    });
  });
});

describe('claveTelefono / telefonosCoinciden', () => {
  it('normaliza separadores, país, 9 de celular y 0 inicial', () => {
    expect(claveTelefono('381 555-1234')).toBe('3815551234');
    expect(claveTelefono('+54 9 381 555-1234')).toBe('3815551234');
    expect(claveTelefono('543815551234')).toBe('3815551234');
    expect(claveTelefono('0381 555 1234')).toBe('3815551234');
    expect(claveTelefono('')).toBe('');
  });

  it('reconoce el mismo número escrito de distintas formas', () => {
    expect(telefonosCoinciden('381 555-1234', '543815551234')).toBe(true);
    expect(telefonosCoinciden('3815551234', '+5493815551234')).toBe(true);
  });

  it('no confunde números distintos ni vacíos', () => {
    expect(telefonosCoinciden('3815551234', '3815551235')).toBe(false);
    expect(telefonosCoinciden('', '')).toBe(false);
  });

  it('sufijoTelefono da los últimos 4 dígitos para buscar candidatos', () => {
    expect(sufijoTelefono('+54 381 555-1234')).toBe('1234');
    expect(sufijoTelefono('12')).toBe('');
  });
});

describe('decidirAprobacion', () => {
  it('una orden de la tienda no se decide acá', () => {
    expect(decidirAprobacion({ tipo: 'tienda', estado: 'pendiente_comprobante', pedidoRealId: null })).toBe('crear');
  });

  it('pendiente sin pedido real: crear', () => {
    expect(decidirAprobacion({ tipo: 'sanguchitos', estado: 'pendiente_comprobante', pedidoRealId: null })).toBe('crear');
  });

  it('confirmada con pedido real: ya aprobada', () => {
    expect(decidirAprobacion({ tipo: 'sanguchitos', estado: 'confirmada', pedidoRealId: 'abc' })).toBe('ya_aprobada');
  });

  it('confirmada SIN pedido real (quedó a medias): crear de nuevo', () => {
    expect(decidirAprobacion({ tipo: 'sanguchitos', estado: 'confirmada', pedidoRealId: null })).toBe('crear');
  });

  it('fecha sin cupo de fiestas: queda solo en la tienda, sin pedido de cocina', () => {
    expect(
      decidirAprobacion({ tipo: 'sanguchitos', estado: 'pendiente_comprobante', pedidoRealId: null, fechaRetiro: '2026-12-15' })
    ).toBe('solo_tienda');
  });

  it('fecha sin cupo ya confirmada: ya aprobada, no se reprocesa', () => {
    expect(
      decidirAprobacion({ tipo: 'sanguchitos', estado: 'confirmada', pedidoRealId: null, fechaRetiro: '2026-12-15' })
    ).toBe('ya_aprobada');
  });

  it('fechas de fiestas (23, 24, 30 y 31 de diciembre): se crea el pedido de cocina', () => {
    for (const fechaRetiro of ['2026-12-23', '2026-12-24', '2026-12-30', '2026-12-31']) {
      expect(
        decidirAprobacion({ tipo: 'sanguchitos', estado: 'pendiente_comprobante', pedidoRealId: null, fechaRetiro })
      ).toBe('crear');
    }
  });

  it('fecha sin cupo rechazada: bloqueada', () => {
    expect(
      decidirAprobacion({ tipo: 'sanguchitos', estado: 'rechazada', pedidoRealId: null, fechaRetiro: '2026-12-15' })
    ).toBe('bloqueada');
  });

  it('rechazada: bloqueada', () => {
    expect(decidirAprobacion({ tipo: 'sanguchitos', estado: 'rechazada', pedidoRealId: null })).toBe('bloqueada');
  });
});

describe('preciosVigentesDesdeFilas — destino', () => {
  it('una fila sin destino no cuenta como pedidos (igual que el filtro de los hooks)', () => {
    expect(
      preciosVigentesDesdeFilas([
        { variedad: 'Ternera y queso', precio: 1300, activo: true, categoria: 'Sandwiches', destino: null },
      ])
    ).toEqual({});
  });
});
