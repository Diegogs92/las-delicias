import type { Pedido } from '@/types/database';

/**
 * Genera HTML para imprimir comandas de múltiples pedidos
 * @param pedidos Array de pedidos a incluir en la comanda
 * @returns String de HTML listo para ser usado en window.open().document.write()
 */
export function buildPedidosPdfHtml(pedidos: Pedido[]): string {
  const fecha = new Date().toLocaleDateString('es-AR', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const comandasHtml = pedidos
    .map((pedido) => {
      const codigo = pedido.codigo || pedido.id.substring(0, 8);
      const cliente = pedido.cliente?.apellido_nombre || 'Cliente desconocido';
      const telefono = pedido.cliente?.telefono || 'Sin teléfono';
      const fechaRetiro = pedido.fecha_retiro
        ? new Date(`${pedido.fecha_retiro}T00:00:00`).toLocaleDateString('es-AR')
        : 'Sin fecha';
      const horaRetiro = pedido.hora_retiro ? pedido.hora_retiro.substring(0, 5) : 'Sin hora';
      const sandwiches = pedido.sandwiches || [];

      const sandwichesHtml = sandwiches
        .map((sandwich) => {
          const cantidad = sandwich.cantidad || 0;
          const variedad = sandwich.variedad || 'Sandwich';
          const tipoPan = sandwich.tipo_pan || 'No especificado';

          return `
            <tr>
              <td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${cantidad}</td>
              <td style="border: 1px solid #ddd; padding: 8px;">${variedad}</td>
              <td style="border: 1px solid #ddd; padding: 8px;">${tipoPan}</td>
            </tr>
          `;
        })
        .join('');

      return `
        <div style="page-break-after: always; padding: 20px; font-family: Arial, sans-serif;">
          <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #d97706; margin: 0;">Las Delicias</h1>
            <h2 style="color: #4b5563; margin: 5px 0;">COMANDA</h2>
            <p style="margin: 5px 0; color: #6b7280;">Código: <strong>${codigo}</strong></p>
          </div>

          <div style="margin-bottom: 15px; border: 2px solid #d97706; padding: 15px; border-radius: 8px;">
            <p style="margin: 5px 0;"><strong>Cliente:</strong> ${cliente}</p>
            <p style="margin: 5px 0;"><strong>Teléfono:</strong> ${telefono}</p>
            <p style="margin: 5px 0;"><strong>Fecha de retiro:</strong> ${fechaRetiro}</p>
            <p style="margin: 5px 0;"><strong>Hora de retiro:</strong> ${horaRetiro}</p>
          </div>

          <div style="margin-top: 20px;">
            <h3 style="color: #111827; border-bottom: 2px solid #d97706; padding-bottom: 5px;">Detalle del pedido</h3>
            <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
              <thead>
                <tr style="background-color: #f3f4f6;">
                  <th style="border: 1px solid #ddd; padding: 8px; text-align: center;">Cant.</th>
                  <th style="border: 1px solid #ddd; padding: 8px;">Variedad</th>
                  <th style="border: 1px solid #ddd; padding: 8px;">Tipo de Pan</th>
                </tr>
              </thead>
              <tbody>
                ${sandwichesHtml || '<tr><td colspan="3" style="border: 1px solid #ddd; padding: 8px; text-align: center;">Sin items</td></tr>'}
              </tbody>
            </table>
          </div>

          <div style="margin-top: 30px; text-align: center; color: #6b7280; font-size: 12px;">
            <p>Impreso el ${fecha}</p>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Comandas - Las Delicias</title>
      <style>
        @media print {
          body { margin: 0; }
          .no-print { display: none; }
        }
        body {
          margin: 0;
          padding: 20px;
          font-family: Arial, sans-serif;
        }
      </style>
    </head>
    <body>
      ${comandasHtml}
      <div class="no-print" style="text-align: center; margin-top: 20px;">
        <button 
          onclick="window.print()" 
          style="background-color: #d97706; color: white; padding: 12px 24px; border: none; border-radius: 8px; font-size: 16px; cursor: pointer;"
        >
          Imprimir
        </button>
        <button 
          onclick="window.close()" 
          style="background-color: #6b7280; color: white; padding: 12px 24px; border: none; border-radius: 8px; font-size: 16px; cursor: pointer; margin-left: 10px;"
        >
          Cerrar
        </button>
      </div>
    </body>
    </html>
  `;
}
