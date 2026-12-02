import { formatCurrency } from '@/lib/format';
import { formatearFechaAR } from '@/lib/fechas';
import { labelFranja } from '@/lib/tiendaVirtual/franjas';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { calcularMontos, etiquetaModoPago, type ModoPagoSanguchitos } from '@/lib/tiendaVirtual/sanguchitos';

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
  categoria?: string | null;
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
  franjaHoraria?: string | null;
  /** Turno de retiro de un pedido de Sanguchitos (p. ej. '12:00:00'). */
  horaRetiro?: string | null;
  tipo?: 'tienda' | 'sanguchitos';
  modoPago?: ModoPagoSanguchitos | null;
  montoSena?: number | null;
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

/**
 * Los nombres de bandeja llegan armados en una sola cadena y repiten el mismo
 * dato hasta cuatro veces. Un item real se ve asi:
 *
 *   nombre:        "6 sandwiches · Jamon y queso (pan blanco o pan negro):
 *                   6x Jamon cocido y queso (Miga blanco)"
 *   unidadDeVenta: "x 6 unidades"
 *
 * El "6" esta cuatro veces y el sabor dos. En 58mm de papel eso son tres
 * renglones para decir una cosa. Se parte en titulo + detalle de lo elegido,
 * que es lo unico que el que arma el pedido necesita leer.
 *
 * Se limpia al imprimir y no en el origen a proposito: el nombre ya quedo
 * guardado asi en los pedidos existentes, y esto tiene que servir tambien
 * para reimprimir uno viejo.
 */
export function descomponerNombreItem(nombre: string): { titulo: string; detalles: string[] } {
  const separador = nombre.indexOf(': ');
  if (separador === -1) return { titulo: nombre, detalles: [] };

  const titulo = nombre
    .slice(0, separador)
    // "6 sandwiches · " — la cantidad ya viene en cada linea del detalle.
    .replace(/^\s*\d+\s+\S+\s*·\s*/, '')
    // "(pan blanco o pan negro)" / "(pan blanco y pan negro)" — son las opciones
    // que habia para elegir. Una vez elegido, el detalle dice cual salio.
    // Se matchea por la palabra "pan" y no por el conector: viene con "o" y
    // con "y" segun el producto.
    .replace(/\s*\([^)]*\bpan\b[^)]*\)\s*$/i, '')
    .trim();

  const detalles = nombre
    .slice(separador + 2)
    .split('|')
    .map((parte) => parte.trim())
    .filter(Boolean);

  return { titulo: titulo || nombre, detalles };
}

const normalizar = (valor: string) =>
  valor
    .toLowerCase()
    .normalize('NFD')
    // Rango de marcas diacriticas U+0300-U+036F. Se ven vacios porque son
    // combinantes: no se borren aunque parezcan un corchete sin contenido.
    .replace(/[̀-ͯ]/g, '')
    .trim();

/**
 * Categoria a mostrar delante del nombre del item, o null si sobra.
 *
 * El nombre del catalogo suele ser solo el sabor ("Ternera y queso") y no dice
 * sobre que va. La categoria ("Pebetes") es la que lo aclara, y quien arma el
 * pedido la necesita: dos sabores identicos pueden ser pebete o triple.
 *
 * Se omite cuando el nombre ya la contiene, para no imprimir
 * "Pebetes · Pebete de ternera". Se compara tambien contra el singular porque
 * las categorias estan en plural y los productos en singular.
 */
export function prefijoCategoria(nombre: string, categoria?: string | null): string | null {
  if (!categoria) return null;

  const cat = normalizar(categoria);
  if (!cat) return null;

  const nom = normalizar(nombre);
  if (nom.includes(cat)) return null;

  const singular = cat.replace(/s$/, '');
  if (singular.length > 2 && nom.includes(singular)) return null;

  return categoria.trim();
}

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
  // El encabezado ya no lleva separador debajo, asi que el aire que antes ponia
  // la linea punteada lo pone el propio bloque.
  '.cab{margin-bottom:8px}',
  '.muted{font-size:11px}',
  '.sep{border-top:1px dashed #000;margin:6px 0;height:0}',
  'table{width:100%;border-collapse:collapse}',
  'td{padding:2px 0;vertical-align:top}',
  '.qty{text-align:center;width:34px}',
  '.amt{text-align:right;white-space:nowrap;width:72px}',
  '.total{font-weight:700;font-size:13px}',
  // Detalle de lo elegido dentro de una bandeja. Sangrado y un punto menos que
  // el titulo: se lee como subordinado sin necesitar otra columna.
  '.detalle{font-size:11px;padding-left:8px}',
  // El dato que mas se consulta del ticket es cuando hay que entregarlo.
  '.retiro{font-size:15px;font-weight:700;line-height:1.25;margin:6px 0}',
  // El nombre del cliente se lee de lejos al momento de entregar: va al mismo
  // tamano que el retiro. La etiqueta queda chica para que no compita con el.
  '.cliente{font-size:15px;font-weight:700;line-height:1.25;margin:6px 0}',
  '.cliente .lbl{font-size:11px;font-weight:400;display:block}',
  '.retiro .dia{text-transform:capitalize}',
].join('');

