import { describe, expect, it } from 'vitest';
import { esBandejaDeSandwiches, esSeccionSangucheria, filtrarCatalogoPublico } from './catalogoPublico';

const item = (id: string, seccion: string, nombre: string, categoria: string | null = null) => ({ id, seccion, nombre, categoria });

const ITEMS = [
  item('sabores', 'SANGUCHERIA', '3 sabores a elección x 24 unidades'),
  item('triples', 'SANGUCHERIA', 'Jamón y queso', 'Bandeja de triples'),
  item('picada', 'SANGUCHERIA', 'Picada para 4'),
  item('pizza', ' Sangucheria ', 'Pizza muzzarella'),
  item('torta', 'Pastelería', 'Torta de chocolate'),
];

describe('esSeccionSangucheria', () => {
  it('reconoce la sección sin importar mayúsculas ni espacios', () => {
    expect(esSeccionSangucheria('SANGUCHERIA')).toBe(true);
    expect(esSeccionSangucheria(' sangucheria ')).toBe(true);
    expect(esSeccionSangucheria('Pastelería')).toBe(false);
    expect(esSeccionSangucheria(null)).toBe(false);
  });
});

describe('esBandejaDeSandwiches', () => {
  it('reconoce las bandejas de sabores a elección de la Sanguchería', () => {
    expect(esBandejaDeSandwiches(ITEMS[0])).toBe(true);
    expect(esBandejaDeSandwiches(item('x', 'SANGUCHERIA', '2 sabores a eleccion x 16 unidades'))).toBe(true);
  });

  it('reconoce las bandejas de triples por categoría', () => {
    expect(esBandejaDeSandwiches(ITEMS[1])).toBe(true);
  });

  it('no toca picadas, pizzas ni productos de otras secciones', () => {
    expect(esBandejaDeSandwiches(ITEMS[2])).toBe(false);
    expect(esBandejaDeSandwiches(ITEMS[3])).toBe(false);
    expect(esBandejaDeSandwiches(ITEMS[4])).toBe(false);
    expect(esBandejaDeSandwiches(item('x', 'Pastelería', '3 sabores a elección de alfajores'))).toBe(false);
  });
});

describe('filtrarCatalogoPublico', () => {
  it('con Sanguchitos habilitado, salen solo las bandejas de sandwiches', () => {
    expect(filtrarCatalogoPublico(ITEMS, true).map((i) => i.id)).toEqual(['picada', 'pizza', 'torta']);
  });

  it('con Sanguchitos apagado, el catálogo queda igual', () => {
    expect(filtrarCatalogoPublico(ITEMS, false)).toBe(ITEMS);
  });
});
