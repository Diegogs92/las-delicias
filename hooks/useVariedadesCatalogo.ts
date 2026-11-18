'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  VARIEDADES_CATEGORIZADAS,
  getCategoriaBase,
  type VariedadCategoria,
  type VariedadNombre,
} from '@/lib/variedades';
import { useToast } from './useToast';

type VariedadRow = {
  variedad?: string | null;
  categoria?: string | null;
  activo?: boolean | null;
};

export type CategoriaVariedad = {
  label: VariedadCategoria;
  opciones: { value: VariedadNombre; label?: string; veggie?: boolean }[];
};

const ORDEN_CATEGORIAS: VariedadCategoria[] = ['Sandwiches', 'Bocaditos', 'Picadas'];

const buildBaseCategorias = (): CategoriaVariedad[] =>
  (VARIEDADES_CATEGORIZADAS as unknown as CategoriaVariedad[]).map((cat) => ({
    label: cat.label,
    opciones: cat.opciones.map((op) => ({ ...op })),
  }));

type OpcionesVariedadesCatalogo = {
  /**
   * Filtra por `variedad_precios.destino`. Sin este valor se traen todas las
   * filas activas, que es el comportamiento del formulario de /pedidos.
   */
  destino?: string;
};

export const useVariedadesCatalogo = ({ destino }: OpcionesVariedadesCatalogo = {}) => {
  const { showToast } = useToast();
  const [categorias, setCategorias] = useState<CategoriaVariedad[]>(() => buildBaseCategorias());
  const [categoriaPorVariedad, setCategoriaPorVariedad] = useState<Record<string, VariedadCategoria>>({});
  const [loading, setLoading] = useState(false);

  const mapear = useCallback((rows: VariedadRow[]) => {
    const grupos = new Map<VariedadCategoria, CategoriaVariedad>();

    // Inicializar grupos para mantener el orden conocido
    ORDEN_CATEGORIAS.forEach((cat) => {
      grupos.set(cat, { label: cat, opciones: [] });
    });

    rows.forEach((row) => {
      const variedad = (row.variedad || '').trim();
      if (!variedad) return;
      const categoria = (row.categoria as VariedadCategoria | null) || getCategoriaBase(variedad);
      const existente = grupos.get(categoria) || { label: categoria, opciones: [] };
      existente.opciones.push({ value: variedad });
      grupos.set(categoria, existente);
    });

    const resultado = Array.from(grupos.values())
      .filter((cat) => cat.opciones.length > 0)
      .map((cat) => ({
        ...cat,
        opciones: cat.opciones.sort((a, b) => a.value.localeCompare(b.value, 'es')),
      }));

    const mapa = rows.reduce((acc, row) => {
      const variedad = (row.variedad || '').trim();
      if (!variedad) return acc;
      const categoria = (row.categoria as VariedadCategoria | null) || getCategoriaBase(variedad);
      acc[variedad] = categoria;
      return acc;
    }, {} as Record<string, VariedadCategoria>);

    return { resultado, mapa };
  }, []);

  const fetchVariedades = useCallback(async () => {
    setLoading(true);
    try {
      let consulta = supabase.from('variedad_precios').select('variedad, categoria, activo').eq('activo', true);
      if (destino) consulta = consulta.eq('destino', destino);
      const { data, error } = await consulta;
      if (error) throw error;
      if (Array.isArray(data)) {
        const { resultado, mapa } = mapear(data as VariedadRow[]);
        setCategorias(resultado.length > 0 ? resultado : buildBaseCategorias());
        setCategoriaPorVariedad(mapa);
      }
    } catch (err) {
      console.error('Error cargando variedades:', err);
      showToast('No se pudieron cargar las variedades actualizadas.', 'error');
      setCategorias(buildBaseCategorias());
    } finally {
      setLoading(false);
    }
  }, [destino, mapear, showToast]);

  useEffect(() => {
    void fetchVariedades();
  }, [fetchVariedades]);

  useEffect(() => {
    const channel = supabase
      .channel('variedad-catalogo-watch')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'variedad_precios' },
        () => void fetchVariedades()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchVariedades]);

  const categoriasOrdenadas = useMemo(() => {
    return [...categorias].sort(
      (a, b) => ORDEN_CATEGORIAS.indexOf(a.label) - ORDEN_CATEGORIAS.indexOf(b.label)
    );
  }, [categorias]);

  return {
    categoriasVariedad: categoriasOrdenadas,
    categoriaPorVariedad,
    loading,
    refresh: fetchVariedades,
  };
};
