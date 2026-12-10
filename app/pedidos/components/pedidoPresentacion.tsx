import type { Pedido } from '@/types/database';
import { CheckCheck, ChefHat, DollarSign, PackageCheck, Tag, XCircle } from 'lucide-react';
import { normalizeEstado, formatCodigoDisplay } from '@/lib/pedidos/utils';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatCurrency } from '@/lib/format';

/** Helpers de presentación compartidos por la pantalla de Sanguchitos y su tarjeta de pedido. */

export const ESTADO_LABELS: Record<string, string> = {
  senado: 'Señado',
  'en preparacion': 'En preparación',
  'listo para entregar': 'Listo para entregar',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
export const SIN_ESTADO_KEY = 'sin-estado';
const FALLBACK_ESTADO_LABEL = 'Sin estado';

export const formatEstadoLabel = (normalized: string, raw?: string | null) => {
  if (ESTADO_LABELS[normalized]) {
    return ESTADO_LABELS[normalized];
  }

  if (normalized === SIN_ESTADO_KEY) {
    return FALLBACK_ESTADO_LABEL;
  }

  if (raw && raw.trim().length > 0) {
    return raw;
  }

  if (!normalized) {
    return FALLBACK_ESTADO_LABEL;
  }

  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

export const getEstadoIcon = (estado?: string | null) => {
  const current = normalizeEstado(estado ?? '');
  const iconClass = "w-4 h-4 inline-block mr-1";

  switch (current) {
    case 'senado':
      return <DollarSign className={iconClass} />;
    case 'en preparacion':
      return <ChefHat className={iconClass} />;
    case 'listo para entregar':
      return <PackageCheck className={iconClass} />;
    case 'entregado':
      return <CheckCheck className={iconClass} />;
    case 'cancelado':
      return <XCircle className={iconClass} />;
    default:
      return <Tag className={iconClass} />;
  }
};

/**
 * Insignias de estado: fondo pastel con texto oscuro (AA). Los colores viven
 * en globals.css (`--badge-*`) y ya resuelven el modo oscuro.
 */
export const BADGE_PASTEL = {
  neutral: 'bg-(--badge-neutral-bg) text-(--badge-neutral-fg)',
  amber: 'bg-(--badge-amber-bg) text-(--badge-amber-fg)',
  orange: 'bg-(--badge-orange-bg) text-(--badge-orange-fg)',
  sky: 'bg-(--badge-sky-bg) text-(--badge-sky-fg)',
  green: 'bg-(--badge-green-bg) text-(--badge-green-fg)',
  red: 'bg-(--badge-red-bg) text-(--badge-red-fg)',
} as const;

export const getEstadoBadgeClass = (estado?: string | null) => {
  const current = normalizeEstado(estado ?? '');
  switch (current) {
    case 'senado':
      return BADGE_PASTEL.amber;
    case 'en preparacion':
      return BADGE_PASTEL.sky;
    case 'listo para entregar':
      return BADGE_PASTEL.orange;
    case 'entregado':
      return BADGE_PASTEL.green;
    case 'cancelado':
      return BADGE_PASTEL.red;
    default:
      return BADGE_PASTEL.neutral;
  }
};

/** Estado de pago: verde si está pagado, ámbar si solo está señado. */
export const getEstadoPagoBadgeClass = (estadoPago?: string | null) =>
  estadoPago === 'Pagado totalmente' ? BADGE_PASTEL.green : BADGE_PASTEL.amber;

export const formatDate = (dateString?: string | null) => {
  if (!dateString) return 'Sin fecha';
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return date.toLocaleDateString('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });
};

export const formatTime = (timeString?: string | null) => {
  const label = formatHoraRetiroDisplay(timeString);
  return label || 'Sin turno';
};

const codigoFallback = (pedido: Pedido) => `#${pedido.id.slice(0, 4).toUpperCase()}`;

export const getCodigoDisplay = (pedido: Pedido, fallback?: string) =>
  formatCodigoDisplay(pedido.codigo, fallback ?? codigoFallback(pedido));

export const generarMensajeWhatsApp = (pedido: Pedido) => {
  const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
  const fechaRetiro = pedido.fecha_retiro
    ? new Date(`${pedido.fecha_retiro}T00:00:00`).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    : 'fecha a confirmar';
  const horaRetiroDisplay = formatHoraRetiroDisplay(pedido.hora_retiro);
  const horaRetiroMensaje = pedido.hora_retiro
    ? horaRetiroDisplay && (horaRetiroDisplay === 'Mañana' || horaRetiroDisplay === 'Tarde')
      ? `en el turno ${horaRetiroDisplay.toLowerCase()}`
      : `a las ${horaRetiroDisplay}`
    : 'en un horario a confirmar';
  const sena = Number(pedido.sena ?? 0);
  const total = Number(pedido.precio_total ?? 0);
  const saldo = Math.max(0, total - sena);
  const isNavidad2025 =
    pedido.fecha_retiro === '2025-12-23' || pedido.fecha_retiro === '2025-12-24';

  let mensajePago = '';
  if (saldo === 0) {
    mensajePago = 'Tu pedido ya se encuentra pagado.';
  } else {
    mensajePago = `Te recordamos que ya pagaste ${formatCurrency(sena)}, y te queda por pagar ${formatCurrency(saldo)}.`;
  }

  const navidadAviso = isNavidad2025
    ? '*Importante: para retiros del 23 y 24/12 el pedido debe estar completamente pagado hasta el 20/12.*'
    : '';

  const mensaje = `Hola ${nombreCliente}, te escribimos de Las Delicias! Tu pedido estará listo el ${fechaRetiro}, ${horaRetiroMensaje}. ${mensajePago} ${navidadAviso} Te esperamos!`;

  // Se devuelve CRUDO: la codificación la hace `WhatsappButton`.
  return mensaje;
};
