import { describe, expect, it } from 'vitest';
import {
  agregarUnidades,
  cambiarCantidad,
  claveLinea,
  lineasDesdeSeleccion,
  quitarLinea,
  totalesSeleccion,
  unidadesDeVariedad,
  type SeleccionSanguchitos,
} from './seleccionSanguchitos';

const BLANCO = 'Miga blanco';
const NEGRO = 'Miga negro';

const seleccionCon = (...lineas: Array<[string, string, number]>): SeleccionSanguchitos =>
  Object.fromEntries(
    lineas.map(([variedad, pan, cantidad]) => [claveLinea(variedad, pan), { variedad, pan, cantidad }])
  );

describe('agregarUnidades', () => {
  it('el primer agregado deja la línea en 8 unidades', () => {
    expect(agregarUnidades({}, 'Jamón y queso', BLANCO)).toEqual(seleccionCon(['Jamón y queso', BLANCO, 8]));
  });

  it('agregar la misma variedad con el mismo pan suma de a 8 en la misma línea', () => {
    const una = agregarUnidades({}, 'Lomito', NEGRO);
    const dos = agregarUnidades(una, 'Lomito', NEGRO);
    expect(dos).toEqual(seleccionCon(['Lomito', NEGRO, 16]));
  });

  it('la misma variedad con otro pan es una línea distinta', () => {
    const resultado = agregarUnidades(seleccionCon(['Lomito', BLANCO, 8]), 'Lomito', NEGRO);
    expect(Object.keys(resultado)).toHaveLength(2);
    expect(resultado[claveLinea('Lomito', NEGRO)].cantidad).toBe(8);
    expect(resultado[claveLinea('Lomito', BLANCO)].cantidad).toBe(8);
  });

  it('no pasa de 96 por línea', () => {
    const inicial = seleccionCon(['Lomito', BLANCO, 96]);
    expect(agregarUnidades(inicial, 'Lomito', BLANCO)).toEqual(inicial);
  });

  it('no crea una línea nueva cuando ya hay el máximo de líneas', () => {
    const llena = seleccionCon(...Array.from({ length: 12 }, (_, i): [string, string, number] => [`Variedad ${i}`, BLANCO, 8]));
    expect(agregarUnidades(llena, 'Otra', BLANCO)).toEqual(llena);
    // Pero sí puede seguir sumando a una línea que ya existe.
    expect(agregarUnidades(llena, 'Variedad 0', BLANCO)[claveLinea('Variedad 0', BLANCO)].cantidad).toBe(16);
  });

  it('no muta la selección original', () => {
    const inicial = seleccionCon(['Lomito', BLANCO, 8]);
    agregarUnidades(inicial, 'Lomito', BLANCO);
    expect(inicial[claveLinea('Lomito', BLANCO)].cantidad).toBe(8);
  });
});

describe('cambiarCantidad', () => {
  const clave = claveLinea('Lomito', BLANCO);

  it('suma y resta de a 8 sobre una línea existente', () => {
    const inicial = seleccionCon(['Lomito', BLANCO, 16]);
    expect(cambiarCantidad(inicial, clave, 1)[clave].cantidad).toBe(24);
    expect(cambiarCantidad(inicial, clave, -1)[clave].cantidad).toBe(8);
  });

  it('al restar por debajo de 8 la línea sale del pedido', () => {
    const resultado = cambiarCantidad(seleccionCon(['Lomito', BLANCO, 8]), clave, -1);
    expect(clave in resultado).toBe(false);
  });

  it('no pasa de 96', () => {
    const inicial = seleccionCon(['Lomito', BLANCO, 96]);
    expect(cambiarCantidad(inicial, clave, 1)).toEqual(inicial);
  });

  it('una línea que no existe no cambia nada', () => {
    expect(cambiarCantidad({}, clave, 1)).toEqual({});
    expect(cambiarCantidad({}, clave, -1)).toEqual({});
  });
});

describe('quitarLinea', () => {
  it('saca la línea sin tocar las demás', () => {
    const inicial = seleccionCon(['Lomito', BLANCO, 8], ['Lomito', NEGRO, 16]);
    const resultado = quitarLinea(inicial, claveLinea('Lomito', BLANCO));
    expect(resultado).toEqual(seleccionCon(['Lomito', NEGRO, 16]));
  });
});

describe('lineasDesdeSeleccion', () => {
  it('arma las líneas del pedido en el orden en que se agregaron', () => {
    const seleccion = seleccionCon(['Lomito', NEGRO, 16], ['Jamón y queso', BLANCO, 8]);
    expect(lineasDesdeSeleccion(seleccion)).toEqual([
      { variedad: 'Lomito', tipoPan: NEGRO, cantidad: 16 },
      { variedad: 'Jamón y queso', tipoPan: BLANCO, cantidad: 8 },
    ]);
  });

  it('una selección vacía no genera líneas', () => {
    expect(lineasDesdeSeleccion({})).toEqual([]);
  });
});

describe('unidadesDeVariedad', () => {
  it('suma las unidades de una variedad en todos los panes', () => {
    const seleccion = seleccionCon(['Lomito', BLANCO, 8], ['Lomito', NEGRO, 16], ['Jamón y queso', BLANCO, 24]);
    expect(unidadesDeVariedad(seleccion, 'Lomito')).toBe(24);
    expect(unidadesDeVariedad(seleccion, 'Otra')).toBe(0);
  });
});

describe('totalesSeleccion', () => {
  const precios = { Lomito: 1500, 'Jamón y queso': 1300 };

  it('suma unidades, líneas y total con los precios vigentes', () => {
    const seleccion = seleccionCon(['Lomito', BLANCO, 16], ['Jamón y queso', BLANCO, 8]);
    expect(totalesSeleccion(seleccion, precios)).toEqual({
      unidades: 24,
      lineas: 2,
      total: 16 * 1500 + 8 * 1300,
    });
  });

  it('una variedad sin precio vigente aporta 0 al total', () => {
    expect(totalesSeleccion(seleccionCon(['Fantasma', BLANCO, 8]), precios)).toEqual({
      unidades: 8,
      lineas: 1,
      total: 0,
    });
  });

  it('una selección vacía da todo en cero', () => {
    expect(totalesSeleccion({}, precios)).toEqual({ unidades: 0, lineas: 0, total: 0 });
  });
});
