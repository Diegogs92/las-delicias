import type { Pedido, Sandwich } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';

const describeSandwichForDisplay = (sandwich: Sandwich) => {
  const cantidad = Number(sandwich.cantidad ?? 0);
  const descriptorParts = [
    sandwich.variedad ?? 'Sandwich',
    sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' ? `Pan: ${sandwich.tipo_pan}` : '',
  ].filter(Boolean);

  if (descriptorParts.length === 0) {
    return '';
  }

  const descripcion = descriptorParts.join(' - ');
  return `${cantidad} x ${descripcion}`.trim();
};

const MAX_VARIEDADES = 18;

const buildVariedadRows = (sandwiches: Sandwich[] = []) => {
  const entries = (Array.isArray(sandwiches) ? sandwiches : [])
    .map((sandwich) => describeSandwichForDisplay(sandwich))
    .filter((value): value is string => Boolean(value));

  if (entries.length === 0) {
    return ['Sin variedades registradas'];
  }

  const limited = entries.slice(0, MAX_VARIEDADES);

  if (entries.length > MAX_VARIEDADES && limited.length > 0) {
    const extras = entries.length - MAX_VARIEDADES;
    const lastIndex = limited.length - 1;
    limited[lastIndex] = `${limited[lastIndex]} (+${extras} mas)`;
  }

  return limited;
};

const formatTableValue = (value?: string | number | null) => {
  if (value === null || value === undefined) {
    return '&nbsp;';
  }

  const text = String(value).trim();
  return text === '' ? '&nbsp;' : text;
};

const buildTableRow = (value?: string | number | null, className = '') => `
    <tr>
      <td class="value ${className}">${formatTableValue(value)}</td>
    </tr>
  `;

const wrapHtml = (bodyContent: string) => {
  return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8" />
    <title>Comandas</title>
    <style>
      :root {
        color-scheme: only light;
        /* Paleta monocroma para impresión B/N */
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
        gap: 4px;
        min-height: 0;
        padding: 6px 6px;
        page-break-inside: avoid;
        break-inside: avoid;
        width: 100%;
        box-sizing: border-box;
      }

      .pedido-header {
        border-bottom: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: flex-start;
        gap: 4px;
        padding-bottom: 6px;
      }

      .cliente-title {
        font-size: 18px;
        font-weight: 900;
        color: var(--accent-warm);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        line-height: 1.15;
      }

      .pedido-meta-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        width: 100%;
      }

      .pedido-code {
        font-size: 16px;
        font-weight: 800;
        color: var(--primary-dark);
        letter-spacing: 0.2em;
        text-transform: uppercase;
      }

      .pedido-fecha {
        font-size: 16px;
        font-weight: 900;
        color: var(--accent-warm);
        letter-spacing: 0.1em;
        text-transform: uppercase;
        text-align: right;
      }

      .pedido-table {
        border-collapse: collapse;
        width: 100%;
      }

      .pedido-table td {
        border-top: 1px solid var(--muted-line);
        padding: 4px 0;
        vertical-align: top;
      }

      .pedido-table tbody tr:first-child td {
        border-top: none;
      }

      .pedido-table tr:last-child td {
        border-bottom: 1px solid var(--muted-line);
      }

      .info-table td.value {
        font-size: 13px;
        font-weight: 800;
        text-transform: uppercase;
        color: var(--primary-dark);
        letter-spacing: 0.08em;
      }

      .info-table tr:last-child td {
        border-bottom: none;
        padding-bottom: 0;
      }

      .variedades-table td {
        border-top: 1px solid var(--border);
        padding: 4px 0;
        font-size: 14px;
        font-weight: 800;
        color: var(--primary-dark);
        letter-spacing: 0.04em;
      }

      .variedades-table tr:first-child td {
        border-top: 1px solid var(--border);
      }

      @media print {
        body {
          background: #ffffff;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }

        .pedido {
          box-shadow: none;
        }

        .pedido-logo {
          filter: grayscale(100%) contrast(140%);
        }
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
};

const buildPedidoSection = (pedido: Pedido) => {
  const nombreCliente = pedido.cliente?.apellido_nombre ?? 'Sin nombre';
  const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`);
  const codigoLimpio = codigoPedido.replace(/^#/, '');
  const codigoDisplay = `P${codigoLimpio}`;
  const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
  const totalSandwiches = sandwiches.reduce((acc, item) => acc + Number(item.cantidad ?? 0), 0);

  const fechaRetiro = pedido.fecha_retiro
    ? new Date(`${pedido.fecha_retiro}T00:00:00`).toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'Sin fecha';
  const horaRetiro = formatHoraRetiroDisplay(pedido.hora_retiro);
  const fechaEntregaValue = horaRetiro ? `${fechaRetiro} - ${horaRetiro}` : fechaRetiro;
  const fechaHeaderLabel = (() => {
    if (!pedido.fecha_retiro) return '';
    const date = new Date(`${pedido.fecha_retiro}T00:00:00`);
    if (Number.isNaN(date.getTime())) return '';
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

  const varietyRows = buildVariedadRows(sandwiches);
  const orderFields: Array<{ value: string; className?: string }> = [
    { value: `${totalSandwiches} ${totalSandwiches === 1 ? 'unidad' : 'unidades'}` },
    { value: fechaEntregaValue },
  ];

  const orderFieldsMarkup = orderFields
    .map((field) => buildTableRow(field.value, field.className ?? ''))
    .join('');
  const varietyFieldsMarkup = varietyRows.map((value) => `<tr><td>${formatTableValue(value)}</td></tr>`).join('');
  const observacionesMarkup =
    pedido.observaciones && pedido.observaciones.trim().length > 0
      ? `<div class="observaciones">${formatTableValue(pedido.observaciones.trim())}</div>`
      : '';

  return `
    <section class="pedido">
      <header class="pedido-header">
        <div class="cliente-title">${formatTableValue(nombreCliente)}</div>
        <div class="pedido-meta-row">
          <span class="pedido-code">${codigoDisplay}</span>
          <span class="pedido-fecha">${fechaHeaderLabel}</span>
        </div>
      </header>
      <table class="pedido-table info-table">
        <tbody>
          ${orderFieldsMarkup}
        </tbody>
      </table>
      <table class="pedido-table variedades-table">
        <tbody>
          ${varietyFieldsMarkup}
        </tbody>
      </table>
      ${observacionesMarkup}
    </section>
  `;
};

export const buildPedidoPdfHtml = (pedido: Pedido) => wrapHtml(buildPedidoSection(pedido));

export const buildPedidosPdfHtml = (pedidos: Pedido[]) => {
  if (!Array.isArray(pedidos) || pedidos.length === 0) {
    return wrapHtml('<p>No hay comandas seleccionadas.</p>');
  }

  const bodyContent = pedidos.map((pedido) => buildPedidoSection(pedido)).join('');
  return wrapHtml(bodyContent);
};
