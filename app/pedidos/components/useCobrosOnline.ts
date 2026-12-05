'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchConSesion } from '@/lib/auth/sesionCliente';
import { contarConSaldoPendiente, type OrdenCobro } from '@/lib/tiendaVirtual/cobrosSanguchitos';
import { SANGUCHITOS_HABILITADO } from '@/lib/tiendaVirtual/featureFlags';
import { usePagosPedidosReales } from './SanguchitosCobros';

const REFRESCO_ORDENES_MS = 60_000;

/**
 * Datos de la vista "Cobros" de /pedidos: las ordenes de Sanguchitos de
 * la tienda (API protegida por sesion), el pago de sus pedidos reales y el
 * alias de transferencia para el recordatorio.
 *
 * Carga una vez al montar (el contador de la pestaña lo necesita aunque la
 * vista no este abierta) y, con la vista abierta, refresca cada minuto.
 */
export function useCobrosOnline(activo: boolean) {
  const [ordenes, setOrdenes] = useState<OrdenCobro[]>([]);
  const [cargandoOrdenes, setCargandoOrdenes] = useState(false);
  const [errorOrdenes, setErrorOrdenes] = useState(false);
  const [aliasTransferencia, setAliasTransferencia] = useState<string | null>(null);

  const cargarOrdenes = useCallback(async () => {
    setCargandoOrdenes(true);
    try {
      const res = await fetchConSesion('/api/tienda-virtual/orders', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok || !Array.isArray(json?.orders)) throw new Error(json?.error || 'Sin pedidos');
      setOrdenes((json.orders as OrdenCobro[]).filter((o) => o?.tipo === 'sanguchitos'));
      setErrorOrdenes(false);
    } catch (error) {
      // Se conserva lo ultimo que se pudo leer; la vista avisa.
      console.error('Error cargando pedidos online de Sanguchitos:', error);
      setErrorOrdenes(true);
    } finally {
      setCargandoOrdenes(false);
    }
  }, []);

  const cargarAlias = useCallback(async () => {
    try {
      const res = await fetch('/api/tienda-virtual/settings', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) setAliasTransferencia(String(json.settings?.transferAlias || '').trim() || null);
    } catch {
      /* sin alias el recordatorio sale igual, sin el dato de transferencia */
    }
  }, []);

  useEffect(() => {
    void cargarOrdenes();
    void cargarAlias();
  }, [cargarOrdenes, cargarAlias]);

  useEffect(() => {
    if (!activo) return;
    const timer = window.setInterval(() => void cargarOrdenes(), REFRESCO_ORDENES_MS);
    return () => window.clearInterval(timer);
  }, [activo, cargarOrdenes]);

  const pagos = usePagosPedidosReales(ordenes, activo);
  const recargarPagos = pagos.recargar;
  const pendientes = useMemo(() => contarConSaldoPendiente(ordenes, pagos.pagos), [ordenes, pagos.pagos]);

  const recargar = useCallback(() => {
    void cargarOrdenes();
    void cargarAlias();
    void recargarPagos();
  }, [cargarOrdenes, cargarAlias, recargarPagos]);

  return {
    /** La vista se muestra si el canal esta habilitado o si quedaron ordenes. */
    visible: SANGUCHITOS_HABILITADO || ordenes.length > 0,
    ordenes,
    pagos: pagos.pagos,
    cargando: cargandoOrdenes || pagos.cargando,
    error: errorOrdenes || pagos.error,
    pendientes,
    aliasTransferencia,
    recargar,
  };
}
