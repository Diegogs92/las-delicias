export const CAPACIDAD_PRODUCCION: Record<string, number> = {
  '2025-12-23': 12000,
  '2025-12-24': 12000,
  '2025-12-30': 12000,
  '2025-12-31': 12000,
};

export const FECHAS_CAPACIDAD_DESTACADAS = Object.entries(CAPACIDAD_PRODUCCION).map(([date, capacidad]) => ({
  date,
  capacidad,
  label: formatFechaLargaEs(date),
}));

export const getCapacidadPorFecha = (fecha?: string | null) => {
  if (!fecha) return null;
  return CAPACIDAD_PRODUCCION[fecha] ?? null;
};

export function formatFechaCortaEs(fecha: string) {
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return fecha;
  }
}

export function formatFechaLargaEs(fecha: string) {
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return fecha;
  }
}