export function buildTicketHtml(pedido: TicketPedido, textos: TicketTextos): string {
  const detalleItems = pedido.items
    .map((item) => {
      const { titulo, detalles } = descomponerNombreItem(item.nombre);
      // La unidad de venta solo se agrega cuando no hay detalle: si lo hay, cada
      // linea ya arranca con su cantidad y repetirla es el ruido que sacamos.
      const conUnidad =
        detalles.length === 0 && item.unidadDeVenta ? `${titulo} (${item.unidadDeVenta})` : titulo;

      // La categoria va delante y en negrita: es lo primero que necesita saber
      // quien arma el pedido ("pebete"), y el sabor viene despues.
      const categoria = prefijoCategoria(titulo, item.categoria);
      const encabezado = categoria
        ? `<strong>${escapeHtml(categoria)}</strong> ${escapeHtml(conUnidad)}`
        : escapeHtml(conUnidad);

      const filaPrincipal = `<tr><td>${encabezado}</td><td class="qty">x${
        item.cantidad
      }</td><td class="amt">${escapeHtml(formatCurrency(item.subtotal))}</td></tr>`;


      const filasDetalle = detalles
        .map((linea) => `<tr><td class="detalle" colspan="3">${escapeHtml(linea)}</td></tr>`)
        .join('');

      return filaPrincipal + filasDetalle;
    })
    .join('');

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

  // `formatearFechaAR` y no `new Date(...T00:00:00)`: este ultimo toma la zona
  // de la maquina que imprime, y a medianoche corre el dia. Con el dia de la
  // semana en el ticket ese error pasa de sutil a evidente.
  // La franja va pegada a la fecha y con el mismo peso: son un solo dato
  // operativo ("cuando entrego esto"), no dos campos sueltos.
  const franjaLabel = labelFranja(pedido.franjaHoraria) || formatHoraRetiroDisplay(pedido.horaRetiro);
  const fechaPedidoHtml = pedido.fechaPedido
    ? `<p class="retiro">Retiro/envio:<br /><span class="dia">${escapeHtml(
        formatearFechaAR(pedido.fechaPedido, {
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      )}</span>${franjaLabel ? `<br />${escapeHtml(franjaLabel)}` : ''}</p>`
    : '';

  // Un pedido de Sanguchitos puede tener seña: quien entrega necesita saber
  // cuánto cobrar al retirar o al entregar. La seña ya incluye el envío.
  const etiquetaSaldo = pedido.modalidadEntrega === 'delivery' ? 'Saldo al entregar' : 'Saldo al retirar';
  const pagoHtml =
    pedido.tipo === 'sanguchitos' && pedido.modoPago
      ? (() => {
          const montos = calcularMontos(totalFinal, pedido.modoPago);
          const sena = Math.min(montos.total, Math.max(0, Number(pedido.montoSena ?? montos.sena)));
          return `<p><strong>Pago:</strong> ${escapeHtml(etiquetaModoPago(pedido.modoPago))}</p><p><strong>${etiquetaSaldo}:</strong> ${escapeHtml(
            formatCurrency(montos.total - sena)
          )}</p>`;
        })()
      : '';

  const notaHtml = pedido.nota ? `<div class="sep"></div><p><strong>Nota:</strong> ${escapeHtml(pedido.nota)}</p>` : '';
  const costoEnvioHtml = costoEnvio > 0 ? `<p><strong>Costo envio:</strong> ${escapeHtml(formatCurrency(costoEnvio))}</p>` : '';
  // El id es un UUID: en 58mm no entra y se parte ilegible. Mostramos solo los
  // ultimos 6 caracteres, que ya son unicos en la practica para este volumen.
  const idCorto = pedido.id.replace(/-/g, '').slice(-6).toUpperCase();
  const idTicket = escapeHtml(`#${idCorto}`);

  return `<!doctype html><html lang="es"><head><meta charset="utf-8" /><title>Ticket ${idTicket}</title><style>${TICKET_CSS}</style></head><body><div class="center cab"><div><strong>LAS DELICIAS</strong></div><div class="muted">${escapeHtml(
    textos.subtitulo
  )}</div></div><p><strong>Pedido:</strong> ${idTicket}</p><p class="cliente"><span class="lbl">Cliente</span>${escapeHtml(
    pedido.clienteNombre || '-'
  )}</p>${fechaPedidoHtml}<p><strong>Modalidad:</strong> ${escapeHtml(
    modalidadTexto
  )}</p><p><strong>Medio de pago:</strong> ${escapeHtml(
    medioPagoTexto
  )}</p>${deliveryExtra}<div class="sep"></div><table>${detalleItems}</table><div class="sep"></div><p><strong>Total productos:</strong> ${
    pedido.totalUnidades
  }</p>${costoEnvioHtml}<p class="total"><strong>Total:</strong> ${escapeHtml(
    formatCurrency(totalFinal)
  )}</p>${pagoHtml}${notaHtml}<div class="sep"></div><p class="center">${escapeHtml(textos.leyenda)}</p></body></html>`;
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
