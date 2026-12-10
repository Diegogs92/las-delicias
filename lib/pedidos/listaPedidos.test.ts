import { describe, expect, it } from 'vitest';
import type { Pedido } from '@/types/database';
import {
  DIAS_POR_TANDA,
  ESTADOS_CERRADOS,
  aplicarCambioRealtime,
  buscarPedidosLocal,
  extenderRango,
  filtrarPedidos,
  filtroPendientesOr,
  fusionarPedidos,
  necesitaConsultarRango,
  ordenarPorCreacionDesc,
  parchearPedido,
  patronIlike,
  perteneceALista,
  podarSeleccion,
  rangoInicial,
  reemplazarCarga,
  revertirParche,
} from './listaPedidos';

const pedido = (id: string, extra: Partial<Pedido> = {}): Pedido =>
  ({
    id,
    cliente_id: `c-${id}`,
    codigo: '',
    precio_total: 0,
    sena: 0,
    fecha_pago_sena: '',
    medio_pago_sena: 'Efectivo',
    fecha_retiro: '2026-12-10',
    hora_retiro: '',
    saldo_restante_pagado: false,
    estado_pago: 'Señado',
    estado_pedido: 'Pendiente de cocina',
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...extra,
  }) as Pedido;

const ids = (lista: Pedido[]) => lista.map((p) => p.id);
const codigoSimple = (p: Pedido) => (p.codigo ? p.codigo.replace(/^0+/, '') : `#${p.id}`);

describe('rangoInicial', () => {
  it('arranca 30 dias antes de hoy', () => {
    expect(DIAS_POR_TANDA).toBe(30);
    expect(rangoInicial('2026-12-10')).toBe('2026-11-10');
  });

  it('cruza meses y años sin correrse un dia', () => {
    expect(rangoInicial('2026-01-15')).toBe('2025-12-16');
    expect(rangoInicial('2024-03-01')).toBe('2024-01-31');
  });
});

describe('extenderRango', () => {
  it('retrocede otros 30 dias desde lo cargado', () => {
    expect(extenderRango('2026-11-10')).toBe('2026-10-11');
  });
});

describe('ordenarPorCreacionDesc', () => {
  it('ordena del mas nuevo al mas viejo y deja las fechas invalidas al final', () => {
    const lista = [
      pedido('a', { created_at: '2026-12-01T10:00:00Z' }),
      pedido('b', { created_at: 'no-es-fecha' }),
      pedido('c', { created_at: '2026-12-05T10:00:00Z' }),
    ];
    expect(ids(ordenarPorCreacionDesc(lista))).toEqual(['c', 'a', 'b']);
  });

  it('no muta la lista original', () => {
    const lista = [pedido('a', { created_at: '2026-12-01T10:00:00Z' }), pedido('b', { created_at: '2026-12-02T10:00:00Z' })];
    ordenarPorCreacionDesc(lista);
    expect(ids(lista)).toEqual(['a', 'b']);
  });
});

describe('fusionarPedidos', () => {
  it('une por id, gana la version nueva y mantiene el orden por creacion', () => {
    const actuales = [
      pedido('a', { created_at: '2026-12-03T10:00:00Z', estado_pedido: 'Pendiente de cocina' }),
      pedido('b', { created_at: '2026-12-01T10:00:00Z' }),
    ];
    const nuevos = [
      pedido('a', { created_at: '2026-12-03T10:00:00Z', estado_pedido: 'Entregado' }),
      pedido('c', { created_at: '2026-12-02T10:00:00Z' }),
    ];
    const resultado = fusionarPedidos(actuales, nuevos);
    expect(ids(resultado)).toEqual(['a', 'c', 'b']);
    expect(resultado[0].estado_pedido).toBe('Entregado');
  });

  it('sin nuevos devuelve la misma lista', () => {
    const actuales = [pedido('a')];
    expect(fusionarPedidos(actuales, [])).toBe(actuales);
  });
});

describe('reemplazarCarga', () => {
  it('reemplaza lo que cae dentro del rango y conserva lo traido de antes del rango', () => {
    const actuales = [
      pedido('viejo-buscado', { fecha_retiro: '2025-01-01', estado_pedido: 'Entregado' }),
      pedido('borrado', { fecha_retiro: '2026-12-05' }),
      pedido('vigente', { fecha_retiro: '2026-12-06', estado_pedido: 'Pendiente de cocina' }),
    ];
    const nuevos = [pedido('vigente', { fecha_retiro: '2026-12-06', estado_pedido: 'En preparación' })];
    const resultado = reemplazarCarga(actuales, nuevos, '2026-11-10');
    expect(ids(resultado).sort()).toEqual(['viejo-buscado', 'vigente']);
    expect(resultado.find((p) => p.id === 'vigente')?.estado_pedido).toBe('En preparación');
  });
});

