'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { VARIEDADES_CATEGORIZADAS } from '@/lib/variedades';

export type VariedadPrecio = {
  variedad: string;
  precio: number;
  categoria?: string | null;
  destino?: string | null;
  activo?: boolean;
  updated_at?: string | null;
};

export type VariedadPrecioHistorial = {
  variedad: string;
  precio: number;
  cambiado_en?: string | null;
};

export type VariedadCategoria = (typeof VARIEDADES_CATEGORIZADAS)[number]['label'];

export function usePreciosFiestas() {
  const supabaseAny = supabase as any;
  const [precios, setPrecios] = useState<VariedadPrecio[]>([]);
  const [historial, setHistorial] = useState<VariedadPrecioHistorial[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchPrecios = useCallback(async () => {
    setLoading(true);
    try {
      const [preciosRes, historialRes] = await Promise.all([
        supabase
          .from('variedad_precios')
          .select('variedad, precio, updated_at, activo, categoria, destino')
          .eq('activo', true)
          .eq('destino', 'pedidos')
          .order('variedad', { ascending: true }),
        supabase
          .from('variedad_precios_historial')
          .select('variedad, precio, cambiado_en')
          .order('cambiado_en', { ascending: false })
          .limit(40),
      ]);

      if (preciosRes.error) throw preciosRes.error;
      if (preciosRes.data) setPrecios(preciosRes.data as VariedadPrecio[]);

      if (historialRes.error) throw historialRes.error;
      if (historialRes.data) setHistorial(historialRes.data as VariedadPrecioHistorial[]);
    } catch (err) {
      console.error('Error cargando precios de variedades:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPrecios();
  }, [fetchPrecios]);

  useEffect(() => {
    const channel = supabase
      .channel('precios-fiestas-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'variedad_precios' },
        () => void fetchPrecios()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPrecios]);

  const obtenerCategoriaDeVariedad = useCallback((variedad: string): VariedadCategoria => {
    return (
      VARIEDADES_CATEGORIZADAS.find((cat) => cat.opciones.some((op) => op.value === variedad))?.label ??
      (VARIEDADES_CATEGORIZADAS[0]?.label ?? 'Sandwiches')
    );
  }, []);

  const guardarPrecio = useCallback(
    async (variedad: string, precio: number, categoria?: string) => {
      setSaving(true);
      try {
        const categoriaFinal = categoria ?? obtenerCategoriaDeVariedad(variedad);
        const { error } = await supabaseAny
          .from('variedad_precios')
          .update({
            precio: Math.round(precio),
            categoria: categoriaFinal,
            activo: true,
          })
          .eq('variedad', variedad);

        if (error) throw error;
        await fetchPrecios();
      } finally {
        setSaving(false);
      }
    },
    [fetchPrecios, obtenerCategoriaDeVariedad]
  );

  const guardarVariedad = useCallback(
    async (
      variedadOriginal: string,
      datos: {
        variedad: string;
        precio: number;
        categoria: string;
      }
    ) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny
          .from('variedad_precios')
          .update({
            variedad: datos.variedad.trim(),
            precio: Math.round(datos.precio),
            categoria: datos.categoria,
            activo: true,
            destino: 'pedidos',
          })
          .eq('variedad', variedadOriginal);

        if (error) throw error;
        await fetchPrecios();
      } finally {
        setSaving(false);
      }
    },
    [fetchPrecios]
  );

  const eliminar = useCallback(
    async (variedad: string) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny
          .from('variedad_precios')
          .update({ activo: false })
          .eq('variedad', variedad);

        if (error) throw error;
        await fetchPrecios();
      } finally {
        setSaving(false);
      }
    },
    [fetchPrecios]
  );

  const ajusteMasivo = useCallback(
    async (categoria: string, porcentaje: number) => {
      setSaving(true);
      try {
        const productosCategoria = precios.filter((p) => {
          const cat = p.categoria ?? obtenerCategoriaDeVariedad(p.variedad);
          return cat === categoria;
        });

        for (const producto of productosCategoria) {
          const nuevoPrecio = Math.round(producto.precio * (1 + porcentaje / 100));
          await supabaseAny
            .from('variedad_precios')
            .update({ precio: nuevoPrecio })
            .eq('variedad', producto.variedad);
        }

        await fetchPrecios();
      } finally {
        setSaving(false);
      }
    },
    [precios, fetchPrecios, obtenerCategoriaDeVariedad]
  );

  const aplicarPrecioCategoria = useCallback(
    async (categoria: string, precio: number) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny
          .from('variedad_precios')
          .update({ precio: Math.round(precio), activo: true })
          .eq('categoria', categoria)
          .eq('destino', 'pedidos');

        if (error) throw error;
        await fetchPrecios();
      } finally {
        setSaving(false);
      }
    },
    [fetchPrecios]
  );

  const crear = useCallback(
    async (datos: { variedad: string; precio: number; categoria: string }) => {
      setSaving(true);
      try {
        const payload = {
          variedad: datos.variedad.trim(),
          precio: Math.round(datos.precio),
          activo: true,
          categoria: datos.categoria,
          destino: 'pedidos',
        };
        const { error } = await supabaseAny.from('variedad_precios').upsert(payload);
        if (error) throw error;
        await fetchPrecios();
      } finally {
        setSaving(false);
      }
    },
    [fetchPrecios]
  );

  const secciones = useMemo(() => {
    const map = new Map<string, VariedadPrecio[]>();
    precios.forEach((row) => {
      const categoria = row.categoria ?? obtenerCategoriaDeVariedad(row.variedad);
      const entries = map.get(categoria) ?? [];
      entries.push(row);
      map.set(categoria, entries);
    });

    const baseLabels = VARIEDADES_CATEGORIZADAS.map((c) => c.label);
    const baseSet = new Set<string>(baseLabels);
    const otras = Array.from(map.keys())
      .filter((cat) => !baseSet.has(cat))
      .sort((a, b) => a.localeCompare(b, 'es'));

    return [...baseLabels, ...otras].reduce(
      (acc, categoria) => {
        const rows = map.get(categoria);
        if (!rows?.length) return acc;
        acc.push({ categoria, rows });
        return acc;
      },
      [] as Array<{ categoria: string; rows: VariedadPrecio[] }>
    );
  }, [precios, obtenerCategoriaDeVariedad]);

  const categorias = useMemo(() => {
    return secciones.map((s) => ({
      nombre: s.categoria,
      cantidad: s.rows.length,
    }));
  }, [secciones]);

  return {
    precios,
    historial,
    loading,
    saving,
    secciones,
    categorias,
    obtenerCategoriaDeVariedad,
    guardarPrecio,
    guardarVariedad,
    eliminar,
    ajusteMasivo,
    aplicarPrecioCategoria,
    crear,
    refresh: fetchPrecios,
  };
}
