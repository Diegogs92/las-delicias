/**
 * Nombres de sección y categoría del catálogo de la tienda virtual.
 *
 * Son texto libre: se pueden elegir los existentes o escribir uno nuevo. Para
 * no partir una sección en dos ("Navidad" y "NAVIDAD"), un nombre que coincide
 * con uno existente sin importar mayúsculas ni espacios usa el existente; uno
 * nuevo se guarda en mayúsculas, como el resto del catálogo.
 */

const clave = (nombre: string) => nombre.trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-AR');

export function existeNombre(existentes: readonly string[], nombre: string): boolean {
  const buscado = clave(nombre);
  return existentes.some((existente) => clave(existente) === buscado);
}

export function normalizarNombreCatalogo(existentes: readonly string[], nombre: string): string {
  const buscado = clave(nombre);
  if (!buscado) return '';
  return existentes.find((existente) => clave(existente) === buscado) ?? buscado;
}
