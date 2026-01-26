'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type Promocion = {
  id: string;
  producto: string;
  cantidad: number;
  precio: number;
  destino: 'pedidos' | 'salon' | 'reventa';
  activo?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
};

export type DestinoPromo = 'pedidos' | 'salon' | 'reventa';

export function usePromociones() {
  const supabaseAny = supabase as any;
  const [promociones, setPromociones] = useState<Promocion[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchPromociones = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('promociones')
        .select('id, producto, cantidad, precio, destino, updated_at, activo, created_at')
        .eq('activo', true)
        .order('producto', { ascending: true });

      if (error) throw error;
      if (data) setPromociones(data as Promocion[]);
    } catch (err) {
      console.error('Error cargando promociones:', err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPromociones();
  }, [fetchPromociones]);

  useEffect(() => {
    const channel = supabase
      .channel('promociones-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'promociones' }, () =>
        void fetchPromociones()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPromociones]);

  const promocionesPorDestino = useMemo(() => {
    return {
      pedidos: promociones.filter((p) => p.destino === 'pedidos'),
      salon: promociones.filter((p) => p.destino === 'salon'),
      reventa: promociones.filter((p) => p.destino === 'reventa'),
    };
  }, [promociones]);

  const crear = useCallback(
    async (datos: { producto: string; cantidad: number; precio: number; destino: DestinoPromo }) => {
      setSaving(true);
      try {
        const payload = {
          producto: datos.producto.trim(),
          cantidad: Number(datos.cantidad),
          precio: Math.round(datos.precio),
          destino: datos.destino,
          activo: true,
        };

        const { error } = await supabaseAny.from('promociones').insert(payload);
        if (error) throw error;
        await fetchPromociones();
      } finally {
        setSaving(false);
      }
    },
    [fetchPromociones]
  );

  const actualizar = useCallback(
    async (
      id: string,
      datos: { producto?: string; cantidad?: number; precio?: number; destino?: DestinoPromo }
    ) => {
      setSaving(true);
      try {
        const payload: Record<string, unknown> = {};
        if (datos.producto !== undefined) payload.producto = datos.producto.trim();
        if (datos.cantidad !== undefined) payload.cantidad = Number(datos.cantidad);
        if (datos.precio !== undefined) payload.precio = Math.round(datos.precio);
        if (datos.destino !== undefined) payload.destino = datos.destino;

        const { error } = await supabaseAny.from('promociones').update(payload).eq('id', id);
        if (error) throw error;
        await fetchPromociones();
      } finally {
        setSaving(false);
      }
    },
    [fetchPromociones]
  );

  const eliminar = useCallback(
    async (id: string) => {
      setSaving(true);
      try {
        const { error } = await supabaseAny.from('promociones').update({ activo: false }).eq('id', id);
        if (error) throw error;
        await fetchPromociones();
      } finally {
        setSaving(false);
      }
    },
    [fetchPromociones]
  );

  return {
    promociones,
    promocionesPorDestino,
    loading,
    saving,
    crear,
    actualizar,
    eliminar,
    refresh: fetchPromociones,
  };
}
