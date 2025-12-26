/**
 * Hook para gestión de rendiciones de cadetes
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ReventaRendicionCadete } from '@/types/database';

export interface RendicionParams {
  cadeteId: string;
  fecha: string;
  montoEsperado: number;
  montoRendido: number;
  notas?: string;
}

export function useRendicionesCadetes() {
  const [rendiciones, setRendiciones] = useState<ReventaRendicionCadete[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Carga todas las rendiciones
   */
  const fetchRendiciones = useCallback(async (fecha?: string) => {
    setLoading(true);
    setError(null);
    try {
      let query = (supabase as any)
        .from('reventa_rendiciones_cadetes')
        .select('*')
        .order('fecha', { ascending: false });

      if (fecha) {
        query = query.eq('fecha', fecha);
      }

      const { data, error: fetchError } = await query;

      if (fetchError) throw fetchError;
      setRendiciones(data ?? []);
    } catch (err) {
      console.error('Error cargando rendiciones de cadetes:', err);
      setError('No se pudo cargar las rendiciones');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Obtiene la rendición de un cadete en una fecha específica
   */
  const getRendicion = useCallback(
    (cadeteId: string, fecha: string): ReventaRendicionCadete | undefined => {
      return rendiciones.find(
        (r) => r.cadete_id === cadeteId && r.fecha === fecha
      );
    },
    [rendiciones]
  );

  /**
   * Verifica si un cadete ya rindió en una fecha
   */
  const yaRendio = useCallback(
    (cadeteId: string, fecha: string): boolean => {
      return rendiciones.some(
        (r) => r.cadete_id === cadeteId && r.fecha === fecha
      );
    },
    [rendiciones]
  );

  /**
   * Registra una rendición de cadete
   */
  const registrarRendicion = useCallback(
    async (params: RendicionParams) => {
      try {
        const { error: insertError } = await (supabase as any)
          .from('reventa_rendiciones_cadetes')
          .insert({
            cadete_id: params.cadeteId,
            fecha: params.fecha,
            monto_esperado: params.montoEsperado,
            monto_rendido: params.montoRendido,
            notas: params.notas,
          });

        if (insertError) throw insertError;

        // Recargar rendiciones
        await fetchRendiciones();
        return { success: true };
      } catch (err) {
        console.error('Error registrando rendición:', err);
        return { success: false, error: 'No se pudo registrar la rendición' };
      }
    },
    [fetchRendiciones]
  );

  /**
   * Actualiza una rendición existente
   */
  const actualizarRendicion = useCallback(
    async (id: string, params: Partial<RendicionParams>) => {
      try {
        const updateData: any = {};
        if (params.montoRendido !== undefined) updateData.monto_rendido = params.montoRendido;
        if (params.notas !== undefined) updateData.notas = params.notas;

        const { error: updateError } = await (supabase as any)
          .from('reventa_rendiciones_cadetes')
          .update(updateData)
          .eq('id', id);

        if (updateError) throw updateError;

        // Recargar rendiciones
        await fetchRendiciones();
        return { success: true };
      } catch (err) {
        console.error('Error actualizando rendición:', err);
        return { success: false, error: 'No se pudo actualizar la rendición' };
      }
    },
    [fetchRendiciones]
  );

  /**
   * Elimina una rendición
   */
  const eliminarRendicion = useCallback(
    async (id: string) => {
      try {
        const { error: deleteError } = await (supabase as any)
          .from('reventa_rendiciones_cadetes')
          .delete()
          .eq('id', id);

        if (deleteError) throw deleteError;

        // Recargar rendiciones
        await fetchRendiciones();
        return { success: true };
      } catch (err) {
        console.error('Error eliminando rendición:', err);
        return { success: false, error: 'No se pudo eliminar la rendición' };
      }
    },
    [fetchRendiciones]
  );

  useEffect(() => {
    void fetchRendiciones();
  }, [fetchRendiciones]);

  return {
    rendiciones,
    loading,
    error,
    getRendicion,
    yaRendio,
    registrarRendicion,
    actualizarRendicion,
    eliminarRendicion,
    refetch: fetchRendiciones,
  };
}
