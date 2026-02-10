'use client';

import { useMemo } from 'react';
import type { VariedadPrecio } from './usePreciosFiestas';
import type { ProductoUnificado, ReventaPrecio, SalonPrecio, EmpleadoPrecio } from './usePreciosCatalogo';

export interface PreciosStats {
  totalFiestas: number;
  totalReventa: number;
  totalSalon: number;
  totalEmpleados: number;
  promedioMargenSalon: number;
  actualizadosHoy: number;
  actualizadosSemana: number;
  sinActualizar30Dias: ProductoUnificado[];
  productosDesincronizados: ProductoUnificado[];
  preciosAtipicos: {
    producto: string;
    tipo: 'fiestas' | 'reventa' | 'salon' | 'empleados';
    precio: number;
    promedio: number;
    diferencia: number;
  }[];
}

function esHoy(fecha: string | null | undefined): boolean {
  if (!fecha) return false;
  const hoy = new Date();
  const fechaDate = new Date(fecha);
  return (
    fechaDate.getDate() === hoy.getDate() &&
    fechaDate.getMonth() === hoy.getMonth() &&
    fechaDate.getFullYear() === hoy.getFullYear()
  );
}

function esEstaSemana(fecha: string | null | undefined): boolean {
  if (!fecha) return false;
  const hoy = new Date();
  const fechaDate = new Date(fecha);
  const diffTime = hoy.getTime() - fechaDate.getTime();
  const diffDays = diffTime / (1000 * 60 * 60 * 24);
  return diffDays <= 7;
}

function esMasDe30Dias(fecha: string | null | undefined): boolean {
  if (!fecha) return true;
  const hoy = new Date();
  const fechaDate = new Date(fecha);
  const diffTime = hoy.getTime() - fechaDate.getTime();
  const diffDays = diffTime / (1000 * 60 * 60 * 24);
  return diffDays > 30;
}

function calcularPreciosAtipicos(
  productos: { nombre: string; precio: number; categoria: string }[],
  tipo: 'fiestas' | 'reventa' | 'salon' | 'empleados'
) {
  const porCategoria = new Map<string, number[]>();

  productos.forEach((p) => {
    const precios = porCategoria.get(p.categoria) ?? [];
    precios.push(p.precio);
    porCategoria.set(p.categoria, precios);
  });

  const promedios = new Map<string, number>();
  porCategoria.forEach((precios, categoria) => {
    const promedio = precios.reduce((a, b) => a + b, 0) / precios.length;
    promedios.set(categoria, promedio);
  });

  return productos
    .filter((p) => {
      const promedio = promedios.get(p.categoria) ?? 0;
      if (promedio === 0) return false;
      const diferencia = Math.abs(p.precio - promedio) / promedio;
      return diferencia > 0.5;
    })
    .map((p) => {
      const promedio = promedios.get(p.categoria) ?? 0;
      return {
        producto: p.nombre,
        tipo,
        precio: p.precio,
        promedio: Math.round(promedio),
        diferencia: Math.round(((p.precio - promedio) / promedio) * 100),
      };
    });
}

export function usePreciosStats(
  preciosFiestas: VariedadPrecio[],
  preciosReventa: ReventaPrecio[],
  preciosSalon: SalonPrecio[],
  preciosEmpleados: EmpleadoPrecio[],
  productosCatalogo: ProductoUnificado[]
): PreciosStats {
  return useMemo(() => {
    const totalFiestas = preciosFiestas.length;
    const totalReventa = preciosReventa.length;
    const totalSalon = preciosSalon.length;
    const totalEmpleados = preciosEmpleados.length;

    const productosConMargen = productosCatalogo.filter(
      (p) => p.diferenciaPorcentual !== null && p.diferenciaPorcentual !== undefined
    );
    const promedioMargenSalon =
      productosConMargen.length > 0
        ? Math.round(
            productosConMargen.reduce((acc, p) => acc + (p.diferenciaPorcentual ?? 0), 0) /
              productosConMargen.length
          )
        : 0;

    let actualizadosHoy = 0;
    let actualizadosSemana = 0;

    preciosFiestas.forEach((p) => {
      if (esHoy(p.updated_at)) actualizadosHoy++;
      if (esEstaSemana(p.updated_at)) actualizadosSemana++;
    });

    preciosReventa.forEach((p) => {
      if (esHoy(p.updated_at)) actualizadosHoy++;
      if (esEstaSemana(p.updated_at)) actualizadosSemana++;
    });

    preciosSalon.forEach((p) => {
      if (esHoy(p.updated_at)) actualizadosHoy++;
      if (esEstaSemana(p.updated_at)) actualizadosSemana++;
    });

    preciosEmpleados.forEach((p) => {
      if (esHoy(p.updated_at)) actualizadosHoy++;
      if (esEstaSemana(p.updated_at)) actualizadosSemana++;
    });

    const sinActualizar30Dias = productosCatalogo.filter((p) => {
      const fechaReventa = p.reventa?.updated_at;
      const fechaSalon = p.salon?.updated_at;
      return esMasDe30Dias(fechaReventa) && esMasDe30Dias(fechaSalon);
    });

    const productosDesincronizados = productosCatalogo.filter(
      (p) => (p.reventa && !p.salon) || (!p.reventa && p.salon)
    );

    const atipicosReventa = calcularPreciosAtipicos(
      preciosReventa.map((p) => ({ nombre: p.nombre, precio: p.precio, categoria: p.categoria ?? 'Sin categoría' })),
      'reventa'
    );

    const atipicosSalon = calcularPreciosAtipicos(
      preciosSalon.map((p) => ({ nombre: p.nombre, precio: p.precio, categoria: p.categoria ?? 'Sin categoría' })),
      'salon'
    );

    const atipicosFiestas = calcularPreciosAtipicos(
      preciosFiestas.map((p) => ({ nombre: p.variedad, precio: p.precio, categoria: p.categoria ?? 'Sin categoría' })),
      'fiestas'
    );

    const atipicosEmpleados = calcularPreciosAtipicos(
      preciosEmpleados.map((p) => ({ nombre: p.nombre, precio: p.precio, categoria: p.categoria ?? 'Sin categoría' })),
      'empleados'
    );

    const preciosAtipicos = [...atipicosReventa, ...atipicosSalon, ...atipicosFiestas, ...atipicosEmpleados];

    return {
      totalFiestas,
      totalReventa,
      totalSalon,
      totalEmpleados,
      promedioMargenSalon,
      actualizadosHoy,
      actualizadosSemana,
      sinActualizar30Dias,
      productosDesincronizados,
      preciosAtipicos,
    };
  }, [preciosFiestas, preciosReventa, preciosSalon, preciosEmpleados, productosCatalogo]);
}
