'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { PRECIO_VARIEDAD_MAP, VariedadNombre, getPrecioVariedad } from '@/lib/variedades';
import { useToast } from './useToast';

type VariedadPrecioRow = {
  variedad?: string | null;
  precio?: number | null;
};

type OpcionesPrecioVariedades = {
  /**
   * Filtra por `variedad_precios.destino` ('pedidos', 'salon', 'reventa'...).
   * Sin este valor se traen todas las filas activas, que es el comportamiento
   * del formulario de /pedidos y no cambia.
   */
  destino?: string;
};

export const usePrecioVariedades = ({ destino }: OpcionesPrecioVariedades = {}) => {
  const { showToast } = useToast();
  const [precios, setPrecios] = useState<Record<VariedadNombre, number>>(PRECIO_VARIEDAD_MAP);
  const [loading, setLoading] = useState(false);

  const mapearPrecios = useCallback((rows: VariedadPrecioRow[]) => {
    const base = { ...PRECIO_VARIEDAD_MAP };
    rows.forEach((row) => {
      const nombre = row.variedad as VariedadNombre | undefined;
      const precio = Number(row.precio ?? 0);
      if (!nombre || !Number.isFinite(precio) || precio <= 0) return;
      base[nombre] = Math.round(precio);
    });
    return base;
  }, []);

  const fetchPrecios = useCallback(async () => {
    setLoading(true);
    try {
      let consulta = supabase.from('variedad_precios').select('variedad, precio').eq('activo', true);
      if (destino) consulta = consulta.eq('destino', destino);
      const { data, error } = await consulta;
      if (error) throw error;
      if (Array.isArray(data)) {
        setPrecios(mapearPrecios(data));
      }
    } catch (err) {
      console.error('Error cargando precios de variedades:', err);
      showToast('No se pudieron cargar los precios vigentes.', 'error');
    } finally {
      setLoading(false);
    }
  }, [destino, mapearPrecios, showToast]);

  useEffect(() => {
    void fetchPrecios();
  }, [fetchPrecios]);

  useEffect(() => {
    const channel = supabase
      .channel('variedad-precios-watch')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'variedad_precios' },
        () => {
          void fetchPrecios();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPrecios]);

  const resolverPrecio = useCallback(
    (variedad?: VariedadNombre | '') => getPrecioVariedad(variedad, precios),
    [precios]
  );

  return { precios, getPrecio: resolverPrecio, loading, refresh: fetchPrecios };
};
