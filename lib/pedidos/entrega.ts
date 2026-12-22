import { normalizeEstado } from './utils';

/**
 * ¿Se puede entregar el pedido ya? Se entrega directo desde cualquier estado
 * abierto (pendiente de cocina, en preparación o listo): no hace falta que
 * pase por "Listo para entregar" ni por la lista de espera. Solo frena que no
 * esté pagado por completo, o que ya esté cerrado.
 */
export type EstadoEntrega =
  | { ok: true }
  | { ok: false; motivo: 'pago' | 'entregado' | 'cancelado' };

const CANCELADOS = new Set(['cancelado', 'anulado']);

export function estadoEntrega(pedido: {
  estado_pedido?: string | null;
  estado_pago?: string | null;
}): EstadoEntrega {
  const estado = normalizeEstado(pedido.estado_pedido ?? undefined);
  if (estado === 'entregado') return { ok: false, motivo: 'entregado' };
  if (CANCELADOS.has(estado)) return { ok: false, motivo: 'cancelado' };
  if (pedido.estado_pago !== 'Pagado totalmente') return { ok: false, motivo: 'pago' };
  return { ok: true };
}

export const MENSAJE_NO_ENTREGABLE: Record<Exclude<EstadoEntrega, { ok: true }>['motivo'], string> = {
  pago: 'Primero tenés que completar el pago del pedido. Usá el botón "Completar pago".',
  entregado: 'Este pedido ya fue entregado.',
  cancelado: 'Este pedido está cancelado.',
};
