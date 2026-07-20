export function toTitleCase(value: string): string {
  if (!value) return '';

  return value
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      const [firstChar, ...rest] = word;
      return (
        firstChar.toLocaleUpperCase('es-AR') + rest.join('').toLocaleLowerCase('es-AR')
      );
    })
    .join(' ');
}

export function formatCurrency(value: number | null | undefined): string {
  const numeric = Number(value);
  const amount = Number.isFinite(numeric) ? Math.round(numeric) : 0;
  return `$${amount.toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatNumber(value: number | null | undefined): string {
  const numeric = Number(value);
  const amount = Number.isFinite(numeric) ? Math.round(numeric) : 0;
  return amount.toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

const UNIDAD_LABELS: Record<string, string> = { un: 'u', u: 'u', kg: 'kg', gr: 'g', paq: 'paq' };

/** Formatea una cantidad con su unidad de medida (u, kg, g, paq), con decimales solo para kg. */
export function formatCantidadConUnidad(value: number | null | undefined, unidad?: string | null): string {
  const key = String(unidad ?? 'un').trim().toLowerCase();
  const label = UNIDAD_LABELS[key] ?? (key || 'u');
  const numeric = Number(value);
  const amount = Number.isFinite(numeric) ? numeric : 0;
  const decimals = key === 'kg' ? 2 : 0;
  const formatted = amount.toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
  return `${formatted} ${label}`;
}

const NON_DIGIT_PATTERN = /[^\d]/g;
const NON_DECIMAL_PATTERN = /[^\d.,]/g;

export function stripNonDigits(value: string): string {
  return value.replace(NON_DIGIT_PATTERN, '');
}

export function stripNonDigitsAllowDecimal(value: string): string {
  const normalized = value.replace(',', '.');
  const cleaned = normalized.replace(NON_DECIMAL_PATTERN, '');
  let result = '';
  let hasDot = false;

  for (const char of cleaned) {
    if (char >= '0' && char <= '9') {
      result += char;
      continue;
    }
    if (char === '.' && !hasDot) {
      result += '.';
      hasDot = true;
    }
  }

  if (result.startsWith('.')) {
    return `0${result}`;
  }

  return result;
}

export function parseNumberInput(value: string): number {
  const cleaned = stripNonDigits(value);
  return cleaned ? Number(cleaned) : 0;
}

export function formatNumberInput(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '';
  const raw = typeof value === 'number' ? String(value) : value;
  const cleaned = stripNonDigits(raw);
  if (!cleaned) return '';
  return formatNumber(Number(cleaned));
}
