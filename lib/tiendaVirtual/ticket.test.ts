import { describe, it, expect } from 'vitest';
import { buildTicketHtml, descomponerNombreItem, prefijoCategoria, type TicketPedido } from './ticket';

describe('prefijoCategoria', () => {
  it('devuelve la categoria cuando el nombre no la dice', () => {
    expect(prefijoCategoria('Ternera y queso', 'Pebetes')).toBe('Pebetes');
  });

  it('la omite si el nombre ya la contiene', () => {
    expect(prefijoCategoria('Pebetes surtidos', 'Pebetes')).toBeNull();
  });

  // Las categorias van en plural y los productos en singular: sin esto el
  // ticket imprimiria "Pebetes · Pebete de ternera".
  it('la omite si el nombre trae el singular', () => {
    expect(prefijoCategoria('Pebete de ternera', 'Pebetes')).toBeNull();
  });

  it('ignora mayusculas y tildes al comparar', () => {
    expect(prefijoCategoria('TARTA de jamon', 'Tartas')).toBeNull();
    expect(prefijoCategoria('Budín de limón', 'Budines')).toBe('Budines');
  });

  it('devuelve null si no hay categoria', () => {
    expect(prefijoCategoria('Ternera y queso', null)).toBeNull();
    expect(prefijoCategoria('Ternera y queso', '   ')).toBeNull();
  });

  // Un singular de una o dos letras haria match con cualquier cosa.
  it('no descarta por un singular demasiado corto', () => {
    expect(prefijoCategoria('Ternera y queso', 'As')).toBe('As');
  });
});

describe('descomponerNombreItem', () => {
  it('saca el prefijo de cantidad y las opciones de pan con conector "o"', () => {
    expect(
      descomponerNombreItem(
        '6 sandwiches · Jamón y queso (pan blanco o pan negro): 6x Jamón cocido y queso (Miga blanco)'
      )
    ).toEqual({
      titulo: 'Jamón y queso',
      detalles: ['6x Jamón cocido y queso (Miga blanco)'],
    });
  });

  // Regresion: la primera version matcheaba el conector "o" y dejaba pasar
  // este caso, que es el que efectivamente sale en las bandejas de ternera.
  it('tambien limpia las opciones de pan con conector "y"', () => {
    expect(
      descomponerNombreItem(
        '6 sandwiches · Ternera y queso (pan blanco y pan negro): 6x Ternera y queso (Miga blanco)'
      ).titulo
    ).toBe('Ternera y queso');
  });

  it('separa un surtido en una linea por sabor', () => {
    expect(
      descomponerNombreItem(
        '12 sandwiches · Surtido: 6x Jamón y queso (Miga blanco) | 6x Ternera (Miga negro)'
      )
    ).toEqual({
      titulo: 'Surtido',
      detalles: ['6x Jamón y queso (Miga blanco)', '6x Ternera (Miga negro)'],
    });
  });

  it('deja intacto un producto simple, sin detalle', () => {
    expect(descomponerNombreItem('Docena de facturas')).toEqual({
      titulo: 'Docena de facturas',
      detalles: [],
    });
  });

  it('no toca un nombre con puntos medios pero sin ":"', () => {
    const nombre = 'Bandeja de triples · Jamón y queso · Miga blanco';
    expect(descomponerNombreItem(nombre)).toEqual({ titulo: nombre, detalles: [] });
  });

  // Si la limpieza se comiera todo el titulo, el item quedaria sin nombre en el
  // ticket. Ante la duda vale mas mostrarlo redundante que vacio.
  it('cae al nombre original si la limpieza lo dejaria vacio', () => {
    expect(descomponerNombreItem('6 sandwiches · (pan blanco o pan negro): 6x algo').titulo).toBe(
      '6 sandwiches · (pan blanco o pan negro): 6x algo'
    );
  });
});

const pedidoBase: TicketPedido = {
  id: 'aa11bb22-cc33-dd44-ee55-ff6677255193',
  clienteNombre: 'Marcela Modica',
  createdAt: '2026-08-05T07:23:45.000Z',
  modalidadEntrega: 'takeaway',
  medioPago: 'efectivo',
  sucursal: 'don_bosco',
  total: 24000,
  totalUnidades: 2,
  fechaPedido: '2026-08-08',
  items: [
    {
      nombre:
        '6 sandwiches · Jamón y queso (pan blanco o pan negro): 6x Jamón cocido y queso (Miga blanco)',
      cantidad: 1,
      subtotal: 12000,
      unidadDeVenta: 'x 6 unidades',
    },
  ],
};

const textos = { subtitulo: 'Ticket de venta', leyenda: 'PEDIDO NUEVO - Pago a confirmar' };

