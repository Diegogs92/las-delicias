import { formatCurrency } from '@/lib/format';

export interface ReventaEntregaPdfItem {
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  observaciones?: string;
  unidad?: 'gr' | 'kg' | 'un' | 'paq' | 'pr';
}

const buildItemsRows = (items: ReventaEntregaPdfItem[], showPrices: boolean) => {
  if (!items.length) {
    return `<tr><td colspan="${showPrices ? 4 : 2}">Sin items</td></tr>`;
  }

  return items
    .map((item) => {
      const subtotal = Number(item.cantidad) * Number(item.precioUnitario);
      const unidad =
        item.unidad === 'paq'
          ? 'paq'
          : item.unidad === 'pr'
            ? 'pr.'
            : item.unidad ?? '';
      const cantidadLabel = unidad ? `${item.cantidad} ${unidad}` : `${item.cantidad}`;

      if (!showPrices) {
        return `
          <tr>
            <td class="item-nombre">${item.nombre}</td>
            <td class="col-cant item-cantidad">${cantidadLabel}</td>
          </tr>
        `;
      }
      return `
        <tr>
          <td class="item-nombre">${item.nombre}</td>
          <td class="col-cant item-cantidad">${cantidadLabel}</td>
          <td class="col-precio item-precio">${formatCurrency(item.precioUnitario)}</td>
          <td class="col-subtotal item-precio">${formatCurrency(subtotal)}</td>
        </tr>
      `;
    })
    .join('');
};

const wrapHtml = (bodyContent: string) => `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Entrega Reventa</title>
    <style>
      :root {
        color-scheme: only light;
        --primary-dark: #0f0f0f;
        --primary-ink: #111111;
        --accent-warm: #000000;
        --muted-line: #2b2b2b;
        --sheet-bg: #ffffff;
        --soft-bg: #ffffff;
        --border: #1a1a1a;
      }

      @page {
        size: 80mm auto;
        margin: 2mm;
      }

      * {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }

      body {
        background: var(--sheet-bg);
        color: var(--primary-ink);
        font-family: 'Poppins', 'Inter', 'Segoe UI', sans-serif;
        font-size: 13px;
        font-weight: 700;
        text-transform: uppercase;
        margin: 0;
        padding: 2mm 2mm;
      }

      .comandas-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 4px;
        justify-items: stretch;
        align-content: start;
        width: 100%;
      }

      .pedido {
        background: #ffffff;
        border: none;
        border-radius: 0;
        box-shadow: none;
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-height: 0;
        padding: 6px 6px;
        page-break-inside: avoid;
        break-inside: avoid;
        width: 100%;
        box-sizing: border-box;
      }

      .pedido-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 2px;
      }

      .cliente-title {
        font-size: 18px;
        font-weight: 900;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }

      .pedido-meta-row {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
      }

      .pedido-code {
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.2em;
        text-transform: uppercase;
      }

      .pedido-meta {
        text-align: right;
        font-size: 18px;
        font-weight: 900;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--accent-warm);
      }

      /* Resumen de cuenta */
      .cuenta {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-top: 6px;
      }

      .cuenta-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
      }

      .cuenta-row .label {
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--accent-warm);
      }

      .cuenta-row .value {
        font-weight: 800;
        letter-spacing: 0.04em;
        white-space: nowrap;
      }

      .cuenta-row.muted {
        font-size: 11px;
      }

      .cuenta-row.muted .label {
        font-size: 10px;
        letter-spacing: 0.18em;
      }

      /* TOTAL A COBRAR: enmarcado por líneas de puntos, sin recuadro.
         Resalta por escala tipográfica, no por cajas. */
      .cobrar {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        border-top: 1.5px dotted var(--border);
        border-bottom: 1.5px dotted var(--border);
        padding: 7px 0;
        margin: 5px 0 1px;
      }

      .cobrar .label {
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.18em;
        text-transform: uppercase;
      }

      .cobrar .value {
        font-size: 24px;
        font-weight: 900;
        white-space: nowrap;
        line-height: 1;
      }

      /* Saldo pendiente: destaca por peso y tamaño, sin recuadro */
      .cuenta-row.saldo {
        font-size: 13px;
      }

      .cuenta-row.saldo .label {
        letter-spacing: 0.14em;
      }

      .cuenta-row.saldo .value {
        font-size: 15px;
        font-weight: 900;
      }

      .detalle-title {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.22em;
        text-transform: uppercase;
        color: var(--accent-warm);
        margin: 2px 0 2px;
      }

      .observaciones {
        display: flex;
        gap: 6px;
        font-size: 11px;
        font-weight: 700;
        margin: 4px 0 2px;
      }

      .detalle-table {
        border-collapse: collapse;
        table-layout: fixed;
        width: 100%;
      }

      .detalle-table th,
      .detalle-table td {
        border-top: 1.5px dotted var(--border);
        padding: 5px 0;
        font-size: 12px;
      }

      .detalle-table tbody tr:first-child td {
        border-top: none;
      }

      .detalle-table th {
        display: none;
      }

      .detalle-table th.col-cant,
      .detalle-table td.col-cant {
        width: 20%;
        text-align: right;
      }

      .detalle-table th.col-precio,
      .detalle-table td.col-precio {
        width: 18%;
        text-align: right;
      }

      .detalle-table th.col-subtotal,
      .detalle-table td.col-subtotal {
        width: 20%;
        text-align: right;
      }

      .item-cantidad,
      .item-precio {
        text-align: right;
        white-space: nowrap;
        font-weight: 700;
      }

      .item-observaciones {
        font-size: 10px;
        font-weight: 500;
        color: var(--accent-warm);
        font-style: italic;
        letter-spacing: 0.02em;
      }

      .item-unidad {
        font-weight: 700;
        text-transform: lowercase;
      }

      .total-row {
        display: flex;
        justify-content: space-between;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        border-top: 1.5px dotted var(--border);
        padding-top: 6px;
        margin-top: 2px;
      }
    </style>
  </head>
  <body>
    <div class="comandas-grid">
      ${bodyContent}
    </div>
  </body>
</html>
`;

