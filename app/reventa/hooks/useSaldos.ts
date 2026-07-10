/**
 * Hook para gestión de saldos de clientes
 */

import { useCallback, useEffect, useState, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import type { ReventaPagoAjuste } from '@/types/database';
import { buildSaldoFromCutoff, getGlobalCutoffMs, fetchTodosLosAjustes } from '@/lib/reventa/saldos';

export interface SaldoCliente {
  clienteId: string;
  saldoTotal: number;
  estado: 'a_favor' | 'deuda' | 'al_dia';
  ajustes: ReventaPagoAjuste[];
}

export function useSaldos() {
  const [pagosAjustes, setPagosAjustes] = useState<ReventaPagoAjuste[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Carga todos los ajustes de pago
   */
  const fetchPagosAjustes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPagosAjustes(await fetchTodosLosAjustes(supabase));
    } catch (err) {
      console.error('Error cargando ajustes de pago:', err);
      setError('No se pudo cargar los saldos');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Obtiene el saldo de un cliente específico
   */
  const ajustesByCliente = useMemo(() => {
    const grouped: Record<string, ReventaPagoAjuste[]> = {};
    pagosAjustes.forEach((ajuste) => {
      if (!grouped[ajuste.cliente_id]) grouped[ajuste.cliente_id] = [];
      grouped[ajuste.cliente_id].push(ajuste);
    });
    return grouped;
  }, [pagosAjustes]);
  const globalCutoffMs = useMemo(() => getGlobalCutoffMs(pagosAjustes), [pagosAjustes]);

  const getSaldoCliente = useCallback(
    (clienteId: string): SaldoCliente => {
      const ajustesCliente = ajustesByCliente[clienteId] ?? [];
      const { ajustes: ajustesCalculados, saldoTotal } = buildSaldoFromCutoff(
        ajustesCliente,
        globalCutoffMs
      );

      let estado: 'a_favor' | 'deuda' | 'al_dia';
      if (Math.abs(saldoTotal) < 0.01) {
        estado = 'al_dia';
      } else if (saldoTotal > 0) {
        estado = 'a_favor';
      } else {
        estado = 'deuda';
      }

      return {
        clienteId,
        saldoTotal,
        estado,
        ajustes: ajustesCalculados,
      };
    },
    [ajustesByCliente, globalCutoffMs]
  );

  /**
   * Mapa de saldos por cliente (clienteId -> saldo)
   */
  const saldosMap = useMemo(() => {
    const map: Record<string, number> = {};
    Object.entries(ajustesByCliente).forEach(([clienteId, ajustes]) => {
      map[clienteId] = buildSaldoFromCutoff(ajustes, globalCutoffMs).saldoTotal;
    });
    return map;
  }, [ajustesByCliente, globalCutoffMs]);

  /**
   * Obtiene los ajustes que deben mostrarse en una fecha específica
   */
  const getAjustesPorFecha = useCallback(
    (fecha: string, clienteId?: string) => {
      return pagosAjustes.filter(
        (p) =>
          p.alertar_en_fecha === fecha &&
          (clienteId ? p.cliente_id === clienteId : true)
      );
    },
    [pagosAjustes]
  );

  /**
   * Crea un ajuste manual de saldo
   */
  const crearAjusteManual = useCallback(
    async (params: {
      clienteId: string;
      monto: number;
      nota: string;
      fechaAlerta: string;
      fechaPedido: string;
    }) => {
      try {
        const { error: insertError } = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .insert({
            cliente_id: params.clienteId,
            monto: params.monto,
            nota: params.nota,
            alertar_en_fecha: params.fechaAlerta,
            pedido_fecha: params.fechaPedido,
          });

        if (insertError) throw insertError;

        // Recargar ajustes
        await fetchPagosAjustes();
        return { success: true };
      } catch (err) {
        console.error('Error creando ajuste manual:', err);
        return { success: false, error: 'No se pudo crear el ajuste' };
      }
    },
    [fetchPagosAjustes]
  );

  /**
   * Registra el ajuste automático al confirmar una entrega
   */
  const registrarAjusteEntrega = useCallback(
    async (params: {
      pedidoId?: string | null;
      clienteId: string;
      fechaPedido: string;
      montoPagado: number;
      totalPedido: number;
      saldoPrevio: number;
    }) => {
      const { pedidoId, clienteId, fechaPedido, montoPagado, totalPedido, saldoPrevio } = params;

      // El saldo previo ya viene incorporado en el saldo acumulado del cliente.
      // Para evitar doble conteo, el movimiento del pedido debe ser solo:
      // pago del pedido - total del pedido actual.
      // Con esto, el nuevo saldo queda equivalente a:
      // saldoPrevio + (montoPagado - totalPedido).
      const diferencia = montoPagado - totalPedido;

      // Si pagó exacto (con margen de error de 1 centavo), no crear ajuste
      if (Math.abs(diferencia) < 0.01) {
        return { success: true, diferencia: 0 };
      }

      // Fecha de alerta: día siguiente
      const fechaAlerta = (() => {
        const date = new Date(`${fechaPedido}T00:00:00`);
        date.setDate(date.getDate() + 1);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      })();

      const nota =
        diferencia > 0
          ? `Pagó de más: ${Math.abs(diferencia).toFixed(2)}`
          : `Faltó: ${Math.abs(diferencia).toFixed(2)}`;

      try {
        const { error: insertError } = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .insert({
            pedido_id: pedidoId ?? null,
            cliente_id: clienteId,
            monto: diferencia,
            nota,
            alertar_en_fecha: fechaAlerta,
            pedido_fecha: fechaPedido,
          });

        if (insertError) throw insertError;

        // Recargar ajustes
        await fetchPagosAjustes();
        return { success: true, diferencia };
      } catch (err) {
        console.error('Error registrando ajuste de entrega:', err);
        return { success: false, error: 'No se pudo registrar el ajuste' };
      }
    },
    [fetchPagosAjustes]
  );

  /**
   * Elimina un ajuste
   */
  const eliminarAjuste = useCallback(
    async (ajusteId: string) => {
      try {
        const { error: deleteError } = await (supabase as any)
          .from('reventa_pagos_ajustes')
          .delete()
          .eq('id', ajusteId);

        if (deleteError) throw deleteError;

        // Recargar ajustes
        await fetchPagosAjustes();
        return { success: true };
      } catch (err) {
        console.error('Error eliminando ajuste:', err);
        return { success: false, error: 'No se pudo eliminar el ajuste' };
      }
    },
    [fetchPagosAjustes]
  );

  useEffect(() => {
    void fetchPagosAjustes();
  }, [fetchPagosAjustes]);

  return {
    pagosAjustes,
    saldosMap,
    loading,
    error,
    getSaldoCliente,
    getAjustesPorFecha,
    crearAjusteManual,
    registrarAjusteEntrega,
    eliminarAjuste,
    refetch: fetchPagosAjustes,
  };
}
