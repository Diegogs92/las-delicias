'use client';

import { useState, useCallback } from 'react';

export type FiltroActualizacion = 'todos' | 'hoy' | 'semana' | 'antiguo';

export interface FiltrosPrecios {
  precioMin: number | null;
  precioMax: number | null;
  actualizacion: FiltroActualizacion;
  soloDesincronizados: boolean;
}

const FILTROS_INICIALES: FiltrosPrecios = {
  precioMin: null,
  precioMax: null,
  actualizacion: 'todos',
  soloDesincronizados: false,
};

export function useFiltrosPrecios() {
  const [filtros, setFiltros] = useState<FiltrosPrecios>(FILTROS_INICIALES);

  const setPrecioMin = useCallback((valor: number | null) => {
    setFiltros((prev) => ({ ...prev, precioMin: valor }));
  }, []);

  const setPrecioMax = useCallback((valor: number | null) => {
    setFiltros((prev) => ({ ...prev, precioMax: valor }));
  }, []);

  const setActualizacion = useCallback((valor: FiltroActualizacion) => {
    setFiltros((prev) => ({ ...prev, actualizacion: valor }));
  }, []);

  const setSoloDesincronizados = useCallback((valor: boolean) => {
    setFiltros((prev) => ({ ...prev, soloDesincronizados: valor }));
  }, []);

  const limpiarFiltros = useCallback(() => {
    setFiltros(FILTROS_INICIALES);
  }, []);

  const hayFiltrosActivos =
    filtros.precioMin !== null ||
    filtros.precioMax !== null ||
    filtros.actualizacion !== 'todos' ||
    filtros.soloDesincronizados;

  return {
    filtros,
    setPrecioMin,
    setPrecioMax,
    setActualizacion,
    setSoloDesincronizados,
    limpiarFiltros,
    hayFiltrosActivos,
  };
}

export function aplicarFiltrosProducto<
  T extends {
    precio?: number;
    updated_at?: string | null;
  },
>(productos: T[], filtros: FiltrosPrecios, getPrecio: (p: T) => number, getUpdatedAt: (p: T) => string | null): T[] {
  return productos.filter((producto) => {
    const precio = getPrecio(producto);
    const updatedAt = getUpdatedAt(producto);

    if (filtros.precioMin !== null && precio < filtros.precioMin) {
      return false;
    }

    if (filtros.precioMax !== null && precio > filtros.precioMax) {
      return false;
    }

    if (filtros.actualizacion !== 'todos') {
      if (!updatedAt) {
        return filtros.actualizacion === 'antiguo';
      }

      const fecha = new Date(updatedAt);
      const hoy = new Date();
      const diffDays = (hoy.getTime() - fecha.getTime()) / (1000 * 60 * 60 * 24);

      switch (filtros.actualizacion) {
        case 'hoy':
          if (diffDays > 1) return false;
          break;
        case 'semana':
          if (diffDays > 7) return false;
          break;
        case 'antiguo':
          if (diffDays <= 30) return false;
          break;
      }
    }

    return true;
  });
}
