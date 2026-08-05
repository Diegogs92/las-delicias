import { formatCurrency } from '@/lib/format';

export type SucursalTienda = 'fanzolato' | 'don_bosco';

export const SUCURSAL_LABELS: Record<SucursalTienda, string> = {
  fanzolato: 'Yerba Buena',
  don_bosco: 'Don Bosco',
};

export type TicketItem = {
  nombre: string;
  cantidad: number;
  subtotal: number;
  unidadDeVenta?: string | null;
};

export type TicketPedido = {
  id: string;
  clienteNombre?: string | null;
  createdAt?: string | null;
  modalidadEntrega?: 'takeaway' | 'delivery';
  medioPago?: 'efectivo' | 'transferencia';
  sucursal?: SucursalTienda | null;
  direccionEntrega?: string | null;
  ubicacionPin?: string | null;
  total: number;
  costoEnvio?: number;
  totalUnidades: number;
  nota?: string | null;
  fechaPedido?: string | null;
  items: TicketItem[];
};

export type TicketTextos = {
  /** Bajada debajo del nombre del comercio. */
  subtitulo: string;
  /** Leyenda al pie del ticket. */
  leyenda: string;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Impresora termica: sin escala de grises. Todo en negro puro, si no el
// dithering deja los textos lavados y las lineas punteadas entrecortadas.
//
// `break-inside: avoid` es lo que evita que una linea salga cortada al medio.
// Aunque `@page` pida `size: auto`, varios drivers termicos igual paginan; si
// una linea cae justo sobre el corte, se imprime solo su franja superior y
// queda ilegible. Sin esta regla nada lo impide.
//
// Los `p` llevan margen y line-height explicitos a proposito: antes dependian
// del default del navegador (`margin: 1em`), que cambia entre motores de
// impresion y hace que la altura de cada linea sea impredecible — justo lo
// que no queres cuando el papel se corta por altura.
const TICKET_CSS = [
  '@page{size:58mm auto;margin:3mm}',
  'body{font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.35;color:#000;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}',
  'p{margin:0 0 4px;overflow-wrap:anywhere}',
  'p,tr,table,.sep{break-inside:avoid;page-break-inside:avoid}',
  'p{orphans:2;widows:2}',
  '.center{text-align:center}',
  '.muted{font-size:11px}',
  '.sep{border-top:1px dashed #000;margin:6px 0;height:0}',
  'table{width:100%;border-collapse:collapse}',
  'td{padding:2px 0;vertical-align:top}',
  '.qty{text-align:center;width:34px}',
  '.amt{text-align:right;white-space:nowrap;width:72px}',
  '.total{font-weight:700;font-size:13px}',
].join('');

export function buildTicketHtml(pedido: TicketPedido, textos: TicketTextos): string {
  const detalleItems = pedido.items
    .map((item) => {
      const nombreCompleto = item.unidadDeVenta ? `${item.nombre} (${item.unidadDeVenta})` : item.nombre;
      return `<tr><td>${escapeHtml(nombreCompleto)}</td><td class="qty">x${item.cantidad}</td><td class="amt">${escapeHtml(
        formatCurrency(item.subtotal)
      )}</td></tr>`;
    })
    .join('');

  const fecha = new Date(pedido.createdAt || Date.now()).toLocaleString('es-AR');
  const sucursalLabel = pedido.sucursal ? SUCURSAL_LABELS[pedido.sucursal] : '-';
  const modalidadTexto = pedido.modalidadEntrega === 'delivery' ? 'Delivery' : `Retiro en ${sucursalLabel}`;
  const medioPagoTexto = pedido.medioPago === 'efectivo' ? 'Efectivo' : 'Transferencia';
  const costoEnvio = pedido.modalidadEntrega === 'delivery' ? Math.max(0, Number(pedido.costoEnvio || 0)) : 0;
  const totalFinal = Number(pedido.total || 0) + costoEnvio;

  const deliveryExtra =
    pedido.modalidadEntrega === 'delivery'
      ? `<p><strong>Direccion:</strong> ${escapeHtml(pedido.direccionEntrega || '-')}</p><p><strong>Pin:</strong> ${escapeHtml(
          pedido.ubicacionPin || '-'
        )}</p>`
      : '';

  const fechaPedidoHtml = pedido.fechaPedido
    ? `<p><strong>Fecha retiro/envio:</strong> ${escapeHtml(
        new Date(pedido.fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      )}</p>`
    : '';

  const notaHtml = pedido.nota ? `<div class="sep"></div><p><strong>Nota:</strong> ${escapeHtml(pedido.nota)}</p>` : '';
  const costoEnvioHtml = costoEnvio > 0 ? `<p><strong>Costo envio:</strong> ${escapeHtml(formatCurrency(costoEnvio))}</p>` : '';
  // El id es un UUID: en 58mm no entra y se parte ilegible. Mostramos solo los
  // ultimos 6 caracteres, que ya son unicos en la practica para este volumen.
  const idCorto = pedido.id.replace(/-/g, '').slice(-6).toUpperCase();
  const idTicket = escapeHtml(`#${idCorto}`);

  return `<!doctype html><html lang="es"><head><meta charset="utf-8" /><title>Ticket ${idTicket}</title><style>${TICKET_CSS}</style></head><body><div class="center"><div><strong>LAS DELICIAS</strong></div><div class="muted">${escapeHtml(
    textos.subtitulo
  )}</div></div><div class="sep"></div><p><strong>Pedido:</strong> ${idTicket}</p><p><strong>Fecha:</strong> ${escapeHtml(
    fecha
  )}</p><p><strong>Cliente:</strong> ${escapeHtml(
    pedido.clienteNombre || '-'
  )}</p>${fechaPedidoHtml}<p><strong>Modalidad:</strong> ${escapeHtml(
    modalidadTexto
  )}</p><p><strong>Medio de pago:</strong> ${escapeHtml(
    medioPagoTexto
  )}</p>${deliveryExtra}<div class="sep"></div><table>${detalleItems}</table><div class="sep"></div><p><strong>Total productos:</strong> ${
    pedido.totalUnidades
  }</p>${costoEnvioHtml}<p class="total"><strong>Total:</strong> ${escapeHtml(
    formatCurrency(totalFinal)
  )}</p>${notaHtml}<div class="sep"></div><p class="center">${escapeHtml(textos.leyenda)}</p></body></html>`;
}

/**
 * Imprime el ticket via iframe oculto (no window.open): evita el bloqueo de
 * popups al ejecutarse despues de los await del confirmar, y iframe.onload si
 * dispara de forma confiable tras escribir el documento.
 */
export function printTicket(pedido: TicketPedido, textos: TicketTextos): void {
  if (typeof window === 'undefined') return;

  const html = buildTicketHtml(pedido, textos);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(cleanup, 700);
      }
    }, 120);
  };

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    cleanup();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
}
