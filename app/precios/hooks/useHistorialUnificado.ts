'use client';

import { useMemo } from 'react';
import type { VariedadPrecioHistorial } from './usePreciosFiestas';
import type { ReventaHistorial, EmpleadosHistorial } from './usePreciosCatalogo';

export type CambioUnificado = {
  id: string;
  tipo: 'fiestas' | 'reventa' | 'empleados';
  producto: string;
  precio: number;
  fecha: string | null;
};

export function useHistorialUnificado(
  historialFiestas: VariedadPrecioHistorial[],
  historialReventa: ReventaHistorial[],
  historialEmpleados: EmpleadosHistorial[]
): CambioUnificado[] {
  return useMemo(() => {
    const cambiosFiestas: CambioUnificado[] = historialFiestas.map((h, idx) => ({
      id: `fiestas-${h.variedad}-${idx}`,
      tipo: 'fiestas',
      producto: h.variedad,
      precio: h.precio,
      fecha: h.cambiado_en ?? null,
    }));

    const cambiosReventa: CambioUnificado[] = historialReventa.map((h, idx) => ({
      id: `reventa-${h.producto_id}-${idx}`,
      tipo: 'reventa',
      producto: h.reventa_productos?.nombre ?? 'Producto desconocido',
      precio: h.precio,
      fecha: h.cambiado_en ?? null,
    }));

    const cambiosEmpleados: CambioUnificado[] = historialEmpleados.map((h, idx) => ({
      id: `empleados-${h.producto_id}-${idx}`,
      tipo: 'empleados',
      producto: h.reventa_productos_empleados?.nombre ?? 'Producto desconocido',
      precio: h.precio,
      fecha: h.cambiado_en ?? null,
    }));

    const todos = [...cambiosFiestas, ...cambiosReventa, ...cambiosEmpleados];

    return todos.sort((a, b) => {
      if (!a.fecha && !b.fecha) return 0;
      if (!a.fecha) return 1;
      if (!b.fecha) return -1;
      return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
    });
  }, [historialFiestas, historialReventa, historialEmpleados]);
}
