import { describe, expect, it } from 'vitest';
import { turnoPermitidoEn, turnosPara, validarPedidoSanguchitos } from './sanguchitos';

const PRECIOS = { 'Ternera y queso': 1300 };
const DOMINGO = '2026-12-27';
const LUNES = '2026-12-28';

const pedido = (fechaRetiro: string, turno: string) => ({
  clienteNombre: 'Ana',
  telefono: '3815551234',
  fechaRetiro,
  turno,
  modoPago: 'total',
  lineas: [{ variedad: 'Ternera y queso', tipoPan: 'Miga blanco', cantidad: 8 }],
});

describe('domingos: solo por la mañana', () => {
  it('la tarde no se permite un domingo; mañana y mediodía sí', () => {
    expect(turnoPermitidoEn(DOMINGO, '18:00:00')).toBe(false);
    expect(turnoPermitidoEn(DOMINGO, '09:00:00')).toBe(true);
    expect(turnoPermitidoEn(DOMINGO, '12:00:00')).toBe(true);
    expect(turnoPermitidoEn(LUNES, '18:00:00')).toBe(true);
  });

  it('no ofrece la tarde para un domingo', () => {
    expect(turnosPara('retiro', DOMINGO).map((t) => t.label)).toEqual(['Mañana', 'Mediodía']);
    expect(turnosPara('retiro', LUNES).map((t) => t.label)).toEqual(['Mañana', 'Mediodía', 'Tarde']);
    expect(turnosPara('envio', DOMINGO).map((t) => t.label)).toEqual(['Mañana']);
    expect(turnosPara('retiro').map((t) => t.label)).toEqual(['Mañana', 'Mediodía', 'Tarde']);
  });

  it('el servidor rechaza un pedido de domingo a la tarde', () => {
    const resultado = validarPedidoSanguchitos(pedido(DOMINGO, '18:00:00'), PRECIOS, '2026-12-20');
    expect(resultado).toMatchObject({ ok: false, error: 'Los domingos entregamos solo por la mañana.' });
  });

  it('acepta un domingo a la mañana', () => {
    expect(validarPedidoSanguchitos(pedido(DOMINGO, '09:00:00'), PRECIOS, '2026-12-20').ok).toBe(true);
  });
});
