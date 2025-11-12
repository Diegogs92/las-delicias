import type { Pedido, Sandwich } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';

const describeSandwichForDisplay = (sandwich: Sandwich) => {
  const cantidad = Number(sandwich.cantidad ?? 0);
  const descriptorParts = [
    sandwich.variedad ?? 'Sandwich',
    sandwich.tipo_pan ? `Pan: ${sandwich.tipo_pan}` : '',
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

const buildTableRow = (label: string, value?: string | number | null) => `
    <tr>
      <td class="label">${label}</td>
      <td class="value">${formatTableValue(value)}</td>
    </tr>
  `;

const wrapHtml = (bodyContent: string) => `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Comandas - Las Delicias</title>
    <style>
      :root {
        color-scheme: only light;
        --primary-dark: #785821;
        --primary-ink: #3f260d;
        --accent-warm: #f5a603;
        --muted-line: #d4b489;
        --sheet-bg: #ffffff;
        --soft-bg: #fff7ec;
        --border: #f1d9b0;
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
        border-radius: 18px;
        box-shadow: 0 15px 28px rgba(120, 88, 33, 0.18);
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 240px;
        padding: 12px 14px;
        page-break-inside: avoid;
        break-inside: avoid;
        width: 100%;
        box-sizing: border-box;
      }

      .pedido-header {
        border-bottom: 1px solid var(--border);
        display: grid;
        grid-template-columns: auto 1fr auto;
        align-items: center;
        padding-bottom: 10px;
        gap: 8px;
      }

      .pedido-number {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .pedido-number-label {
        font-size: 9px;
        letter-spacing: 0.4em;
        text-transform: uppercase;
        color: var(--primary-dark);
        font-weight: 600;
      }

      .pedido-number-value {
        font-size: 26px;
        font-weight: 800;
        color: var(--primary-ink);
        letter-spacing: 0.05em;
      }

      .pedido-logo {
        height: 40px;
        justify-self: center;
        width: auto;
      }

      .pedido-logo-wrapper {
        display: flex;
        justify-content: center;
      }

      .pedido-header-spacer {
        width: 32px;
      }

      .pedido-table {
        border-collapse: collapse;
        width: 100%;
      }

      .pedido-table td {
        border-top: 1px solid var(--muted-line);
        padding: 6px 0;
        vertical-align: top;
      }

      .pedido-table tr:last-child td {
        border-bottom: 1px solid var(--muted-line);
      }

      .info-table td.label {
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.28em;
        text-transform: uppercase;
        width: 45%;
        color: var(--primary-dark);
      }

      .info-table td.value {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--primary-ink);
        letter-spacing: 0.08em;
      }

      .variedades-title {
        margin: 8px 0 0;
        font-size: 10px;
        letter-spacing: 0.35em;
        text-transform: uppercase;
        color: var(--primary-dark);
        font-weight: 600;
      }

      .variedades-table td {
        border-top: 1px solid var(--border);
        padding: 6px 0;
        font-size: 12px;
        font-weight: 600;
        color: var(--primary-ink);
        letter-spacing: 0.04em;
      }

      .variedades-table tr:first-child td {
        border-top: 1px solid var(--border);
      }

      @media print {
        body {
          background: #ffffff;
        }

        .pedido {
          box-shadow: none;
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

const buildPedidoSection = (pedido: Pedido) => {
  const nombreCliente = pedido.cliente?.apellido_nombre ?? 'Cliente desconocido';
  const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`);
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

  const varietyRows = buildVariedadRows(sandwiches);
  const orderFields = [
    { label: 'CLIENTE:', value: nombreCliente },
    {
      label: 'CANTIDAD TOTAL:',
      value: `${totalSandwiches} ${totalSandwiches === 1 ? 'unidad' : 'unidades'}`,
    },
    { label: 'FECHA DE ENTREGA:', value: fechaEntregaValue },
  ];

  const orderFieldsMarkup = orderFields.map((field) => buildTableRow(field.label, field.value)).join('');
  const varietyFieldsMarkup = varietyRows.map((value) => `<tr><td>${formatTableValue(value)}</td></tr>`).join('');

  return `
    <section class="pedido">
      <header class="pedido-header">
        <div class="pedido-number">
          <span class="pedido-number-label">Pedido</span>
          <span class="pedido-number-value">${codigoPedido}</span>
        </div>
        <div class="pedido-logo-wrapper">
          <img class="pedido-logo" src="/logo-las-delicias.svg" alt="Logo Las Delicias" />
        </div>
        <div class="pedido-header-spacer"></div>
      </header>
      <table class="pedido-table info-table">
        <tbody>
          ${orderFieldsMarkup}
        </tbody>
      </table>
      <p class="variedades-title">Variedades</p>
      <table class="pedido-table variedades-table">
        <tbody>
          ${varietyFieldsMarkup}
        </tbody>
      </table>
    </section>
  `;
};

export const buildPedidoPdfHtml = (pedido: Pedido) => wrapHtml(buildPedidoSection(pedido));

export const buildPedidosPdfHtml = (pedidos: Pedido[]) => {
  if (!Array.isArray(pedidos) || pedidos.length === 0) {
    return wrapHtml('<p>No hay pedidos seleccionados.</p>');
  }

  const bodyContent = pedidos.map((pedido) => buildPedidoSection(pedido)).join('');
  return wrapHtml(bodyContent);
};
