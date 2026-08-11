'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, X, Filter } from 'lucide-react';
import type { FiltrosPrecios, FiltroActualizacion } from '../hooks/useFiltrosPrecios';

interface FiltrosAvanzadosProps {
  filtros: FiltrosPrecios;
  onPrecioMinChange: (valor: number | null) => void;
  onPrecioMaxChange: (valor: number | null) => void;
  onActualizacionChange: (valor: FiltroActualizacion) => void;
  onSoloDesincronizadosChange: (valor: boolean) => void;
  onLimpiar: () => void;
  hayFiltrosActivos: boolean;
  mostrarDesincronizados?: boolean;
}

const FILTROS_ACTUALIZACION: { valor: FiltroActualizacion; label: string }[] = [
  { valor: 'todos', label: 'Todos' },
  { valor: 'hoy', label: 'Hoy' },
  { valor: 'semana', label: 'Esta semana' },
  { valor: 'antiguo', label: '>30 días' },
];

export function FiltrosAvanzados({
  filtros,
  onPrecioMinChange,
  onPrecioMaxChange,
  onActualizacionChange,
  onSoloDesincronizadosChange,
  onLimpiar,
  hayFiltrosActivos,
  mostrarDesincronizados = true,
}: FiltrosAvanzadosProps) {
  const [expandido, setExpandido] = useState(false);

  return (
    <div className="card mb-4">
      <button
        type="button"
        onClick={() => setExpandido(!expandido)}
        className="flex w-full items-center justify-between"
      >
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-brand" />
          <span className="text-sm font-medium text-brand-dark dark:text-white">Filtros avanzados</span>
          {hayFiltrosActivos && (
            <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-white">Activos</span>
          )}
        </div>
        {expandido ? (
          <ChevronUp className="h-4 w-4 text-brand-dark/60 dark:text-dark-text-secondary" />
        ) : (
          <ChevronDown className="h-4 w-4 text-brand-dark/60 dark:text-dark-text-secondary" />
        )}
      </button>

      {expandido && (
        <div className="mt-4 space-y-4 border-t border-brand/10 pt-4 dark:border-dark-border">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-brand-dark dark:text-white">
                Precio mínimo
              </label>
              <input
                type="number"
                value={filtros.precioMin ?? ''}
                onChange={(e) => onPrecioMinChange(e.target.value ? Number(e.target.value) : null)}
                placeholder="Sin mínimo"
                className="w-full rounded-lg border border-brand/20 bg-white px-3 py-2 text-sm text-brand-dark focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-dark-border dark:bg-dark-card dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-brand-dark dark:text-white">
                Precio máximo
              </label>
              <input
                type="number"
                value={filtros.precioMax ?? ''}
                onChange={(e) => onPrecioMaxChange(e.target.value ? Number(e.target.value) : null)}
                placeholder="Sin máximo"
                className="w-full rounded-lg border border-brand/20 bg-white px-3 py-2 text-sm text-brand-dark focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-dark-border dark:bg-dark-card dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-brand-dark dark:text-white">
                Última actualización
              </label>
              <div className="flex flex-wrap gap-1">
                {FILTROS_ACTUALIZACION.map((f) => (
                  <button
                    key={f.valor}
                    type="button"
                    onClick={() => onActualizacionChange(f.valor)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      filtros.actualizacion === f.valor
                        ? 'bg-brand text-white'
                        : 'bg-brand/10 text-brand-dark hover:bg-brand/20 dark:bg-dark-hover dark:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {mostrarDesincronizados && (
              <div>
                <label className="mb-1 block text-xs font-medium text-brand-dark dark:text-white">
                  Sincronización
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-brand/20 px-3 py-2 transition-colors hover:bg-brand/5 dark:border-dark-border dark:hover:bg-dark-hover">
                  <input
                    type="checkbox"
                    checked={filtros.soloDesincronizados}
                    onChange={(e) => onSoloDesincronizadosChange(e.target.checked)}
                    className="h-4 w-4 accent-brand"
                  />
                  <span className="text-sm text-brand-dark dark:text-white">Solo desincronizados</span>
                </label>
              </div>
            )}
          </div>

          {hayFiltrosActivos && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onLimpiar}
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-brand-dark hover:bg-brand/10 dark:text-white dark:hover:bg-dark-hover"
              >
                <X className="h-4 w-4" />
                Limpiar filtros
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
