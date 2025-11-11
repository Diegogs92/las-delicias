import type { Pedido, Sandwich } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';

const buildSandwichRows = (sandwiches: Sandwich[] = []) => {
  if (!Array.isArray(sandwiches) || sandwiches.length === 0) {
    return `
      <tr>
        <td>0</td>
        <td>Sin variedades registradas</td>
      </tr>
    `;
  }

  return sandwiches
    .map((sandwich) => {
      const cantidad = Number(sandwich.cantidad ?? 0);
      const descripcion = [
        sandwich.variedad ?? 'Sandwich',
        sandwich.tipo_pan ? `(Pan: ${sandwich.tipo_pan})` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return `
        <tr>
          <td>${cantidad}</td>
          <td>${descripcion}</td>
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
    <title>Comanda - Las Delicias</title>
    <style>
      :root {
        color-scheme: only light;
      }

      body {
        font-family: 'Segoe UI', sans-serif;
        padding: 24px;
        color: #1f2937;
        background: #f9fafb;
        line-height: 1.6;
      }

      .comandas-grid {
        column-count: 2;
        column-gap: 24px;
        column-fill: auto;
      }

      .pedido,
      .comanda {
        display: inline-block;
        width: 100%;
        break-inside: avoid;
        page-break-inside: avoid;
      }

      .pedido {
        background: #ffffff;
        border-radius: 16px;
        border: 1px solid #e5e7eb;
        padding: 24px;
        margin-bottom: 32px;
        box-shadow: 0 10px 25px rgba(31, 41, 55, 0.08);
      }

      .pedido header {
        border-bottom: 1px solid #facc15;
        padding-bottom: 12px;
        margin-bottom: 16px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        text-align: center;
      }

      h1 {
        color: #d97706;
        font-size: 22px;
        margin: 0;
        letter-spacing: 0.1em;
      }

      .header-brand {
        display: flex;
        align-items: center;
        gap: 12px;
        justify-content: center;
        width: 100%;
      }

      .header-brand img {
        height: 52px;
        width: auto;
      }

      .pedido-codigo {
        margin: 12px 0 0;
        font-size: 18px;
        color: #92400e;
        font-weight: 600;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 12px;
      }

      th,
      td {
        border: 1px solid #e5e7eb;
        padding: 10px 12px;
        text-align: left;
        font-size: 14px;
      }

      th {
        background-color: #fef3c7;
        text-transform: uppercase;
        font-weight: 700;
        letter-spacing: 0.05em;
        color: #92400e;
      }

      tbody tr:nth-child(even) {
        background-color: #f9fafb;
      }

      @media print {
        body {
          background: #ffffff;
        }

        .pedido {
          box-shadow: none;
          border: none;
          page-break-inside: avoid;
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
  const totalSandwiches = sandwiches.reduce((sum, s) => sum + Number(s.cantidad ?? 0), 0);
  
  const fechaRetiro = pedido.fecha_retiro
    ? new Date(`${pedido.fecha_retiro}T00:00:00`).toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'Sin fecha';
  const horaRetiro = formatHoraRetiroDisplay(pedido.hora_retiro) || 'Sin hora';

  return `
    <section class="pedido">
      <header>
        <div class="header-brand">
          <img src="/logo-las-delicias.svg" alt="Las Delicias" />
          <h1>Comanda - Las Delicias</h1>
        </div>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Pedido: ${codigoPedido}</p>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Cliente: ${nombreCliente}</p>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Retiro: ${fechaRetiro} · ${horaRetiro}</p>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Total: ${totalSandwiches} sandwiches</p>
        <p class="pedido-codigo" style="font-size: 14px; margin-top: 4px;">Emitido: ${new Date().toLocaleDateString('es-AR')}</p>
      </header>

      <table>
        <thead>
          <tr>
            <th>Cant.</th>
            <th>Descripción</th>
          </tr>
        </thead>
        <tbody>
          ${buildSandwichRows(sandwiches)}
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

  const bodyContent = pedidos
    .map((pedido) => buildPedidoSection(pedido))
    .join('');

  return wrapHtml(bodyContent);
};
