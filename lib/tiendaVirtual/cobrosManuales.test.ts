import { describe, expect, it } from 'vitest';
import {
  combinarConPedidosManuales,
  filtrarCobros,
  ordenDesdePedidoManual,
  armarRecordatorioPago,
  situacionCobro,
  type OrdenCobro,
  type PedidoManualCobro,
} from './cobrosSanguchitos';

const pedidoManual = (extra: Partial<PedidoManualCobro> = {}): PedidoManualCobro => ({
  id: 'uuid-manual-1',
  codigo: 'A123',
  precio_total: 50000,
  sena: 20000,
  estado_pago: 'Señado',
  saldo_restante_pagado: false,
  fecha_retiro: '2026-12-24',
  hora_retiro: '09:00:00',
  modalidad_entrega: 'retiro',
  cliente: { apellido_nombre: 'Gomez Ana', telefono: '3815551234' },
  ...extra,
});

const ordenTienda = (extra: Partial<OrdenCobro> = {}): OrdenCobro => ({
  id: 'ped-1',
  tipo: 'sanguchitos',
  clienteNombre: 'Tienda',
  total: 10000,
  modoPago: 'total',
  montoSena: 10000,
  estado: 'confirmada',
  pedidoRealId: 'uuid-tienda-1',
  ...extra,
});

describe('ordenDesdePedidoManual', () => {
  it('arma la orden y el pago del pedido cargado a mano', () => {
    const { orden, pago } = ordenDesdePedidoManual(pedidoManual());
    expect(orden).toMatchObject({
      id: 'uuid-manual-1',
      codigo: 'A123',
      tipo: 'sanguchitos',
      estado: 'confirmada',
      pedidoRealId: 'uuid-manual-1',
      clienteNombre: 'Gomez Ana',
      clienteTelefono: '3815551234',
      fechaRetiro: '2026-12-24',
      modalidadEntrega: 'takeaway',
    });
    expect(pago).toEqual({
      id: 'uuid-manual-1',
      precioTotal: 50000,
      sena: 20000,
      estadoPago: 'Señado',
      saldoRestantePagado: false,
    });
  });

  it('calcula el saldo con lo cobrado en el pedido', () => {
    const { orden, pago } = ordenDesdePedidoManual(pedidoManual());
    expect(situacionCobro(orden, pago)).toMatchObject({ estado: 'aprobado', total: 50000, pagado: 20000, saldo: 30000 });
  });

  it('pagado totalmente no debe nada', () => {
    const { orden, pago } = ordenDesdePedidoManual(pedidoManual({ estado_pago: 'Pagado totalmente' }));
    expect(situacionCobro(orden, pago)).toMatchObject({ estado: 'saldo_pagado', saldo: 0, motivo: null });
  });

  it('envío se marca como delivery', () => {
    const { orden } = ordenDesdePedidoManual(pedidoManual({ modalidad_entrega: 'envio' }));
    expect(orden.modalidadEntrega).toBe('delivery');
  });
});

describe('combinarConPedidosManuales', () => {
  it('suma los pedidos manuales y no duplica los que vienen de la tienda', () => {
    const tienda = [ordenTienda()];
    const manuales = [pedidoManual(), pedidoManual({ id: 'uuid-tienda-1', codigo: 'T1' })];
    const { ordenes, pagos } = combinarConPedidosManuales(tienda, new Map(), manuales);
    expect(ordenes.map((o) => o.id)).toEqual(['ped-1', 'uuid-manual-1']);
    expect(pagos.get('uuid-manual-1')?.sena).toBe(20000);
    // El pedido real de la tienda también aporta su pago.
    expect(pagos.get('uuid-tienda-1')?.precioTotal).toBe(50000);
  });

  it('los manuales aparecen en "Deben plata"', () => {
    const { ordenes, pagos } = combinarConPedidosManuales([], new Map(), [pedidoManual()]);
    const filas = filtrarCobros(ordenes, pagos, { filtro: 'pendientes' });
    expect(filas).toHaveLength(1);
    expect(filas[0].situacion.saldo).toBe(30000);
  });
});

describe('recordatorio de un pedido manual', () => {
  it('usa el código del pedido', () => {
    const { orden, pago } = ordenDesdePedidoManual(pedidoManual());
    const mensaje = armarRecordatorioPago(orden, situacionCobro(orden, pago), { alias: null });
    expect(mensaje).toContain('#A123');
    expect(mensaje).toContain('$30.000');
  });
});
