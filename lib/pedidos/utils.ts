import type { Pedido } from '@/types/database';
import { formatCurrency } from '@/lib/format';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

export function normalizeEstado(estado?: string): string {
  if (!estado) return '';
  return estado
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const stripLeadingZeros = (value: string) => {
  const trimmed = value.replace(/^0+/, '');
  return trimmed.length > 0 ? trimmed : '0';
};

export const formatCodigoDisplay = (codigo?: string | null, fallback?: string) => {
  if (!codigo) return fallback ?? 'Sin código';
  const digits = codigo.replace(/\D/g, '');
  if (!digits) return fallback ?? 'Sin código';
  return stripLeadingZeros(digits);
};

export function buildPedidoWhatsAppMessage(pedido: Pedido): string | null {
  const estadoNormalizado = normalizeEstado(pedido.estado_pedido);

  // Solo generar mensaje para pedidos válidos
  if (!['pendiente de cocina', 'en preparacion', 'listo para entregar', 'entregado'].includes(estadoNormalizado)) {
    return null;
  }

  const clienteNombre = pedido.cliente?.apellido_nombre?.trim() || 'cliente';
  const total = Number(pedido.precio_total ?? 0);
  const sena = Number(pedido.sena ?? 0);
  const saldo = Math.max(total - sena, 0);
  const isNavidad2025 =
    pedido.fecha_retiro === '2025-12-23' || pedido.fecha_retiro === '2025-12-24';
  const isFinAnio2025 =
    pedido.fecha_retiro === '2025-12-30' || pedido.fecha_retiro === '2025-12-31';
  
  const formatDate = (dateString?: string | null) => {
    if (!dateString) return null;
    return new Date(`${dateString}T00:00:00`).toLocaleDateString('es-AR');
  };

  const formatTime = (timeString?: string | null) => {
    if (!timeString) return null;
    const display = formatHoraRetiroDisplay(timeString);
    if (!display) return null;
    if (display === 'Mañana' || display === 'Tarde') {
      return `turno ${display.toLowerCase()}`;
    }
    return `a las ${display}`;
  };

  const pagoCompletoMensaje = isNavidad2025
    ? '*Importante: para retiros del 23 y 24/12 el pedido debe estar completamente pagado hasta el 20/12.*'
    : isFinAnio2025
      ? '*Importante: para retiros del 30 y 31/12 el pedido debe estar completamente pagado hasta el 28/12.*'
      : null;

  const mensajeParts = [
    `Hola ${clienteNombre}, te recordamos tu pedido en Las Delicias.`,
    pedido.codigo ? `Código: ${formatCodigoDisplay(pedido.codigo)}.` : null,
    pedido.fecha_retiro
      ? `Retiro: ${formatDate(pedido.fecha_retiro)}${
          pedido.hora_retiro ? ` ${formatTime(pedido.hora_retiro)}` : ''
        }.`
      : null,
    `Total: ${formatCurrency(total)}.`,
    sena > 0 ? `Seña registrada por ${formatCurrency(sena)}.` : null,
    saldo > 0 ? `Saldo pendiente: ${formatCurrency(saldo)}.` : null,
    pagoCompletoMensaje,
  ];

  return mensajeParts.filter(Boolean).join(' ');
}
