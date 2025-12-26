/**
 * Funciones de cálculo para el sistema de Reventa
 */

import type { ReventaProducto } from '@/types/database';

/**
 * Parsea una cantidad que puede ser número o string vacío
 */
export function parseCantidad(cantidad: number | ''): number {
  if (cantidad === '') return 0;
  const num = Number(cantidad);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Calcula el total de un pedido basado en items y productos
 */
export function calcularTotalPedido(
  items: Array<{ producto_id: string; cantidad: number | '' }>,
  productos: ReventaProducto[]
): number {
  return items.reduce((acc, item) => {
    const prod = productos.find((p) => p.id === item.producto_id);
    if (!prod) return acc;
    const precio = Number(prod.precio ?? 0);
    return acc + precio * parseCantidad(item.cantidad);
  }, 0);
}

/**
 * Calcula el saldo de un cliente basado en ajustes de pago
 */
export function calcularSaldoCliente(
  clienteId: string,
  pagosAjustes: Array<{ cliente_id: string; monto: number }>
): number {
  return pagosAjustes
    .filter((p) => p.cliente_id === clienteId)
    .reduce((acc, p) => acc + Number(p.monto ?? 0), 0);
}

/**
 * Calcula el total esperado de pago para una entrega
 * (total del pedido - saldo a favor del cliente)
 */
export function calcularTotalEsperado(
  totalPedido: number,
  saldoCliente: number
): number {
  return totalPedido - saldoCliente;
}

/**
 * Calcula la diferencia de pago y determina el estado
 */
export function calcularDiferenciaPago(
  montoPagado: number,
  totalEsperado: number
): {
  diferencia: number;
  estado: 'completo' | 'a_favor' | 'falta';
} {
  const diferencia = montoPagado - totalEsperado;

  if (Math.abs(diferencia) < 0.01) {
    return { diferencia: 0, estado: 'completo' };
  }

  if (diferencia > 0) {
    return { diferencia, estado: 'a_favor' };
  }

  return { diferencia, estado: 'falta' };
}

/**
 * Calcula el total a rendir de un cadete para una fecha específica
 */
export function calcularTotalRendirCadete(
  entregas: Array<{ total: number }>,
  egresos: Array<{ monto: number }>
): number {
  const totalEntregas = entregas.reduce((acc, e) => acc + e.total, 0);
  const totalEgresos = egresos.reduce((acc, e) => acc + e.monto, 0);
  return totalEntregas - totalEgresos;
}

/**
 * Calcula egresos por tipo de concepto
 */
export function calcularEgresosPorConcepto(
  egresos: Array<{ concepto: string; monto: number }>
): {
  insumosCasaCentral: number;
  insumosReventa: number;
  otrosEgresos: number;
} {
  return egresos.reduce(
    (acc, egreso) => {
      const monto = Number(egreso.monto ?? 0);
      switch (egreso.concepto) {
        case 'Insumos Casa Central':
          acc.insumosCasaCentral += monto;
          break;
        case 'Insumos Reventa':
        case 'Insumos Cantina':
          acc.insumosReventa += monto;
          break;
        case 'Otros egresos':
          acc.otrosEgresos += monto;
          break;
      }
      return acc;
    },
    { insumosCasaCentral: 0, insumosReventa: 0, otrosEgresos: 0 }
  );
}

/**
 * Determina el estado del saldo de un cliente
 */
export function getEstadoSaldo(
  saldo: number
): 'al_dia' | 'a_favor' | 'deuda' {
  if (Math.abs(saldo) < 0.01) return 'al_dia';
  return saldo > 0 ? 'a_favor' : 'deuda';
}

/**
 * Formatea un saldo para mostrar con texto descriptivo
 */
export function formatearSaldo(saldo: number): string {
  const estado = getEstadoSaldo(saldo);
  if (estado === 'al_dia') return 'Al día';

  const monto = Math.abs(saldo);
  if (estado === 'a_favor') return `A favor: $${monto.toFixed(2)}`;
  return `Deuda: $${monto.toFixed(2)}`;
}

/**
 * Verifica si un monto es válido
 */
export function esMontoValido(monto: string | number): boolean {
  const num = Number(monto);
  return Number.isFinite(num) && num > 0;
}

/**
 * Determina si un cliente debe ser bloqueado por deuda
 * (para usar como sugerencia, el bloqueo es manual)
 */
export function debeBloquearPorDeuda(
  saldo: number,
  umbralDeuda: number = 0
): boolean {
  return saldo < -umbralDeuda;
}