describe('buildTicketHtml', () => {
  it('no imprime la fecha de emision del pedido', () => {
    const html = buildTicketHtml(pedidoBase, textos);
    expect(html).not.toContain('<strong>Fecha:</strong>');
    // El anio de emision (2026) tambien es el de retiro, asi que se chequea la
    // hora, que es lo unico que solo podia venir de `createdAt`.
    expect(html).not.toContain('23:45');
  });

  it('imprime el retiro con dia de la semana y destacado', () => {
    const html = buildTicketHtml(pedidoBase, textos);
    expect(html).toContain('class="retiro"');
    expect(html).toContain('sábado');
    expect(html).toContain('08/08/2026');
  });

  it('usa horario de Argentina para el dia de la semana', () => {
    // 2026-08-08 es sabado. Con `new Date(fecha + "T00:00:00")` en una maquina
    // al este de UTC el ticket saldria "viernes".
    const html = buildTicketHtml(pedidoBase, textos);
    expect(html).not.toContain('viernes');
  });

  it('menciona la cantidad de la bandeja una sola vez', () => {
    const html = buildTicketHtml(pedidoBase, textos);
    // Antes salia "6 sandwiches", "6x ..." y "(x 6 unidades)" en la misma fila.
    expect(html).not.toContain('6 sandwiches');
    expect(html).not.toContain('x 6 unidades');
    expect(html).toContain('6x Jamón cocido y queso (Miga blanco)');
  });

  it('conserva la unidad de venta cuando el item no tiene detalle', () => {
    const html = buildTicketHtml(
      {
        ...pedidoBase,
        items: [{ nombre: 'Docena de facturas', cantidad: 1, subtotal: 8000, unidadDeVenta: 'x 12 unidades' }],
      },
      textos
    );
    expect(html).toContain('Docena de facturas (x 12 unidades)');
  });

  it('escapa el HTML que venga en datos del cliente', () => {
    const html = buildTicketHtml({ ...pedidoBase, clienteNombre: '<script>x</script>' }, textos);
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('imprime la categoria delante del nombre del item', () => {
    const html = buildTicketHtml(
      {
        ...pedidoBase,
        items: [
          { nombre: 'Ternera y queso', cantidad: 1, subtotal: 5000, categoria: 'Pebetes' },
        ],
      },
      textos
    );
    expect(html).toContain('<strong>Pebetes</strong> Ternera y queso');
  });

  it('no imprime categoria en items que no la tienen', () => {
    const html = buildTicketHtml(
      { ...pedidoBase, items: [{ nombre: 'Ternera y queso', cantidad: 1, subtotal: 5000 }] },
      textos
    );
    // Se compara la celda entera: `<strong>` suelto tambien matchea el
    // encabezado del ticket y las etiquetas de Pedido/Cliente.
    expect(html).toContain('<td>Ternera y queso</td>');
  });

  it('escapa la categoria', () => {
    const html = buildTicketHtml(
      {
        ...pedidoBase,
        items: [{ nombre: 'Algo', cantidad: 1, subtotal: 100, categoria: '<b>x</b>' }],
      },
      textos
    );
    expect(html).not.toContain('<strong><b>x</b></strong>');
    expect(html).toContain('&lt;b&gt;');
  });

  it('imprime la franja horaria junto a la fecha', () => {
    const html = buildTicketHtml({ ...pedidoBase, franjaHoraria: '1630_19' }, textos);
    expect(html).toContain('16:30 a 19 hs');
  });

  // Los pedidos anteriores a las franjas no tienen horario. El ticket no puede
  // inventar uno ni imprimir un renglon vacio.
  it('no imprime horario si el pedido no tiene franja', () => {
    const html = buildTicketHtml(pedidoBase, textos);
    expect(html).toContain('class="retiro"');
    expect(html).not.toContain(' hs<');
  });

  it('omite el bloque de retiro si el pedido no tiene fecha', () => {
    const html = buildTicketHtml({ ...pedidoBase, fechaPedido: null }, textos);
    expect(html).not.toContain('class="retiro"');
  });

  it('imprime el turno de retiro de un pedido de Sanguchitos junto a la fecha', () => {
    const html = buildTicketHtml({ ...pedidoBase, horaRetiro: '12:00:00' }, textos);
    expect(html).toContain('Mediodía');
  });

  it('para Sanguchitos imprime el modo de pago, lo transferido y el saldo a cobrar', () => {
    const html = buildTicketHtml({ ...pedidoBase, tipo: 'sanguchitos', modoPago: 'sena', montoSena: 10000 }, textos);
    expect(html).toContain('Seña 50%');
    expect(html).toContain('Saldo al retirar');
    expect(html).toContain('14.000');
  });

  it('un pedido sin seña imprime el saldo completo', () => {
    const html = buildTicketHtml({ ...pedidoBase, tipo: 'sanguchitos', modoPago: 'sin_sena', montoSena: 0 }, textos);
    expect(html).toContain('Sin seña');
    expect(html).toContain('24.000');
  });

  it('un Sanguchitos con envío cobra el saldo al entregar, con el envío incluido', () => {
    const html = buildTicketHtml(
      {
        ...pedidoBase,
        tipo: 'sanguchitos',
        modoPago: 'sena',
        montoSena: 13000,
        modalidadEntrega: 'delivery',
        costoEnvio: 2000,
        direccionEntrega: 'San Martín 500',
      },
      textos
    );
    expect(html).toContain('Saldo al entregar');
    expect(html).not.toContain('Saldo al retirar');
    // 24.000 + 2.000 de envío - 13.000 de seña
    expect(html).toContain('13.000');
    expect(html).toContain('San Martín 500');
  });

  it('un pedido de la tienda no imprime bloque de seña', () => {
    const html = buildTicketHtml(pedidoBase, textos);
    expect(html).not.toContain('Saldo al retirar');
  });

  it('suma el costo de envio al total solo en delivery', () => {
    const conEnvio = buildTicketHtml(
      { ...pedidoBase, modalidadEntrega: 'delivery', costoEnvio: 2000 },
      textos
    );
    expect(conEnvio).toContain('26.000');

    const sinEnvio = buildTicketHtml({ ...pedidoBase, costoEnvio: 2000 }, textos);
    expect(sinEnvio).toContain('24.000');
  });
});