describe('aplicarCambioRealtime', () => {
  const base = [
    pedido('a', { created_at: '2026-12-03T10:00:00Z' }),
    pedido('b', { created_at: '2026-12-01T10:00:00Z' }),
  ];

  it('DELETE quita el pedido', () => {
    expect(ids(aplicarCambioRealtime(base, { tipo: 'DELETE', id: 'a' }))).toEqual(['b']);
  });

  it('DELETE de un pedido que no esta devuelve la misma lista', () => {
    expect(aplicarCambioRealtime(base, { tipo: 'DELETE', id: 'zz' })).toBe(base);
  });

  it('INSERT agrega el pedido en su lugar', () => {
    const nuevo = pedido('c', { created_at: '2026-12-02T10:00:00Z' });
    expect(ids(aplicarCambioRealtime(base, { tipo: 'INSERT', pedido: nuevo }))).toEqual(['a', 'c', 'b']);
  });

  it('UPDATE reemplaza el pedido existente', () => {
    const editado = pedido('b', { created_at: '2026-12-01T10:00:00Z', estado_pedido: 'Entregado' });
    const resultado = aplicarCambioRealtime(base, { tipo: 'UPDATE', pedido: editado });
    expect(ids(resultado)).toEqual(['a', 'b']);
    expect(resultado[1].estado_pedido).toBe('Entregado');
  });
});

describe('buscarPedidosLocal', () => {
  const lista = [
    pedido('a', { codigo: '000123', cliente: { id: 'c1', apellido_nombre: 'Gomez Ana', telefono: '3415551234' } as Pedido['cliente'] }),
    pedido('b', { codigo: '000456', cliente: { id: 'c2', apellido_nombre: 'Perez Luis', telefono: '3417779999' } as Pedido['cliente'] }),
    pedido('c', { codigo: '', cliente: undefined }),
  ];

  it('busca por nombre sin importar mayusculas', () => {
    expect(ids(buscarPedidosLocal(lista, 'GOMEZ', codigoSimple))).toEqual(['a']);
  });

  it('busca por telefono', () => {
    expect(ids(buscarPedidosLocal(lista, '777', codigoSimple))).toEqual(['b']);
  });

  it('busca por codigo crudo y por codigo mostrado', () => {
    expect(ids(buscarPedidosLocal(lista, '000456', codigoSimple))).toEqual(['b']);
    expect(ids(buscarPedidosLocal(lista, '#c', codigoSimple))).toEqual(['c']);
  });

  it('con termino vacio devuelve todo', () => {
    expect(buscarPedidosLocal(lista, '   ', codigoSimple)).toHaveLength(3);
  });
});

describe('filtrarPedidos', () => {
  const lista = [
    pedido('a', { fecha_retiro: '2026-12-01', medio_pago_sena: 'Efectivo', estado_pago: 'Señado', created_at: '2026-11-01T00:00:00Z' }),
    pedido('b', { fecha_retiro: '2026-12-05', medio_pago_sena: 'QR', medio_pago_saldo: 'Efectivo', estado_pago: 'Pagado totalmente', created_at: '2026-11-03T00:00:00Z' }),
    pedido('c', { fecha_retiro: '2026-12-09', medio_pago_sena: 'QR', estado_pago: 'Pagado totalmente', created_at: '2026-11-02T00:00:00Z' }),
  ];
  const sinFiltros = { termino: '', medioPago: '', estadoPago: '', fechaDesde: '', fechaHasta: '' };

  it('sin filtros devuelve todo ordenado por creacion', () => {
    expect(ids(filtrarPedidos(lista, sinFiltros, codigoSimple))).toEqual(['b', 'c', 'a']);
  });

  it('filtra por medio de pago de seña o de saldo', () => {
    expect(ids(filtrarPedidos(lista, { ...sinFiltros, medioPago: 'Efectivo' }, codigoSimple))).toEqual(['b', 'a']);
  });

  it('filtra por estado de pago', () => {
    expect(ids(filtrarPedidos(lista, { ...sinFiltros, estadoPago: 'Señado' }, codigoSimple))).toEqual(['a']);
  });

  it('filtra por rango de fecha de retiro inclusivo', () => {
    expect(
      ids(filtrarPedidos(lista, { ...sinFiltros, fechaDesde: '2026-12-05', fechaHasta: '2026-12-09' }, codigoSimple))
    ).toEqual(['b', 'c']);
  });
});

describe('necesitaConsultarRango', () => {
  it('es true cuando el filtro arranca antes de lo cargado', () => {
    expect(necesitaConsultarRango('2026-11-10', '2026-10-01')).toBe(true);
  });

  it('es false cuando el filtro cae dentro de lo cargado o esta vacio', () => {
    expect(necesitaConsultarRango('2026-11-10', '2026-11-10')).toBe(false);
    expect(necesitaConsultarRango('2026-11-10', '2026-12-01')).toBe(false);
    expect(necesitaConsultarRango('2026-11-10', '')).toBe(false);
  });

  it('ignora fechas a medio tipear o invalidas', () => {
    expect(necesitaConsultarRango('2026-11-10', '0002-12-10')).toBe(false);
    expect(necesitaConsultarRango('2026-11-10', '2026-1')).toBe(false);
  });
});

