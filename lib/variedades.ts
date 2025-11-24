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

export type PrecioVariedadOverrides = Partial<Record<VariedadNombre, number>>;

export const buildPrecioVariedadMap = (overrides?: PrecioVariedadOverrides) => {
  if (!overrides) return { ...PRECIO_VARIEDAD_MAP };
  const mapa = { ...PRECIO_VARIEDAD_MAP };
  Object.entries(overrides).forEach(([key, value]) => {
    if (!key || typeof value !== 'number') return;
    if ((PRECIO_VARIEDAD_MAP as Record<string, number>)[key] === undefined) return;
    mapa[key as VariedadNombre] = Math.max(1, Math.round(value));
  });
  return mapa;
};

export const getPrecioVariedad = (variedad?: VariedadNombre | '', overrides?: PrecioVariedadOverrides): number => {
  const mapa = overrides ? buildPrecioVariedadMap(overrides) : PRECIO_VARIEDAD_MAP;
  const precio = variedad ? mapa[variedad as VariedadNombre] : undefined;
  return Number.isFinite(Number(precio)) ? Number(precio) : PRECIO_VARIEDAD;
};
