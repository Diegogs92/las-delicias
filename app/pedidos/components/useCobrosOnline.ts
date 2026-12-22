'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchConSesion } from '@/lib/auth/sesionCliente';
import { supabase } from '@/lib/supabase';
import {
  combinarConPedidosManuales,
  contarConSaldoPendiente,
  type OrdenCobro,
  type PedidoManualCobro,
} from '@/lib/tiendaVirtual/cobrosSanguchitos';
import { SANGUCHITOS_HABILITADO } from '@/lib/tiendaVirtual/featureFlags';
import { usePagosPedidosReales } from './SanguchitosCobros';

const REFRESCO_ORDENES_MS = 60_000;
/** Pedidos del panel con retiro desde hace estos días en adelante. */
const DIAS_ATRAS_MANUALES = 60;
const PAGINA_PEDIDOS = 1000;

function fechaDesdeManuales(): string {
  const d = new Date();
  d.setDate(d.getDate() - DIAS_ATRAS_MANUALES);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * Pedidos de Sanguchitos cargados en el panel (no cancelados). Los que
 * vienen de la tienda se descartan despues, al combinar.
 */
function usePedidosManuales(activo: boolean) {
  const [pedidos, setPedidos] = useState<PedidoManualCobro[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const desde = fechaDesdeManuales();
      const todos: PedidoManualCobro[] = [];
      for (let inicio = 0; ; inicio += PAGINA_PEDIDOS) {
        const { data, error: err } = await (supabase as any)
          .from('pedidos')
          .select(
            'id, codigo, precio_total, sena, estado_pago, saldo_restante_pagado, fecha_retiro, hora_retiro, modalidad_entrega, cliente:clientes(apellido_nombre, telefono)'
          )
          .neq('estado_pedido', 'Cancelado')
          .gte('fecha_retiro', desde)
          .order('fecha_retiro', { ascending: true })
          .order('id', { ascending: true })
          .range(inicio, inicio + PAGINA_PEDIDOS - 1);
        if (err) throw new Error(err.message);
        const lote = (data || []) as PedidoManualCobro[];
        todos.push(...lote);
        if (lote.length < PAGINA_PEDIDOS) break;
      }
      setPedidos(todos);
      setError(false);
    } catch (err) {
      // Se conserva lo ultimo que se pudo leer; la vista avisa.
      console.error('Error cargando pedidos del panel para Cobros:', err);
      setError(true);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
    if (!activo) return;
    const timer = window.setInterval(() => void cargar(), REFRESCO_ORDENES_MS);
    return () => window.clearInterval(timer);
  }, [activo, cargar]);

  return { pedidos, cargando, error, recargar: cargar };
}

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
  const manuales = usePedidosManuales(activo);
  const recargarManuales = manuales.recargar;

  const combinado = useMemo(
    () => combinarConPedidosManuales(ordenes, pagos.pagos, manuales.pedidos),
    [ordenes, pagos.pagos, manuales.pedidos]
  );
  const pendientes = useMemo(
    () => contarConSaldoPendiente(combinado.ordenes, combinado.pagos),
    [combinado]
  );

  const recargar = useCallback(() => {
    void cargarOrdenes();
    void cargarAlias();
    void recargarPagos();
    void recargarManuales();
  }, [cargarOrdenes, cargarAlias, recargarPagos, recargarManuales]);

  return {
    /** La vista se muestra si el canal esta habilitado o si quedaron ordenes. */
    visible: SANGUCHITOS_HABILITADO || combinado.ordenes.length > 0,
    ordenes: combinado.ordenes,
    pagos: combinado.pagos,
    cargando: cargandoOrdenes || pagos.cargando || manuales.cargando,
    error: errorOrdenes || pagos.error || manuales.error,
    pendientes,
    aliasTransferencia,
    recargar,
  };
}
