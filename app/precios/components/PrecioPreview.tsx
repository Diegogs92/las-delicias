'use client';

import { formatCurrency } from '@/lib/format';

interface PrecioPreviewProps {
  precioAnterior: number;
  precioNuevo: number;
  className?: string;
}

export function PrecioPreview({ precioAnterior, precioNuevo, className }: PrecioPreviewProps) {
  const cambio = precioNuevo - precioAnterior;
  const porcentaje = precioAnterior > 0 ? Math.round((cambio / precioAnterior) * 100) : 0;

  if (cambio === 0) {
    return (
      <span className={`text-sm text-primary-dark/60 dark:text-dark-text-secondary ${className ?? ''}`}>
        Sin cambios
      </span>
    );
  }

  const isPositive = cambio > 0;

  return (
    <div className={`flex items-center gap-2 text-sm ${className ?? ''}`}>
      <span className="text-primary-dark/60 dark:text-dark-text-secondary">
        {formatCurrency(precioAnterior)}
      </span>
      <span className="text-primary-dark/40 dark:text-dark-text-secondary">→</span>
      <span
        className={
          isPositive
            ? 'font-medium text-green-600 dark:text-green-400'
            : 'font-medium text-red-600 dark:text-red-400'
        }
      >
        {formatCurrency(precioNuevo)}
      </span>
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          isPositive
            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
            : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
        }`}
      >
        {isPositive ? '+' : ''}
        {porcentaje}%
      </span>
    </div>
  );
}
