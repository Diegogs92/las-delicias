'use client';

import { X, Percent, Tag, Trash2 } from 'lucide-react';

interface BarraSeleccionProps {
  count: number;
  onAjustarPorcentaje: () => void;
  onCambiarCategoria: () => void;
  onEliminar: () => void;
  onDeseleccionar: () => void;
  disabled?: boolean;
}

export function BarraSeleccion({
  count,
  onAjustarPorcentaje,
  onCambiarCategoria,
  onEliminar,
  onDeseleccionar,
  disabled,
}: BarraSeleccionProps) {
  if (count === 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 transform">
      <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-white px-4 py-3 shadow-xl dark:border-dark-border dark:bg-dark-card">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
            {count}
          </span>
          <span className="text-sm font-medium text-primary-dark dark:text-white">seleccionados</span>
        </div>

        <div className="h-6 w-px bg-primary/20 dark:bg-dark-border" />

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAjustarPorcentaje}
            disabled={disabled}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-primary-dark transition-colors hover:bg-primary/10 disabled:opacity-50 dark:text-white dark:hover:bg-dark-hover"
            title="Ajustar porcentaje"
          >
            <Percent className="h-4 w-4" />
            <span className="hidden sm:inline">Ajustar %</span>
          </button>
          <button
            type="button"
            onClick={onCambiarCategoria}
            disabled={disabled}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-primary-dark transition-colors hover:bg-primary/10 disabled:opacity-50 dark:text-white dark:hover:bg-dark-hover"
            title="Cambiar categoría"
          >
            <Tag className="h-4 w-4" />
            <span className="hidden sm:inline">Categoría</span>
          </button>
          <button
            type="button"
            onClick={onEliminar}
            disabled={disabled}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-900/20"
            title="Eliminar seleccionados"
          >
            <Trash2 className="h-4 w-4" />
            <span className="hidden sm:inline">Eliminar</span>
          </button>
        </div>

        <div className="h-6 w-px bg-primary/20 dark:bg-dark-border" />

        <button
          type="button"
          onClick={onDeseleccionar}
          className="rounded-lg p-1.5 text-primary-dark/60 transition-colors hover:bg-primary/10 hover:text-primary-dark dark:text-dark-text-secondary dark:hover:bg-dark-hover dark:hover:text-white"
          title="Deseleccionar todo"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
