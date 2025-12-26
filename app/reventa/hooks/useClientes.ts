/**
 * Hook para gestión de clientes de reventa
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ReventaCliente } from '@/types/database';

const ordenarClientes = (lista: ReventaCliente[]) =>
  [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));

export function useClientes() {
  const [clientes, setClientes] = useState<ReventaCliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Carga todos los clientes
   */
  const fetchClientes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await (supabase as any)
        .from('reventa_clientes')
        .select('*')
        .order('nombre');

      if (fetchError) throw fetchError;
      setClientes(ordenarClientes(data ?? []));
    } catch (err) {
      console.error('Error cargando clientes de reventa:', err);
      setError('No se pudo cargar la lista de clientes');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Crea un nuevo cliente
   */
  const crearCliente = useCallback(
    async (nombre: string) => {
      try {
        const { error: insertError } = await (supabase as any)
          .from('reventa_clientes')
          .insert({ nombre: nombre.trim() });

        if (insertError) throw insertError;

        await fetchClientes();
        return { success: true };
      } catch (err) {
        console.error('Error creando cliente:', err);
        return { success: false, error: 'No se pudo crear el cliente' };
      }
    },
    [fetchClientes]
  );

  /**
   * Actualiza el nombre de un cliente
   */
  const actualizarCliente = useCallback(
    async (id: string, nombre: string) => {
      try {
        const { error: updateError } = await (supabase as any)
          .from('reventa_clientes')
          .update({ nombre: nombre.trim() })
          .eq('id', id);

        if (updateError) throw updateError;

        await fetchClientes();
        return { success: true };
      } catch (err) {
        console.error('Error actualizando cliente:', err);
        return { success: false, error: 'No se pudo actualizar el cliente' };
      }
    },
    [fetchClientes]
  );

  /**
   * Elimina un cliente
   */
  const eliminarCliente = useCallback(
    async (id: string) => {
      try {
        const { error: deleteError } = await (supabase as any)
          .from('reventa_clientes')
          .delete()
          .eq('id', id);

        if (deleteError) throw deleteError;

        await fetchClientes();
        return { success: true };
      } catch (err) {
        console.error('Error eliminando cliente:', err);
        return { success: false, error: 'No se pudo eliminar el cliente' };
      }
    },
    [fetchClientes]
  );

  /**
   * Bloquea un cliente por deuda
   */
  const bloquearCliente = useCallback(
    async (id: string, razon: string) => {
      try {
        const { error: updateError } = await (supabase as any)
          .from('reventa_clientes')
          .update({
            bloqueado: true,
            bloqueado_razon: razon,
            bloqueado_at: new Date().toISOString(),
          })
          .eq('id', id);

        if (updateError) throw updateError;

        await fetchClientes();
        return { success: true };
      } catch (err) {
        console.error('Error bloqueando cliente:', err);
        return { success: false, error: 'No se pudo bloquear el cliente' };
      }
    },
    [fetchClientes]
  );

  /**
   * Desbloquea un cliente
   */
  const desbloquearCliente = useCallback(
    async (id: string) => {
      try {
        const { error: updateError } = await (supabase as any)
          .from('reventa_clientes')
          .update({
            bloqueado: false,
            bloqueado_razon: null,
            bloqueado_at: null,
          })
          .eq('id', id);

        if (updateError) throw updateError;

        await fetchClientes();
        return { success: true };
      } catch (err) {
        console.error('Error desbloqueando cliente:', err);
        return { success: false, error: 'No se pudo desbloquear el cliente' };
      }
    },
    [fetchClientes]
  );

  /**
   * Verifica si un cliente puede recibir entregas
   */
  const puedeEntregar = useCallback(
    (clienteId: string): boolean => {
      const cliente = clientes.find((c) => c.id === clienteId);
      return !cliente?.bloqueado;
    },
    [clientes]
  );

  /**
   * Obtiene un cliente por ID
   */
  const getCliente = useCallback(
    (clienteId: string): ReventaCliente | undefined => {
      return clientes.find((c) => c.id === clienteId);
    },
    [clientes]
  );

  useEffect(() => {
    void fetchClientes();
  }, [fetchClientes]);

  return {
    clientes,
    loading,
    error,
    crearCliente,
    actualizarCliente,
    eliminarCliente,
    bloquearCliente,
    desbloquearCliente,
    puedeEntregar,
    getCliente,
    refetch: fetchClientes,
  };
}
