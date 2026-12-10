import { describe, expect, it } from 'vitest';
import { buscarClientes, existeClienteConNombre, telefonoClienteValido } from './clientesBusqueda';

const CLIENTES = [
  { id: '1', apellido_nombre: 'García, Ana', telefono: '3815551234' },
  { id: '2', apellido_nombre: 'Pérez Juan', telefono: null },
  { id: '3', apellido_nombre: 'Gómez Marta', telefono: '3815559999' },
] as any[];

describe('buscarClientes', () => {
  it('sin texto no devuelve nada', () => {
    expect(buscarClientes(CLIENTES, '  ')).toEqual([]);
  });

  it('ignora mayúsculas y tildes', () => {
    expect(buscarClientes(CLIENTES, 'garcia').map((c) => c.id)).toEqual(['1']);
    expect(buscarClientes(CLIENTES, 'PEREZ').map((c) => c.id)).toEqual(['2']);
  });

  it('busca por teléfono', () => {
    expect(buscarClientes(CLIENTES, '5559').map((c) => c.id)).toEqual(['3']);
  });

  it('exige todas las palabras', () => {
    expect(buscarClientes(CLIENTES, 'ana garcia').map((c) => c.id)).toEqual(['1']);
    expect(buscarClientes(CLIENTES, 'ana perez')).toEqual([]);
  });

  it('limita los resultados', () => {
    const muchos = Array.from({ length: 30 }, (_, i) => ({ id: String(i), apellido_nombre: `Cliente ${i}`, telefono: null }));
    expect(buscarClientes(muchos as any[], 'cliente', 8)).toHaveLength(8);
  });
});

describe('existeClienteConNombre', () => {
  it('detecta el nombre exacto sin importar tildes ni mayúsculas', () => {
    expect(existeClienteConNombre(CLIENTES, 'perez juan')).toBe(true);
    expect(existeClienteConNombre(CLIENTES, 'Perez')).toBe(false);
  });
});

describe('telefonoClienteValido', () => {
  it('pide al menos 6 dígitos', () => {
    expect(telefonoClienteValido('')).toBe(false);
    expect(telefonoClienteValido('12345')).toBe(false);
    expect(telefonoClienteValido('3815551234')).toBe(true);
  });
});