const buildEntregaSection = (params: {
  pedidoId?: string | null;
  pedidoReventa?: number | null;
  fecha: string;
  clienteNombre: string;
  saldoAnterior?: number;
  montoPagado?: number;
  includePago?: boolean;
  includeSaldo?: boolean;
  showPrices?: boolean;
  showTotal?: boolean;
  observaciones?: string;
  items: ReventaEntregaPdfItem[];
}) => {
  const showPrices = params.showPrices ?? true;
  const showTotal = params.showTotal ?? showPrices;
  const includeSaldo = params.includeSaldo ?? false;
  const includePago = params.includePago ?? false;
  const saldoAnterior = params.saldoAnterior ?? 0;
  const montoPagado = params.montoPagado ?? 0;
  const itemsRows = buildItemsRows(params.items, showPrices);
  const totalPedido = params.items.reduce(
    (acc, item) => acc + Number(item.cantidad) * Number(item.precioUnitario),
    0
  );
  const totalCobrar = totalPedido - saldoAnterior;
  // Saldo que queda luego del pago: positivo => el cliente queda debiendo,
  // negativo => queda saldo a favor.
  const saldoRestante = totalCobrar - montoPagado;
  const pedidoLabel = params.pedidoReventa ? `R${params.pedidoReventa}` : '';
  const fechaLabel = (() => {
    if (!params.fecha) return '';
    const date = new Date(`${params.fecha}T00:00:00`);
    if (Number.isNaN(date.getTime())) return params.fecha;
    const dayLabel = date
      .toLocaleDateString('es-AR', { weekday: 'short' })
      .replace('.', '')
      .toUpperCase();
    const dateLabel = date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
    });
    return `${dayLabel} ${dateLabel}`;
  })();

  // saldoAnterior > 0 => crédito a favor (resta); < 0 => deuda previa (suma).
  const hayMovimientoCuenta = Math.abs(saldoAnterior) > 0.0001;
  const saldoLabel = saldoAnterior > 0 ? 'Saldo a favor' : 'Deuda anterior';
  const saldoValue =
    saldoAnterior > 0
      ? `- ${formatCurrency(saldoAnterior)}`
      : `+ ${formatCurrency(Math.abs(saldoAnterior))}`;
  const restanteLabel =
    saldoRestante > 0 ? 'Saldo pendiente' : saldoRestante < 0 ? 'Saldo a favor' : 'Saldo';
  const restanteValue = `${saldoRestante < 0 ? '-' : ''}${formatCurrency(Math.abs(saldoRestante))}`;

  // Resumen de cuenta (solo entregas): subtotal -> deuda -> TOTAL A COBRAR -> paga -> saldo.
  const subtotalRow =
    includeSaldo && hayMovimientoCuenta
      ? `<div class="cuenta-row muted"><span class="label">Subtotal pedido</span><span class="value">${formatCurrency(totalPedido)}</span></div>`
      : '';
  const deudaRow =
    includeSaldo && hayMovimientoCuenta
      ? `<div class="cuenta-row muted"><span class="label">${saldoLabel}</span><span class="value">${saldoValue}</span></div>`
      : '';
  const cobrarBlock = includeSaldo
    ? `<div class="cobrar"><span class="label">Total a cobrar</span><span class="value">${formatCurrency(totalCobrar)}</span></div>`
    : '';
  const pagaRow =
    includeSaldo && includePago
      ? `<div class="cuenta-row"><span class="label">Paga</span><span class="value">${formatCurrency(montoPagado)}</span></div>`
      : '';
  const saldoRestanteRow =
    includeSaldo && includePago
      ? `<div class="cuenta-row${saldoRestante > 0.0001 ? ' saldo' : ''}"><span class="label">${restanteLabel}</span><span class="value">${restanteValue}</span></div>`
      : '';
  const saldoSection = includeSaldo
    ? `<div class="cuenta">${subtotalRow}${deudaRow}${cobrarBlock}${pagaRow}${saldoRestanteRow}</div>`
    : '';
  const observaciones =
    params.observaciones?.trim() ||
    Array.from(
      new Set(
        params.items
          .map((item) => item.observaciones?.trim())
          .filter((value): value is string => Boolean(value))
      )
    ).join(' | ');
  const observacionesSection = observaciones
    ? `
      <div class="observaciones">
        <span class="value">${observaciones}</span>
      </div>
    `
    : '';
  // Total simple al pie: solo cuando no hay resumen de cuenta (ej. salón / prearmado).
  const totalRow =
    !includeSaldo && showTotal
      ? `
      <div class="total-row">
        <span>Total</span>
        <span>${formatCurrency(totalPedido)}</span>
      </div>
    `
      : '';

  return `
    <section class="pedido">
      <header class="pedido-header">
        <div class="cliente-title">${params.clienteNombre}</div>
        <div class="pedido-meta-row">
          ${pedidoLabel ? `<div class="pedido-code">${pedidoLabel}</div>` : ''}
          <div class="pedido-meta">${fechaLabel}</div>
        </div>
      </header>
      <table class="detalle-table">
        <tbody>
          ${itemsRows}
        </tbody>
      </table>
      ${totalRow}
      ${saldoSection}
      ${observacionesSection}
    </section>
  `;
};

export const buildReventaEntregaPdfHtml = (params: {
  pedidoId?: string | null;
  pedidoReventa?: number | null;
  fecha: string;
  clienteNombre: string;
  saldoAnterior?: number;
  montoPagado?: number;
  includePago?: boolean;
  includeSaldo?: boolean;
  showPrices?: boolean;
  showTotal?: boolean;
  observaciones?: string;
  items: ReventaEntregaPdfItem[];
}) => {
  const section = buildEntregaSection(params);
  return wrapHtml(section);
};
