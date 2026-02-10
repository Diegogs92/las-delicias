/**
 * Hook para gestiÃ³n de productos de empleados (mercaderÃ­a)
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type EmpleadoProducto = {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string | null;
  permite_gr?: boolean | null;
  permite_kg?: boolean | null;
  permite_un?: boolean | null;
  permite_paq?: boolean | null;
  activo?: boolean | null;
};

export function useProductosEmpleados() {
  const [productos, setProductos] = useState<EmpleadoProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProductos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await (supabase as any)
        .from('reventa_productos_empleados')
        .select('*')
        .order('nombre');

      if (fetchError) throw fetchError;
      setProductos(data ?? []);
    } catch (err) {
      console.error('Error cargando productos empleados:', err);
      setError('No se pudo cargar los productos');
    } finally {
      setLoading(false);
    }
  }, []);

  const productosActivos = productos.filter((p) => p.activo !== false);

  const getProducto = useCallback(
    (productoId: string): EmpleadoProducto | undefined => {
      return productos.find((p) => p.id === productoId);
    },
    [productos]
  );

  useEffect(() => {
    void fetchProductos();

    const channel = supabase
      .channel('reventa_productos_empleados_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reventa_productos_empleados',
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
