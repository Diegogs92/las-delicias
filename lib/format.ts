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