describe('podarSeleccion', () => {
  const lista = [
    pedido('a', { estado_pedido: 'Pendiente de cocina' }),
    pedido('b', { estado_pedido: 'Entregado' }),
    pedido('c', { estado_pedido: 'Listo para entregar' }),
  ];

  it('quita los que ya no estan o no son seleccionables', () => {
    expect(podarSeleccion(['a', 'b', 'c', 'zz'], lista)).toEqual(['a', 'c']);
  });

  it('si no cambia nada devuelve la misma referencia', () => {
    const seleccion = ['a', 'c'];
    expect(podarSeleccion(seleccion, lista)).toBe(seleccion);
  });
});

describe('perteneceALista', () => {
  it('entra si la fecha de retiro esta dentro de lo cargado', () => {
    expect(perteneceALista(pedido('a', { fecha_retiro: '2026-11-10', estado_pedido: 'Entregado' }), '2026-11-10')).toBe(true);
  });

  it('entra si sigue abierto aunque sea viejo', () => {
    expect(perteneceALista(pedido('a', { fecha_retiro: '2025-01-01', estado_pedido: 'En preparación' }), '2026-11-10')).toBe(true);
  });

  it('no entra si es viejo y esta cerrado', () => {
    expect(perteneceALista(pedido('a', { fecha_retiro: '2025-01-01', estado_pedido: 'Entregado' }), '2026-11-10')).toBe(false);
    expect(perteneceALista(pedido('b', { fecha_retiro: '2025-01-01', estado_pedido: 'Cancelado' as Pedido['estado_pedido'] }), '2026-11-10')).toBe(false);
  });
});

describe('patronIlike', () => {
  it('envuelve en comodines y escapa los que tipeo la persona', () => {
    expect(patronIlike(' gomez ')).toBe('%gomez%');
    expect(patronIlike('50%_a')).toBe('%50\\%\\_a%');
  });
});

describe('filtroPendientesOr', () => {
  it('incluye estado nulo y excluye entregados y cancelados', () => {
    expect(ESTADOS_CERRADOS).toEqual(expect.arrayContaining(['Entregado', 'Cancelado']));
    const filtro = filtroPendientesOr();
    expect(filtro.startsWith('estado_pedido.is.null,estado_pedido.not.in.(')).toBe(true);
    expect(filtro).toContain('"Entregado"');
    expect(filtro).toContain('"Cancelado"');
  });
});

describe('parchearPedido', () => {
  it('cambia solo los campos pedidos y conserva el orden de la lista', () => {
    const lista = [
      pedido('a', { created_at: '2026-12-03T10:00:00Z' }),
      pedido('b', { created_at: '2026-12-02T10:00:00Z', estado_pedido: 'Listo para entregar' }),
      pedido('c', { created_at: '2026-12-01T10:00:00Z' }),
    ];
    const resultado = parchearPedido(lista, 'b', { estado_pedido: 'Entregado', en_espera: false });
    expect(ids(resultado)).toEqual(['a', 'b', 'c']);
    expect(resultado[1].estado_pedido).toBe('Entregado');
    expect(resultado[1].en_espera).toBe(false);
    expect(resultado[1].cliente_id).toBe('c-b');
    expect(lista[1].estado_pedido).toBe('Listo para entregar');
  });

  it('devuelve la misma lista si el pedido no esta cargado', () => {
    const lista = [pedido('a')];
    expect(parchearPedido(lista, 'x', { estado_pedido: 'Entregado' })).toBe(lista);
  });
});

describe('revertirParche', () => {
  const anterior = pedido('b', {
    estado_pedido: 'Listo para entregar',
    en_espera: true,
    empleado_entrega_pedido_id: null,
  });
  const cambios: Partial<Pedido> = {
    estado_pedido: 'Entregado',
    en_espera: false,
    empleado_entrega_pedido_id: 'emp-1',
  };

  it('vuelve el pedido a como estaba antes del cambio optimista', () => {
    const lista = parchearPedido([pedido('a'), anterior], 'b', cambios);
    const revertida = revertirParche(lista, anterior, cambios);
    expect(revertida[1].estado_pedido).toBe('Listo para entregar');
    expect(revertida[1].en_espera).toBe(true);
    expect(revertida[1].empleado_entrega_pedido_id).toBeNull();
  });

  it('no pisa un campo que mientras tanto cambio por otro lado', () => {
    const lista = parchearPedido([anterior], 'b', cambios);
    const conTiempoReal = parchearPedido(lista, 'b', { estado_pedido: 'Cancelado' as Pedido['estado_pedido'] });
    const revertida = revertirParche(conTiempoReal, anterior, cambios);
    expect(revertida[0].estado_pedido).toBe('Cancelado');
    expect(revertida[0].en_espera).toBe(true);
  });

  it('no vuelve a agregar un pedido que ya no esta en la lista', () => {
    const lista = [pedido('a')];
    expect(revertirParche(lista, anterior, cambios)).toBe(lista);
  });
});
