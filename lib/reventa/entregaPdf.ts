import { formatCurrency } from '@/lib/format';

export interface ReventaEntregaPdfItem {
  nombre: string;
  cantidad: number;
  precioUnitario: number;
}

const buildItemsRows = (items: ReventaEntregaPdfItem[]) => {
  if (!items.length) {
    return '<tr><td colspan="4">Sin items</td></tr>';
  }

  return items
    .map((item) => {
      const subtotal = Number(item.cantidad) * Number(item.precioUnitario);
      return `
        <tr>
          <td class="item-nombre">${item.nombre}</td>
          <td class="item-cantidad">${item.cantidad}</td>
          <td class="item-precio">${formatCurrency(item.precioUnitario)}</td>
          <td class="item-precio">${formatCurrency(subtotal)}</td>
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

      .detalle-table {
        border-collapse: collapse;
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

      .item-cantidad,
      .item-precio {
        text-align: right;
        white-space: nowrap;
        font-weight: 700;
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
  clienteNombre: string;
  saldoAnterior: number;
  totalPedido: number;
  items: ReventaEntregaPdfItem[];
}) => {
  const totalPagar = Number(params.totalPedido) + Number(params.saldoAnterior);
  const itemsRows = buildItemsRows(params.items);

  return `
    <section class="pedido">
      <header class="pedido-header">
        <span class="pedido-title">Entrega reventa</span>
      </header>
      <table class="info-table">
        <tbody>
          <tr>
            <td class="label">Cliente:</td>
            <td class="value">${params.clienteNombre}</td>
          </tr>
          <tr>
            <td class="label">Saldo anterior:</td>
            <td class="value">${formatCurrency(params.saldoAnterior)}</td>
          </tr>
          <tr>
            <td class="label">Pedido de hoy:</td>
            <td class="value">${formatCurrency(params.totalPedido)}</td>
          </tr>
        </tbody>
      </table>
      <div class="detalle-title">Pedido de hoy</div>
      <table class="detalle-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th class="item-cantidad">Cant.</th>
            <th class="item-precio">Precio</th>
            <th class="item-precio">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>
      <div class="total-row">
        <span>Total a pagar</span>
        <span>${formatCurrency(totalPagar)}</span>
      </div>
      <div class="pagado-row">
        <span>Pagado</span>
        <span class="pagado-dots"></span>
      </div>
    </section>
  `;
};

export const buildReventaEntregaPdfHtml = (params: {
  clienteNombre: string;
  saldoAnterior: number;
  totalPedido: number;
  items: ReventaEntregaPdfItem[];
}) => {
  const section = buildEntregaSection(params);
  return wrapHtml(section + section);
};
