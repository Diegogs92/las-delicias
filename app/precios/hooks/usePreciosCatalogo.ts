'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type ReventaPrecio = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  activo?: boolean;
  updated_at?: string | null;
};

export type SalonPrecio = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  codigo_barras?: string | null;
  activo?: boolean;
  updated_at?: string | null;
};

export type EmpleadoPrecio = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  activo?: boolean;
  updated_at?: string | null;
};

export type ProductoUnificado = {
  nombre: string;
  reventa?: ReventaPrecio;
  salon?: SalonPrecio;
  empleados?: EmpleadoPrecio;
  categoria: string;
  diferenciaPorcentual: number | null;
};

export type ReventaHistorial = {
  producto_id: string;
  precio: number;
  cambiado_en?: string | null;
  reventa_productos?: { nombre?: string | null } | null;
};

export type EmpleadosHistorial = {
  producto_id: string;
  precio: number;
  cambiado_en?: string | null;
  reventa_productos_empleados?: { nombre?: string | null } | null;
};

export function usePreciosCatalogo() {
  const supabaseAny = supabase as any;
  const [preciosReventa, setPreciosReventa] = useState<ReventaPrecio[]>([]);
  const [preciosSalon, setPreciosSalon] = useState<SalonPrecio[]>([]);
  const [preciosEmpleados, setPreciosEmpleados] = useState<EmpleadoPrecio[]>([]);
  const [historial, setHistorial] = useState<ReventaHistorial[]>([]);
  const [historialEmpleados, setHistorialEmpleados] = useState<EmpleadosHistorial[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchReventa = useCallback(async () => {
    const [preciosRes, historialRes] = await Promise.all([
      supabase
        .from('reventa_productos')
        .select('id, nombre, precio, categoria, permite_gr, permite_kg, permite_un, permite_paq, updated_at, activo')
        .eq('activo', true)
        .order('nombre'),
      supabase
        .from('reventa_productos_historial')
        .select('producto_id, precio, cambiado_en, reventa_productos(nombre)')
        .order('cambiado_en', { ascending: false })
        .limit(40),
    ]);

    if (preciosRes.error) throw preciosRes.error;
    if (preciosRes.data) setPreciosReventa(preciosRes.data as ReventaPrecio[]);

    if (historialRes.error) throw historialRes.error;
    if (historialRes.data) setHistorial(historialRes.data as ReventaHistorial[]);
  }, []);

  const fetchSalon = useCallback(async () => {
    const { data, error } = await supabase
      .from('reventa_productos_salon')
      .select('id, nombre, precio, categoria, permite_gr, permite_kg, permite_un, permite_paq, updated_at, activo')
      .eq('activo', true)
      .order('nombre');

    if (error) throw error;
    if (data) setPreciosSalon(data as SalonPrecio[]);
  }, []);

  const fetchEmpleados = useCallback(async () => {
    const [preciosRes, historialRes] = await Promise.all([
      supabase
        .from('reventa_productos_empleados')
        .select('id, nombre, precio, categoria, permite_gr, permite_kg, permite_un, permite_paq, updated_at, activo')
        .eq('activo', true)
        .order('nombre'),
      supabase
        .from('reventa_productos_empleados_historial')
        .select('producto_id, precio, cambiado_en, reventa_productos_empleados(nombre)')
        .order('cambiado_en', { ascending: false })
        .limit(40),
    ]);

    if (preciosRes.error) throw preciosRes.error;
    if (preciosRes.data) setPreciosEmpleados(preciosRes.data as EmpleadoPrecio[]);

    if (historialRes.error) throw historialRes.error;
    if (historialRes.data) setHistorialEmpleados(historialRes.data as EmpleadosHistorial[]);
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([fetchReventa(), fetchSalon(), fetchEmpleados()]);
    } catch (err) {
      console.error('Error cargando catálogo:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [fetchReventa, fetchSalon, fetchEmpleados]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const channel = supabase
      .channel('precios-catalogo-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_productos' },
        () => void fetchReventa()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_productos_salon' },
        () => void fetchSalon()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_productos_empleados' },
        () => void fetchEmpleados()
      )
      .subscribe();

    return () => {
      void supabaseAny.removeChannel(channel);
    };
  }, [fetchReventa, fetchSalon, fetchEmpleados]);

  const productos = useMemo<ProductoUnificado[]>(() => {
    const map = new Map<string, ProductoUnificado>();

    preciosReventa.forEach((item) => {
      map.set(item.nombre, {
        nombre: item.nombre,
        reventa: item,
        categoria: item.categoria ?? 'Sin categoría',
        diferenciaPorcentual: null,
      });
    });

    preciosSalon.forEach((item) => {
      const existing = map.get(item.nombre);
      if (existing) {
        existing.salon = item;
        if (existing.reventa && item.precio > 0) {
          existing.diferenciaPorcentual = Math.round(
            ((item.precio - existing.reventa.precio) / existing.reventa.precio) * 100
          );
        }
      } else {
        map.set(item.nombre, {
          nombre: item.nombre,
          salon: item,
          categoria: item.categoria ?? 'Sin categoría',
          diferenciaPorcentual: null,
        });
      }
    });

    preciosEmpleados.forEach((item) => {
      const existing = map.get(item.nombre);
      if (existing) {
        existing.empleados = item;
      } else {
        map.set(item.nombre, {
          nombre: item.nombre,
          empleados: item,
          categoria: item.categoria ?? 'Sin categoría',
          diferenciaPorcentual: null,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [preciosReventa, preciosSalon, preciosEmpleados]);

  const secciones = useMemo(() => {
    const map = new Map<string, ProductoUnificado[]>();

    productos.forEach((p) => {
      const categoria = p.categoria;
      const entries = map.get(categoria) ?? [];
      entries.push(p);
      map.set(categoria, entries);
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'es'))
      .map(([categoria, rows]) => ({ categoria, rows }));
  }, [productos]);

  const categorias = useMemo(() => {
    return secciones.map((s) => ({
      nombre: s.categoria,
      cantidad: s.rows.length,
    }));
  }, [secciones]);

  const guardarPrecioReventa = useCallback(
    async (id: string, precio: number) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny
          .from('reventa_productos')
          .update({ precio: Math.round(precio) })
          .eq('id', id);

        if (error) throw error;
        await fetchReventa();
      } finally {
        setSaving(false);
      }
    },
    [fetchReventa]
  );

  const guardarPrecioSalon = useCallback(
    async (id: string, precio: number) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny
          .from('reventa_productos_salon')
          .update({ precio: Math.round(precio) })
          .eq('id', id);

        if (error) throw error;
        await fetchSalon();
      } finally {
        setSaving(false);
      }
    },
    [fetchSalon]
  );

  const guardarPrecioEmpleados = useCallback(
    async (id: string, precio: number) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny
          .from('reventa_productos_empleados')
          .update({ precio: Math.round(precio) })
          .eq('id', id);

        if (error) throw error;
        await fetchEmpleados();
      } finally {
        setSaving(false);
      }
    },
    [fetchEmpleados]
  );

  const guardarProducto = useCallback(
    async (
      producto: ProductoUnificado,
      datos: {
        nombre: string;
        precioReventa?: number;
        precioSalon?: number;
        precioEmpleados?: number;
        categoria: string;
        permite_gr: boolean;
        permite_kg: boolean;
        permite_un: boolean;
        permite_paq: boolean;
      }
    ) => {
      setSaving(true);
      try {
        if (producto.reventa) {
          const { error } = await supabaseAny
            .from('reventa_productos')
            .update({
              nombre: datos.nombre.trim(),
              precio: datos.precioReventa ? Math.round(datos.precioReventa) : producto.reventa.precio,
              categoria: datos.categoria,
              permite_gr: datos.permite_gr,
              permite_kg: datos.permite_kg,
              permite_un: datos.permite_un,
              permite_paq: datos.permite_paq,
            })
            .eq('id', producto.reventa.id);
          if (error) throw error;
        }

        if (producto.salon) {
          const { error } = await supabaseAny
            .from('reventa_productos_salon')
            .update({
              nombre: datos.nombre.trim(),
              precio: datos.precioSalon ? Math.round(datos.precioSalon) : producto.salon.precio,
              categoria: datos.categoria,
              permite_gr: datos.permite_gr,
              permite_kg: datos.permite_kg,
              permite_un: datos.permite_un,
              permite_paq: datos.permite_paq,
            })
            .eq('id', producto.salon.id);
          if (error) throw error;
        }

        if (producto.empleados) {
          const { error } = await supabaseAny
            .from('reventa_productos_empleados')
            .update({
              nombre: datos.nombre.trim(),
              precio: datos.precioEmpleados ? Math.round(datos.precioEmpleados) : producto.empleados.precio,
              categoria: datos.categoria,
              permite_gr: datos.permite_gr,
              permite_kg: datos.permite_kg,
              permite_un: datos.permite_un,
              permite_paq: datos.permite_paq,
            })
            .eq('id', producto.empleados.id);
          if (error) throw error;
        }

        await fetchAll();
      } finally {
        setSaving(false);
      }
    },
    [fetchAll]
  );

  const eliminarReventa = useCallback(
    async (id: string) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny.from('reventa_productos').update({ activo: false }).eq('id', id);
        if (error) throw error;
        await fetchReventa();
      } finally {
        setSaving(false);
      }
    },
    [fetchReventa]
  );

  const eliminarSalon = useCallback(
    async (id: string) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny.from('reventa_productos_salon').update({ activo: false }).eq('id', id);
        if (error) throw error;
        await fetchSalon();
      } finally {
        setSaving(false);
      }
    },
    [fetchSalon]
  );

  const eliminarEmpleados = useCallback(
    async (id: string) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny.from('reventa_productos_empleados').update({ activo: false }).eq('id', id);
        if (error) throw error;
        await fetchEmpleados();
      } finally {
        setSaving(false);
      }
    },
    [fetchEmpleados]
  );

  const eliminarAmbos = useCallback(
    async (producto: ProductoUnificado) => {
      setSaving(true);
      try {
        if (producto.reventa) {
          await supabaseAny.from('reventa_productos').update({ activo: false }).eq('id', producto.reventa.id);
        }
        if (producto.salon) {
          await supabaseAny.from('reventa_productos_salon').update({ activo: false }).eq('id', producto.salon.id);
        }
        if (producto.empleados) {
          await supabaseAny.from('reventa_productos_empleados').update({ activo: false }).eq('id', producto.empleados.id);
        }
        await fetchAll();
      } finally {
        setSaving(false);
      }
    },
    [fetchAll]
  );

  const ajusteMasivoReventa = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = preciosReventa.filter((p) => p.categoria === categoria);

        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await supabaseAny.from('reventa_productos').update({ precio: nuevoPrecio }).eq('id', producto.id);
        }

        await fetchReventa();
      } finally {
        setSaving(false);
      }
    },
    [preciosReventa, fetchReventa]
  );

  const ajusteMasivoSalon = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = preciosSalon.filter((p) => p.categoria === categoria);

        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await supabaseAny.from('reventa_productos_salon').update({ precio: nuevoPrecio }).eq('id', producto.id);
        }

        await fetchSalon();
      } finally {
        setSaving(false);
      }
    },
    [preciosSalon, fetchSalon]
  );

  const ajusteMasivoEmpleados = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = preciosEmpleados.filter((p) => p.categoria === categoria);

        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await supabaseAny.from('reventa_productos_empleados').update({ precio: nuevoPrecio }).eq('id', producto.id);
        }

        await fetchEmpleados();
      } finally {
        setSaving(false);
      }
    },
    [preciosEmpleados, fetchEmpleados]
  );

  const copiarReventaASalon = useCallback(
    async (margenPorcentaje: number) => {
      setSaving(true);
      try {
        for (const reventa of preciosReventa) {
          const nuevoPrecio = Math.round(reventa.precio * (1 + margenPorcentaje / 100));
          const salonExistente = preciosSalon.find((s) => s.nombre === reventa.nombre);

          if (salonExistente) {
            await supabaseAny
              .from('reventa_productos_salon')
              .update({ precio: nuevoPrecio })
              .eq('id', salonExistente.id);
          } else {
            await supabaseAny.from('reventa_productos_salon').insert({
              nombre: reventa.nombre,
              precio: nuevoPrecio,
              categoria: reventa.categoria,
              permite_gr: reventa.permite_gr,
              permite_kg: reventa.permite_kg,
              permite_un: reventa.permite_un,
              permite_paq: reventa.permite_paq,
              activo: true,
            });
          }
        }

        await fetchAll();
      } finally {
        setSaving(false);
      }
    },
    [preciosReventa, preciosSalon, fetchAll]
  );

  const crear = useCallback(
    async (datos: {
      nombre: string;
      precioReventa?: number;
      precioSalon?: number;
      precioEmpleados?: number;
      categoria: string;
      permite_gr: boolean;
      permite_kg: boolean;
      permite_un: boolean;
      permite_paq: boolean;
      enReventa: boolean;
      enSalon: boolean;
      enEmpleados: boolean;
    }) => {
      setSaving(true);
      try {
        if (datos.enReventa && datos.precioReventa) {
          const { error } = await supabaseAny.from('reventa_productos').upsert(
            {
              nombre: datos.nombre.trim(),
              precio: Math.round(datos.precioReventa),
              categoria: datos.categoria,
              permite_gr: datos.permite_gr,
              permite_kg: datos.permite_kg,
              permite_un: datos.permite_un,
              permite_paq: datos.permite_paq,
              activo: true,
            },
            { onConflict: 'nombre' }
          );
          if (error) throw error;
        }

        if (datos.enSalon && datos.precioSalon) {
          const { error } = await supabaseAny.from('reventa_productos_salon').upsert(
            {
              nombre: datos.nombre.trim(),
              precio: Math.round(datos.precioSalon),
              categoria: datos.categoria,
              permite_gr: datos.permite_gr,
              permite_kg: datos.permite_kg,
              permite_un: datos.permite_un,
              permite_paq: datos.permite_paq,
              activo: true,
            },
            { onConflict: 'nombre' }
          );
          if (error) throw error;
        }

        if (datos.enEmpleados && datos.precioEmpleados) {
          const { error } = await supabaseAny.from('reventa_productos_empleados').upsert(
            {
              nombre: datos.nombre.trim(),
              precio: Math.round(datos.precioEmpleados),
              categoria: datos.categoria,
              permite_gr: datos.permite_gr,
              permite_kg: datos.permite_kg,
              permite_un: datos.permite_un,
              permite_paq: datos.permite_paq,
              activo: true,
            },
            { onConflict: 'nombre' }
          );
          if (error) throw error;
        }

        await fetchAll();
      } finally {
        setSaving(false);
      }
    },
    [fetchAll]
  );

  const renombrarCategoria = useCallback(
    async (categoriaActual: string, categoriaNueva: string) => {
      setSaving(true);
      try {
        await supabaseAny
          .from('reventa_productos')
          .update({ categoria: categoriaNueva })
          .eq('categoria', categoriaActual);

        await supabaseAny
          .from('reventa_productos_salon')
          .update({ categoria: categoriaNueva })
          .eq('categoria', categoriaActual);

        await supabaseAny
          .from('reventa_productos_empleados')
          .update({ categoria: categoriaNueva })
          .eq('categoria', categoriaActual);

        await fetchAll();
      } finally {
        setSaving(false);
      }
    },
    [fetchAll]
  );

  return {
    productos,
    preciosReventa,
    preciosSalon,
    preciosEmpleados,
    historial,
    historialEmpleados,
    loading,
    saving,
    secciones,
    categorias,
    guardarPrecioReventa,
    guardarPrecioSalon,
    guardarPrecioEmpleados,
    guardarProducto,
    eliminarReventa,
    eliminarSalon,
    eliminarEmpleados,
    eliminarAmbos,
    ajusteMasivoReventa,
    ajusteMasivoSalon,
    ajusteMasivoEmpleados,
    copiarReventaASalon,
    crear,
    renombrarCategoria,
    refresh: fetchAll,
  };
}
