import { formatCurrency } from '@/lib/format';

export interface ReventaEntregaPdfItem {
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  observaciones?: string;
  unidad?: 'gr' | 'kg' | 'un';
}

const buildItemsRows = (items: ReventaEntregaPdfItem[], showPrices: boolean) => {
  if (!items.length) {
    return `<tr><td colspan="${showPrices ? 5 : 3}">Sin items</td></tr>`;
  }

  return items
    .map((item) => {
      const subtotal = Number(item.cantidad) * Number(item.precioUnitario);
      const unidad = item.unidad ?? '';

      if (!showPrices) {
        return `
          <tr>
            <td class="item-nombre">${item.nombre}</td>
            <td class="col-cant item-cantidad">${item.cantidad}</td>
            <td class="col-unidad item-unidad">${unidad}</td>
          </tr>
        `;
      }
      return `
        <tr>
          <td class="item-nombre">${item.nombre}</td>
          <td class="col-cant item-cantidad">${item.cantidad}</td>
          <td class="col-unidad item-unidad">${unidad}</td>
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
        size: A4 portrait;
        margin: 12mm;
      }

      body {
        background: var(--sheet-bg);
        color: var(--primary-ink);
        font-family: 'Poppins', 'Inter', 'Segoe UI', sans-serif;
        margin: 0;
        padding: 14px 12px;
      }

      .comandas-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px 10px;
        justify-items: stretch;
        align-content: start;
        width: 100%;
      }

      .pedido {
        background: #ffffff;
        border: 1.4px solid var(--border);
        border-radius: 12px;
        box-shadow: none;
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-height: 240px;
        padding: 12px 14px;
        page-break-inside: avoid;
        break-inside: avoid;
        width: 100%;
        box-sizing: border-box;
      }

      .pedido-header {
        border-bottom: 1px solid var(--border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 8px;
      }

      .pedido-title {
        font-size: 20px;
        font-weight: 800;
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }

      .pedido-meta {
        text-align: right;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: var(--accent-warm);
      }

      .info-table {
        border-collapse: collapse;
        width: 100%;
      }

      .info-table td {
        border-top: 1px solid var(--muted-line);
        padding: 6px 0;
        vertical-align: top;
      }

      .info-table tbody tr:first-child td {
        border-top: none;
      }

      .info-table td.label {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.28em;
        text-transform: uppercase;
        width: 45%;
        color: var(--accent-warm);
      }

      .info-table td.value {
        font-size: 14px;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--primary-dark);
        letter-spacing: 0.08em;
      }

      .detalle-title {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.3em;
        text-transform: uppercase;
        color: var(--accent-warm);
        margin: 4px 0 2px;
      }

      .observaciones {
        display: flex;
        gap: 6px;
        font-size: 12px;
        margin: 6px 0 2px;
      }

      .observaciones .label {
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.15em;
      }

      .detalle-table {
        border-collapse: collapse;
        table-layout: fixed;
        width: 100%;
      }

      .detalle-table th,
      .detalle-table td {
        border-top: 1px solid var(--border);
        padding: 6px 0;
        font-size: 13px;
      }

      .detalle-table th {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.2em;
        color: var(--accent-warm);
        text-align: left;
      }

      .detalle-table th.col-unidad,
      .detalle-table td.col-unidad {
        width: 10%;
        text-align: left;
      }

      .detalle-table th.col-cant,
      .detalle-table td.col-cant {
        width: 12%;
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
        font-size: 14px;
        font-weight: 800;
        border-top: 1px solid var(--border);
        padding-top: 8px;
      }

      .pagado-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.2em;
        margin-top: 6px;
      }

      .pagado-dots {
        flex: 1;
        border-bottom: 1.5px dotted var(--border);
        height: 10px;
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
  includeSaldo?: boolean;
  showPrices?: boolean;
  showTotal?: boolean;
  observaciones?: string;
  items: ReventaEntregaPdfItem[];
}) => {
  const showPrices = params.showPrices ?? true;
  const showTotal = params.showTotal ?? showPrices;
  const includeSaldo = params.includeSaldo ?? false;
  const saldoAnterior = params.saldoAnterior ?? 0;
  const itemsRows = buildItemsRows(params.items, showPrices);
  const totalPedido = params.items.reduce(
    (acc, item) => acc + Number(item.cantidad) * Number(item.precioUnitario),
    0
  );
  const totalCobrar = totalPedido - saldoAnterior;
  const pedidoLabel = params.pedidoReventa
    ? `Pedido R${params.pedidoReventa}`
    : params.pedidoId
      ? `Pedido ${params.pedidoId.slice(0, 6).toUpperCase()}`
      : 'Pedido';
  const fechaLabel = params.fecha
    ? params.fecha.split('-').reverse().join('/')
    : '';

  const saldoLabel = saldoAnterior > 0 ? 'Saldo a favor' : 'Deuda anterior';
  const saldoValue = `${saldoAnterior > 0 ? '-' : ''}${formatCurrency(Math.abs(saldoAnterior))}`;
  const saldoSection = includeSaldo
    ? `
      <table class="info-table">
        <tbody>
          <tr>
            <td class="label">${saldoLabel}:</td>
            <td class="value">${saldoValue}</td>
          </tr>
          <tr>
            <td class="label">Total a cobrar:</td>
            <td class="value">${formatCurrency(totalCobrar)}</td>
          </tr>
        </tbody>
      </table>
    `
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
        <span class="label">Observaciones:</span>
        <span class="value">${observaciones}</span>
      </div>
    `
    : '';
  const totalRow = showTotal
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
        <div>
          <div class="pedido-title">${pedidoLabel}</div>
          <div class="pedido-meta">Cliente: ${params.clienteNombre}</div>
        </div>
        <div class="pedido-meta">Fecha: ${fechaLabel}</div>
      </header>
      ${saldoSection}
      ${observacionesSection}
      <div class="detalle-title">Detalle del pedido</div>
      <table class="detalle-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th class="col-cant">Cant.</th>
            <th class="col-unidad">Unidad</th>
            ${showPrices ? '<th class="col-precio">Precio</th>' : ''}
            ${showPrices ? '<th class="col-subtotal">Subtotal</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>
      ${totalRow}
    </section>
  `;
};

export const buildReventaEntregaPdfHtml = (params: {
  pedidoId?: string | null;
  pedidoReventa?: number | null;
  fecha: string;
  clienteNombre: string;
  saldoAnterior?: number;
  includeSaldo?: boolean;
  showPrices?: boolean;
  showTotal?: boolean;
  observaciones?: string;
  items: ReventaEntregaPdfItem[];
}) => {
  const section = buildEntregaSection(params);
  return wrapHtml(section + section);
};
