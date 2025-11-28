import type { Pedido, Sandwich } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
  }).format(amount);
};

const describeSandwichForDisplay = (sandwich: Sandwich) => {
  const cantidad = Number(sandwich.cantidad ?? 0);
  const precioUnitario = Number(sandwich.precio_unitario ?? 0);
  const subtotal = cantidad * precioUnitario;

  const descriptorParts = [
    sandwich.variedad ?? 'Sandwich',
    sandwich.tipo_pan && sandwich.tipo_pan !== 'Sin pan' ? `Pan: ${sandwich.tipo_pan}` : '',
  ].filter(Boolean);

  if (descriptorParts.length === 0) {
    return '';
  }

  const descripcion = descriptorParts.join(' - ');
  const precioInfo = precioUnitario > 0
    ? ` | ${formatCurrency(precioUnitario)} c/u = ${formatCurrency(subtotal)}`
    : '';

  return `${cantidad} x ${descripcion}${precioInfo}`.trim();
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
    <title>Pedidos</title>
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
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 10px;
      }

      .pedido-number {
        flex: 0 0 auto;
      }

      .pedido-number-value {
        font-size: 48px;
        font-weight: 800;
        color: var(--accent-warm);
        letter-spacing: 0.05em;
        line-height: 1;
      }

      .pedido-logo {
        height: 50px;
        width: auto;
      }

      .pedido-logo-wrapper {
        display: flex;
        justify-content: center;
        flex: 1;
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
        color: var(--accent-warm);
      }

      .info-table td.value {
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--primary-dark);
        letter-spacing: 0.08em;
      }

      .variedades-table td {
        border-top: 1px solid var(--border);
        padding: 8px 0;
        font-size: 11px;
        font-weight: 600;
        color: var(--primary-dark);
        letter-spacing: 0.02em;
        line-height: 1.4;
      }

      .variedades-table tr:first-child td {
        border-top: 1px solid var(--border);
      }

      .variedades-table td strong {
        font-weight: 700;
        color: var(--accent-warm);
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

const buildPedidoSection = (pedido: Pedido) => {
  const nombreCliente = pedido.cliente?.apellido_nombre ?? 'Cliente desconocido';
  const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`);
  const sandwiches = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];

  // Debug: Log para verificar datos
  console.log('Pedido:', codigoPedido, 'Sandwiches:', sandwiches);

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
  ].filter((field) => {
    if (field.label !== 'OBSERVACIONES:') return true;
    return Boolean(pedido.observaciones?.trim());
  });

  if (pedido.observaciones && pedido.observaciones.trim().length > 0) {
    orderFields.push({ label: 'OBSERVACIONES:', value: pedido.observaciones.trim() });
  }

  const orderFieldsMarkup = orderFields.map((field) => buildTableRow(field.label, field.value)).join('');
  const varietyFieldsMarkup = varietyRows.map((value) => `<tr><td>${formatTableValue(value)}</td></tr>`).join('');

  return `
    <section class="pedido">
      <header class="pedido-header">
        <div class="pedido-number">
          <span class="pedido-number-value">${codigoPedido}</span>
        </div>
        <div class="pedido-logo-wrapper">
          <img class="pedido-logo" src="/logo-las-delicias.svg" alt="Logo" />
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
