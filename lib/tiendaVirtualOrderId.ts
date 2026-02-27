const ORDER_ID_REGEX = /^ped-\d{6}$/i;

const randomSixDigits = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');

export const isSixDigitOrderId = (value: string) => ORDER_ID_REGEX.test(String(value || '').trim());

export const generateSixDigitOrderId = (takenIds?: Iterable<string>) => {
  const taken = new Set<string>();
  if (takenIds) {
    for (const id of takenIds) {
      taken.add(String(id).trim().toLowerCase());
    }
  }

  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = `ped-${randomSixDigits()}`;
    if (!taken.has(candidate)) return candidate;
  }

  const fallback = `ped-${String(Date.now() % 1_000_000).padStart(6, '0')}`;
  if (!taken.has(fallback)) return fallback;

  const alt = `ped-${String((Date.now() + Math.floor(Math.random() * 999)) % 1_000_000).padStart(6, '0')}`;
  return alt;
};

export const ensureSixDigitOrderId = (candidate: string | null | undefined, takenIds?: Iterable<string>) => {
  const normalized = String(candidate || '').trim().toLowerCase();
  const taken = new Set<string>();
  if (takenIds) {
    for (const id of takenIds) {
      taken.add(String(id).trim().toLowerCase());
    }
  }

  if (isSixDigitOrderId(normalized) && !taken.has(normalized)) {
    return normalized;
  }

  return generateSixDigitOrderId(taken);
};
