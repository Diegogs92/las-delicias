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

export const rangoTurnoRetiro = (value?: string | null): string => RANGO_POR_VALOR[normalizeHoraRetiro(value)] ?? '';

/** "Mediodía (11 a 13 hs)". Sin rango conocido, igual que formatHoraRetiroDisplay. */
export const formatTurnoConRango = (value?: string | null): string => {
  const etiqueta = formatHoraRetiroDisplay(value);
  const rango = rangoTurnoRetiro(value);
  return rango ? `${etiqueta} (${rango})` : etiqueta;
};
