import type { Cliente } from '@/types/database';

type ClienteBuscable = Pick<Cliente, 'id' | 'apellido_nombre' | 'telefono'>;

const MIN_DIGITOS_TELEFONO = 6;

/** Minúsculas y sin tildes, para comparar lo que tipea la persona. */
const normalizar = (texto: string | null | undefined): string =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[,.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Clientes que coinciden con todas las palabras escritas (en nombre o teléfono). */
export function buscarClientes<T extends ClienteBuscable>(clientes: T[], texto: string, limite = 8): T[] {
  const palabras = normalizar(texto).split(' ').filter(Boolean);
  if (palabras.length === 0) return [];
  return clientes
    .filter((c) => {
      const campo = `${normalizar(c.apellido_nombre)} ${String(c.telefono ?? '')}`;
      return palabras.every((p) => campo.includes(p));
    })
    .slice(0, limite);
}

/** ¿Ya hay un cliente con exactamente este nombre? */
export function existeClienteConNombre(clientes: ClienteBuscable[], nombre: string): boolean {
  const buscado = normalizar(nombre);
  return buscado !== '' && clientes.some((c) => normalizar(c.apellido_nombre) === buscado);
}

/** El celular es obligatorio para un cliente nuevo: solo dígitos, al menos 6. */
export const telefonoClienteValido = (telefono: string): boolean =>
  telefono.replace(/\D/g, '').length >= MIN_DIGITOS_TELEFONO;
