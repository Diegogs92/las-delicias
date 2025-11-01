export const VARIEDADES = [
  'Ternera y queso',
  'Ternera y verdura',
  'Ternera, huevo y morrones',
  'Jamón cocido y queso',
  'Jamón cocido y roquefort',
  'Jamón crudo y queso',
  'Jamón crudo y ananá',
  'Jamón crudo y palmitos',
  'Pollo y verdura',
  'Pollo, huevo y morrones',
  'Pollo, huevo y aceitunas',
  'Roquefort y nueces',
  'Queso, huevo y morrones',
  'Queso, huevo y aceitunas',
  'Surtidos',
  'Surtidos sin verduras',
] as const;

export const PRECIO_VARIEDAD = 1300;

export type VariedadNombre = (typeof VARIEDADES)[number];
