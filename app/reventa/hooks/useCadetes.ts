/**
 * Hook para gestión de cadetes y sus rendiciones
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ReventaCadete, ReventaRendicionCadete } from '@/types/database';

export interface CadeteOperaciones {
  cadeteId: string;
  cadeteNombre: string;
  entregas: Array<{
    clienteId: string;
    clienteNombre: string;
    total: number;
  }>;
  egresos: {
    insumosCasaCentral: number;
    insumosReventa: number;
    otrosEgresos: number;
    diferenciaAdelantos: number;
    total: number;
  };
  totalRendir: number;
  rendicion?: ReventaRendicionCadete;
}

export function useCadetes() {
  const [cadetes, setCadetes] = useState<ReventaCadete[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Carga todos los cadetes
   */
  const fetchCadetes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await (supabase as any)
        .from('reventa_cadetes')
        .select('*')
        .order('nombre');

      if (fetchError) throw fetchError;
      setCadetes(data ?? []);
    } catch (err) {
      console.error('Error cargando cadetes:', err);
      setError('No se pudo cargar los cadetes');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Crea un nuevo cadete
   */
  const crearCadete = useCallback(
    async (nombre: string) => {
      try {
        const { error: insertError } = await (supabase as any)
          .from('reventa_cadetes')
          .insert({ nombre: nombre.trim() });

        if (insertError) throw insertError;

        await fetchCadetes();
        return { success: true };
      } catch (err) {
        console.error('Error creando cadete:', err);
        return { success: false, error: 'No se pudo crear el cadete' };
      }
    },
    [fetchCadetes]
  );

  /**
   * Actualiza el nombre de un cadete
   */
  const actualizarCadete = useCallback(
    async (id: string, nombre: string) => {
      try {
        const { error: updateError } = await (supabase as any)
          .from('reventa_cadetes')
          .update({ nombre: nombre.trim() })
          .eq('id', id);

        if (updateError) throw updateError;

        await fetchCadetes();
        return { success: true };
      } catch (err) {
        console.error('Error actualizando cadete:', err);
        return { success: false, error: 'No se pudo actualizar el cadete' };
      }
    },
    [fetchCadetes]
  );

  /**
   * Elimina un cadete
   */
  const eliminarCadete = useCallback(
    async (id: string) => {
      try {
        const { error: deleteError } = await (supabase as any)
          .from('reventa_cadetes')
          .delete()
          .eq('id', id);

        if (deleteError) throw deleteError;

        await fetchCadetes();
        return { success: true };
      } catch (err) {
        console.error('Error eliminando cadete:', err);
        return { success: false, error: 'No se pudo eliminar el cadete' };
      }
    },
    [fetchCadetes]
  );

  /**
   * Obtiene las operaciones de todos los cadetes en una fecha
   */
  const getOperacionesPorFecha = useCallback(
    async (fecha: string): Promise<CadeteOperaciones[]> => {
      try {
        // Obtener entregas del día
        const { data: entregasData, error: entregasError } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select(
            'cliente_id, cadete_id, fecha_entrega, monto_pagado, saldo_previo, cliente:reventa_clientes(nombre), reventa_pedido_items(cantidad, reventa_productos(precio))'
          )
          .eq('entregado', true)
          .eq('fecha_entrega', fecha);

        if (entregasError) throw entregasError;

        // Obtener egresos del día
        const { data: egresosData, error: egresosError } = await (supabase as any)
          .from('reventa_egresos')
          .select('cadete_id, concepto, monto, monto_entregado')
          .eq('fecha', fecha);

        if (egresosError && (egresosError as any)?.code !== '42P01') throw egresosError;

        // Obtener ajustes de pago
        const clienteIds = Array.from(
          new Set((entregasData ?? []).map((row: any) => row.cliente_id).filter(Boolean))
        );

        const ajustesMap: Record<string, number> = {};
        if (clienteIds.length > 0) {
          const { data: ajustesData, error: ajustesError } = await (supabase as any)
            .from('reventa_pagos_ajustes')
            .select('cliente_id, monto')
            .eq('pedido_fecha', fecha)
            .in('cliente_id', clienteIds);

          if (ajustesError && (ajustesError as any)?.code !== '42P01') throw ajustesError;

          (ajustesData ?? []).forEach((row: any) => {
            const key = row.cliente_id;
            ajustesMap[key] = (ajustesMap[key] ?? 0) + Number(row.monto ?? 0);
          });
        }

        // Obtener rendiciones existentes
        const { data: rendicionesData, error: rendicionesError } = await (supabase as any)
          .from('reventa_rendiciones_cadetes')
          .select('*')
          .eq('fecha', fecha);

        if (rendicionesError && (rendicionesError as any)?.code !== '42P01') throw rendicionesError;

        const rendicionesMap = new Map(
          (rendicionesData ?? []).map((r: ReventaRendicionCadete) => [r.cadete_id, r])
        );

        // Agrupar por cadete
        const cadeteOpsMap = new Map<string, CadeteOperaciones>();

        // Procesar entregas
        (entregasData ?? []).forEach((entrega: any) => {
          const cadeteId = entrega.cadete_id;
          if (!cadeteId) return;

          if (!cadeteOpsMap.has(cadeteId)) {
            const cadete = cadetes.find((c) => c.id === cadeteId);
            cadeteOpsMap.set(cadeteId, {
              cadeteId,
              cadeteNombre: cadete?.nombre ?? 'Desconocido',
              entregas: [],
              egresos: {
                insumosCasaCentral: 0,
                insumosReventa: 0,
                otrosEgresos: 0,
                diferenciaAdelantos: 0,
                total: 0,
              },
              totalRendir: 0,
              rendicion: undefined,
            });
          }

          const ops = cadeteOpsMap.get(cadeteId)!;
          const items = Array.isArray(entrega.reventa_pedido_items)
            ? entrega.reventa_pedido_items
            : [];
          const total = items.reduce(
            (acc: number, it: any) =>
              acc + Number(it.cantidad ?? 0) * Number(it.reventa_productos?.precio ?? 0),
            0
          );
          const saldoPrevio = Number(entrega.saldo_previo ?? 0);
          const totalEsperado = total - saldoPrevio;
          const ajuste = ajustesMap[entrega.cliente_id] ?? 0;
          const montoPagado =
            entrega.monto_pagado !== undefined && entrega.monto_pagado !== null
              ? Number(entrega.monto_pagado ?? 0)
              : totalEsperado + ajuste;

          ops.entregas.push({
            clienteId: entrega.cliente_id,
            clienteNombre: entrega.cliente?.nombre ?? 'Desconocido',
            total: montoPagado,
          });
        });

        // Procesar egresos
        (egresosData ?? []).forEach((egreso: any) => {
          const cadeteId = egreso.cadete_id;
          if (!cadeteId) return;

          if (!cadeteOpsMap.has(cadeteId)) {
            const cadete = cadetes.find((c) => c.id === cadeteId);
            cadeteOpsMap.set(cadeteId, {
              cadeteId,
              cadeteNombre: cadete?.nombre ?? 'Desconocido',
              entregas: [],
              egresos: {
                insumosCasaCentral: 0,
                insumosReventa: 0,
                otrosEgresos: 0,
                diferenciaAdelantos: 0,
                total: 0,
              },
              totalRendir: 0,
              rendicion: undefined,
            });
          }

          const ops = cadeteOpsMap.get(cadeteId)!;
          const monto = Number(egreso.monto ?? 0);
          const montoEntregado = Number(egreso.monto_entregado ?? egreso.monto ?? 0);
          const diferencia = montoEntregado - monto;

          switch (egreso.concepto) {
            case 'Insumos Casa Central':
              ops.egresos.insumosCasaCentral += monto;
              break;
            case 'Insumos Reventa':
            case 'Insumos Cantina':
              ops.egresos.insumosReventa += monto;
              break;
            case 'Otros egresos':
              ops.egresos.otrosEgresos += monto;
              break;
          }

          ops.egresos.diferenciaAdelantos += diferencia;
        });

        // Calcular totales y agregar rendiciones
        const resultado: CadeteOperaciones[] = [];
        cadeteOpsMap.forEach((ops) => {
          const totalEntregas = ops.entregas.reduce((acc, e) => acc + e.total, 0);
          ops.egresos.total =
            ops.egresos.insumosCasaCentral +
            ops.egresos.insumosReventa +
            ops.egresos.otrosEgresos;
          ops.totalRendir = totalEntregas - ops.egresos.total + ops.egresos.diferenciaAdelantos;
          ops.rendicion = rendicionesMap.get(ops.cadeteId) as ReventaRendicionCadete | undefined;
          resultado.push(ops);
        });

        return resultado;
      } catch (err) {
        console.error('Error obteniendo operaciones de cadetes:', err);
        return [];
      }
    },
    [cadetes]
  );

  /**
   * Registra la rendición de un cadete
   */
  const registrarRendicion = useCallback(
    async (params: {
      cadeteId: string;
      fecha: string;
      montoEsperado: number;
      montoRendido: number;
      notas?: string;
    }) => {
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

        return { success: true };
      } catch (err) {
        console.error('Error registrando rendición:', err);
        return { success: false, error: 'No se pudo registrar la rendición' };
      }
    },
    []
  );

  /**
   * Actualiza una rendición existente
   */
  const actualizarRendicion = useCallback(
    async (
      rendicionId: string,
      params: {
        montoRendido: number;
        notas?: string;
      }
    ) => {
      try {
        const { error: updateError } = await (supabase as any)
          .from('reventa_rendiciones_cadetes')
          .update({
            monto_rendido: params.montoRendido,
            notas: params.notas,
          })
          .eq('id', rendicionId);

        if (updateError) throw updateError;

        return { success: true };
      } catch (err) {
        console.error('Error actualizando rendición:', err);
        return { success: false, error: 'No se pudo actualizar la rendición' };
      }
    },
    []
  );

  useEffect(() => {
    void fetchCadetes();
  }, [fetchCadetes]);

  return {
    cadetes,
    loading,
    error,
    crearCadete,
    actualizarCadete,
    eliminarCadete,
    getOperacionesPorFecha,
    registrarRendicion,
    actualizarRendicion,
    refetch: fetchCadetes,
  };
}
