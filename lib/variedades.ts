export type VariedadCategoria = 'Sandwiches' | 'Bocaditos' | 'Picadas';

export const VARIEDADES_CATEGORIZADAS = [
  {
    label: 'Sandwiches',
    opciones: [
      { value: 'Ternera y queso' },
      { value: 'Ternera y verdura' },
      { value: 'Ternera, huevo y morrones' },
      { value: 'Jamón cocido y queso' },
      { value: 'Jamón cocido y roquefort' },
      { value: 'Jamón crudo y queso' },
      { value: 'Jamón crudo y ananá' },
      { value: 'Jamón crudo y palmitos' },
      { value: 'Pollo y verdura', label: 'Pollo y verduras' },
      { value: 'Pollo, huevo y morrones' },
      { value: 'Pollo, huevo y aceitunas' },
      { value: 'Roquefort y nueces', veggie: true },
      { value: 'Queso, huevo y morrones', veggie: true },
      { value: 'Queso, huevo y aceitunas', veggie: true },
      { value: 'Queso y roquefort', veggie: true },
      { value: 'Surtidos' },
      { value: 'Surtidos sin verduras' },
    ],
  },
  {
    label: 'Bocaditos',
    opciones: [{ value: 'Bocaditos' }],
  },
  {
    label: 'Picadas',
    opciones: [{ value: 'Picada' }],
  },
] as const;

export type VariedadNombre = string;

export const VARIEDADES: VariedadNombre[] = VARIEDADES_CATEGORIZADAS.flatMap((categoria) =>
  categoria.opciones.map((opcion) => opcion.value)
);

export const PRECIO_VARIEDAD = 1300;
export const PRECIO_PICADA = 17000;

export const PRECIO_VARIEDAD_MAP: Record<VariedadNombre, number> = VARIEDADES.reduce((acc, variedad) => {
  acc[variedad] = PRECIO_VARIEDAD;
  return acc;
}, {} as Record<VariedadNombre, number>);

PRECIO_VARIEDAD_MAP.Picada = PRECIO_PICADA;

export type PrecioVariedadOverrides = Partial<Record<VariedadNombre, number>>;

export const buildPrecioVariedadMap = (overrides?: PrecioVariedadOverrides) => {
  if (!overrides) return { ...PRECIO_VARIEDAD_MAP };
  const mapa = { ...PRECIO_VARIEDAD_MAP };
  Object.entries(overrides).forEach(([key, value]) => {
    if (!key || typeof value !== 'number') return;
    mapa[key as VariedadNombre] = Math.max(1, Math.round(value));
  });
  return mapa;
};

export const getPrecioVariedad = (variedad?: VariedadNombre | '', overrides?: PrecioVariedadOverrides): number => {
  const mapa = overrides ? buildPrecioVariedadMap(overrides) : PRECIO_VARIEDAD_MAP;
  const precio = variedad ? mapa[variedad as VariedadNombre] : undefined;
  return Number.isFinite(Number(precio)) ? Number(precio) : PRECIO_VARIEDAD;
};

export const getCategoriaBase = (variedad?: VariedadNombre | null): VariedadCategoria => {
  if (!variedad) return 'Sandwiches';
  const categoria = VARIEDADES_CATEGORIZADAS.find((cat) => cat.opciones.some((op) => op.value === variedad));
  if (categoria) return categoria.label as VariedadCategoria;
  return 'Sandwiches';
};
