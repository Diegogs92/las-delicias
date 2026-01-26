'use client';

import { useMemo } from 'react';

interface ProductoConPrecio {
  nombre?: string;
  variedad?: string;
  precio: number;
  categoria?: string | null;
}

export interface AlertaPrecio {
  tipo: 'muy_bajo' | 'muy_alto';
  mensaje: string;
}

export function useAlertasPrecios<T extends ProductoConPrecio>(
  productos: T[],
  getCategoria: (p: T) => string
): Map<string, AlertaPrecio> {
  return useMemo(() => {
    const alertas = new Map<string, AlertaPrecio>();

    const porCategoria = new Map<string, number[]>();
    productos.forEach((p) => {
      const categoria = getCategoria(p);
      const precios = porCategoria.get(categoria) ?? [];
      precios.push(p.precio);
      porCategoria.set(categoria, precios);
    });

    const promedios = new Map<string, number>();
    porCategoria.forEach((precios, categoria) => {
      const promedio = precios.reduce((a, b) => a + b, 0) / precios.length;
      promedios.set(categoria, promedio);
    });

    productos.forEach((p) => {
      const nombre = p.nombre ?? p.variedad ?? '';
      const categoria = getCategoria(p);
      const promedio = promedios.get(categoria) ?? 0;

      if (promedio === 0) return;

      const diferencia = (p.precio - promedio) / promedio;

      if (diferencia < -0.5) {
        alertas.set(nombre, {
          tipo: 'muy_bajo',
          mensaje: `Precio muy bajo para su categoría (${Math.round(diferencia * 100)}% del promedio)`,
        });
      } else if (diferencia > 1) {
        alertas.set(nombre, {
          tipo: 'muy_alto',
          mensaje: `Precio muy alto para su categoría (+${Math.round(diferencia * 100)}% del promedio)`,
        });
      }
    });

    return alertas;
  }, [productos, getCategoria]);
}

export function validarCambioPrecio(
  precioActual: number,
  precioNuevo: number
): { requiereConfirmacion: boolean; mensaje?: string } {
  if (precioActual === 0) {
    return { requiereConfirmacion: false };
  }

  const diferencia = Math.abs(precioNuevo - precioActual) / precioActual;

  if (diferencia > 0.5) {
    const porcentaje = Math.round(diferencia * 100);
    const direccion = precioNuevo > precioActual ? 'aumento' : 'disminución';
    return {
      requiereConfirmacion: true,
      mensaje: `Este cambio representa un ${direccion} del ${porcentaje}%. ¿Confirmar?`,
    };
  }

  return { requiereConfirmacion: false };
}
