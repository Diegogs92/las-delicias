import type { Pedido, Sandwich } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

const buildSandwichRows = (codigo: string, sandwiches: Sandwich[] = []) => {
  if (!Array.isArray(sandwiches) || sandwiches.length === 0) {
    return `
      <tr>
        <td>${codigo}</td>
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
          <td>${codigo}</td>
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
        padding-bottom: 16px;
        margin-bottom: 20px;
      }

      h1 {
        color: #d97706;
        font-size: 26px;
        margin: 0;
      }

      .header-brand {
        display: flex;
        align-items: center;
        gap: 16px;
      }

      .header-brand img {
        height: 64px;
        width: auto;
      }

      .header-brand h1 {
        margin: 0;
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

      .page-break {
        display: none;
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

        .page-break {
          display: block;
          height: 1px;
          page-break-after: always;
        }
      }
    </style>
  </head>
  <body>
    ${bodyContent}
  </body>
</html>
`;

const buildPedidoSection = (pedido: Pedido) => {
  const codigo = pedido.codigo ?? 'Sin código';
  const nombreCliente = pedido.cliente?.apellido_nombre ?? 'Cliente desconocido';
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

  const empleadoTomoPedido = pedido.empleado_toma_pedido?.nombre ?? 'Sin registrar';
  const empleadoEntrego = pedido.empleado_entrega_pedido?.nombre ?? '';

  return `
    <section class="pedido">
      <header>
        <div class="header-brand">
          <img src="/logo-las-delicias.svg" alt="Las Delicias" />
          <h1>Comanda - Las Delicias</h1>
        </div>
        <p class="pedido-codigo">Pedido ${codigo}</p>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Cliente: ${nombreCliente}</p>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Retiro: ${fechaRetiro} a las ${horaRetiro}</p>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Total: ${totalSandwiches} sandwiches</p>
        <p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Tomó pedido: ${empleadoTomoPedido}</p>
        ${empleadoEntrego ? `<p class="pedido-codigo" style="font-size: 16px; margin-top: 4px;">Entregó: ${empleadoEntrego}</p>` : ''}
      </header>

      <table>
        <thead>
          <tr>
            <th>Código</th>
            <th>Cant.</th>
            <th>Descripción</th>
          </tr>
        </thead>
        <tbody>
          ${buildSandwichRows(codigo, sandwiches)}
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
    .map((pedido, index) => {
      const section = buildPedidoSection(pedido);
      const needsBreak = index < pedidos.length - 1;
      return needsBreak ? `${section}<div class="page-break"></div>` : section;
    })
    .join('');

  return wrapHtml(bodyContent);
};
