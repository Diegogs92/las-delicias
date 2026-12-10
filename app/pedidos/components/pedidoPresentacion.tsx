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

export const getEstadoBadgeClass = (estado?: string | null) => {
  const current = normalizeEstado(estado ?? '');
  switch (current) {
    case 'senado':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
    case 'en preparacion':
      return 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300';
    case 'listo para entregar':
      return 'bg-brand/10 text-brand-darker dark:bg-brand/15 dark:text-brand-tint';
    case 'entregado':
      return 'bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300';
    case 'cancelado':
      return 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300';
    default:
      return 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300';
  }
};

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
