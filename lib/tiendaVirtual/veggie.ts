import { VARIEDADES_CATEGORIZADAS } from '@/lib/variedades';

/**
 * Las variedades que llegan de la base no traen la marca veggie: se reconocen
 * por nombre contra el catálogo base. Una variedad nueva se marca agregándola
 * allí con `veggie: true`.
 */
const clave = (nombre: string) =>
  nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const VEGGIES = new Set(
  VARIEDADES_CATEGORIZADAS.flatMap((categoria) =>
    categoria.opciones.filter((opcion) => 'veggie' in opcion && opcion.veggie).map((opcion) => clave(opcion.value))
  )
);

export const esVariedadVeggie = (nombre: string): boolean => VEGGIES.has(clave(nombre));
