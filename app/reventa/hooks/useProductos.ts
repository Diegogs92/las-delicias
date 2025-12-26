/**
 * Hook para gestión de productos de reventa
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ReventaProducto } from '@/types/database';

export function useProductos() {
  const [productos, setProductos] = useState<ReventaProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Carga todos los productos
   */
  const fetchProductos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await (supabase as any)
        .from('reventa_productos')
        .select('*')
        .order('nombre');

      if (fetchError) throw fetchError;
      setProductos(data ?? []);
    } catch (err) {
      console.error('Error cargando productos:', err);
      setError('No se pudo cargar los productos');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Obtiene solo productos activos
   */
  const productosActivos = productos.filter((p) => p.activo !== false);

  /**
   * Obtiene un producto por ID
   */
  const getProducto = useCallback(
    (productoId: string): ReventaProducto | undefined => {
      return productos.find((p) => p.id === productoId);
    },
    [productos]
  );

  /**
   * Suscripción en tiempo real a cambios en productos
   */
  useEffect(() => {
    void fetchProductos();

    const channel = supabase
      .channel('reventa_productos_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reventa_productos',
        },
        () => {
          void fetchProductos();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchProductos]);

  return {
    productos,
    productosActivos,
    loading,
    error,
    getProducto,
    refetch: fetchProductos,
  };
}
