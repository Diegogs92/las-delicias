const normalizeString = (value?: string | null) => {
  if (!value) return '';
  return value
    .trim()
    .toLocaleLowerCase('es-AR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
};

export const RETIRO_TURNOS = [
  { label: 'Mañana', value: '09:00:00' },
  { label: 'Mediodía', value: '12:00:00' },
  { label: 'Tarde', value: '18:00:00' },
] as const;

const VALUE_BY_LABEL = RETIRO_TURNOS.reduce<Record<string, string>>((acc, turno) => {
  acc[normalizeString(turno.label)] = turno.value;
  return acc;
}, {});

const LABEL_BY_VALUE = RETIRO_TURNOS.reduce<Record<string, string>>((acc, turno) => {
  acc[turno.value] = turno.label;
  return acc;
}, {});

export const normalizeHoraRetiro = (value?: string | null): string => {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';

  if (LABEL_BY_VALUE[trimmed]) {
    return trimmed;
  }

  const labelMatch = VALUE_BY_LABEL[normalizeString(trimmed)];
  if (labelMatch) {
    return labelMatch;
  }

  return trimmed;
};

export const formatHoraRetiroDisplay = (value?: string | null): string => {
  if (!value) return '';
  const normalized = normalizeHoraRetiro(value);

  if (LABEL_BY_VALUE[normalized]) {
    return LABEL_BY_VALUE[normalized];
  }

  if (value.length >= 5 && value.includes(':')) {
    return value.substring(0, 5);
  }

  return value;
};

// Rango que se le muestra al cliente. El pedido se guarda con el valor del turno
// (09:00, 12:00, 18:00); el rango es solo para leerlo. Mismos horarios que las
// franjas del resto de la tienda (lib/tiendaVirtual/franjas.ts).
const RANGO_POR_VALOR: Record<string, string> = {
  '09:00:00': '9 a 11 hs',
  '12:00:00': '11 a 13 hs',
  '18:00:00': '16:30 a 19 hs',
};

// Días con horario reducido: el local atiende de 7 a 17 hs, así que la tarde
// termina a las 17. Se indexa por mes-día ('MM-DD') para que valga todos los años.
const HORARIO_ESPECIAL: Record<string, { atencion: string; rangos: Record<string, string> }> = {
  '12-24': { atencion: '7 a 17 hs', rangos: { '18:00:00': '13 a 17 hs' } },
  '12-31': { atencion: '7 a 17 hs', rangos: { '18:00:00': '13 a 17 hs' } },
};

const especialDe = (fecha?: string | null) => {
  const match = /^\d{4}-(\d{2}-\d{2})/.exec(fecha ?? '');
  return match ? HORARIO_ESPECIAL[match[1]] : undefined;
};

/** Horario de atención del local ese día si es especial ("7 a 17 hs"); si no, null. */
export const horarioAtencionEspecial = (fecha?: string | null): string | null =>
  especialDe(fecha)?.atencion ?? null;

/** Rango del turno; con `fecha` (YYYY-MM-DD) respeta los días de horario especial. */
export const rangoTurnoRetiro = (value?: string | null, fecha?: string | null): string => {
  const turno = normalizeHoraRetiro(value);
  return especialDe(fecha)?.rangos[turno] ?? RANGO_POR_VALOR[turno] ?? '';
};

/** "Mediodía (11 a 13 hs)". Sin rango conocido, igual que formatHoraRetiroDisplay. */
export const formatTurnoConRango = (value?: string | null, fecha?: string | null): string => {
  const etiqueta = formatHoraRetiroDisplay(value);
  const rango = rangoTurnoRetiro(value, fecha);
  return rango ? `${etiqueta} (${rango})` : etiqueta;
};
