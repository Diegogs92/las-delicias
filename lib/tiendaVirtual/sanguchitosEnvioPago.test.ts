import { describe, expect, it } from 'vitest';
import { MENSAJE_ENVIO_PAGO_TOTAL, MENSAJE_PAGO_TOTAL, modosPagoPara, validarPedidoSanguchitos } from './sanguchitos';

const PRECIOS = { 'Ternera y queso': 1300 };

const base = {
  lineas: [{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 8 }],
  fechaRetiro: '2026-12-28',
  turno: '09:00:00',
  clienteNombre: 'Ana',
  telefono: '3815551234',
  modalidad: 'envio',
  direccion: 'San Martín 500, San Miguel de Tucumán',
  lat: '-26.8229',
  lon: '-65.2233',
};

const validar = (modoPago: string, extra: Record<string, unknown> = {}) =>
  validarPedidoSanguchitos({ ...base, modoPago, ...extra }, PRECIOS, '2026-12-20', { costoEnvio: 2500 });

describe('envío: siempre pagado por completo', () => {
  it('rechaza seña y sin seña cuando es envío', () => {
    expect(validar('sena')).toMatchObject({ ok: false, error: MENSAJE_ENVIO_PAGO_TOTAL });
    expect(validar('sin_sena')).toMatchObject({ ok: false, error: MENSAJE_ENVIO_PAGO_TOTAL });
  });

  it('acepta el pago total y transfiere todo, envío incluido', () => {
    const r = validar('total');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pedido.montoSena).toBe(r.pedido.total);
  });

  it('el retiro también exige el pago total por adelantado', () => {
    expect(validar('sena', { modalidad: 'retiro' })).toMatchObject({ ok: false, error: MENSAJE_PAGO_TOTAL });
    expect(validar('sin_sena', { modalidad: 'retiro' })).toMatchObject({ ok: false, error: MENSAJE_PAGO_TOTAL });
    expect(validar('total', { modalidad: 'retiro' }).ok).toBe(true);
  });

  it('modosPagoPara ofrece solo el pago total, sea envío o retiro', () => {
    expect(modosPagoPara('envio')).toEqual(['total']);
    expect(modosPagoPara('retiro')).toEqual(['total']);
    expect(modosPagoPara(null)).toEqual(['total']);
  });
});
