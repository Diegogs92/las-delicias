export const VARIEDADES = [
  'Ternera y queso',
  'Ternera y verdura',
  'Ternera, huevo y morrones',
  'Jam��n cocido y queso',
  'Jam��n cocido y roquefort',
  'Jam��n crudo y queso',
  'Jam��n crudo y ananǭ',
  'Jam��n crudo y palmitos',
  'Pollo y verdura',
  'Pollo, huevo y morrones',
  'Pollo, huevo y aceitunas',
  'Roquefort y nueces',
  'Queso, huevo y morrones',
  'Queso, huevo y aceitunas',
  'Queso y roquefort',
  'Bocaditos',
  'Picada',
  'Surtidos',
  'Surtidos sin verduras',
] as const;

export const PRECIO_VARIEDAD = 1300;
export const PRECIO_PICADA = 17000;

export type VariedadNombre = (typeof VARIEDADES)[number];

export const PRECIO_VARIEDAD_MAP: Record<VariedadNombre, number> = VARIEDADES.reduce(
  (acc, variedad) => {
    acc[variedad] = PRECIO_VARIEDAD;
    return acc;
  },
  {} as Record<VariedadNombre, number>
);

PRECIO_VARIEDAD_MAP.Picada = PRECIO_PICADA;

export const getPrecioVariedad = (variedad?: VariedadNombre | ''): number =>
  (variedad && PRECIO_VARIEDAD_MAP[variedad as VariedadNombre]) || PRECIO_VARIEDAD;
