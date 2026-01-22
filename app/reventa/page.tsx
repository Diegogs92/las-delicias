'use client';

import { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';

// Hooks
import { useClientes } from './hooks/useClientes';
import { useProductos } from './hooks/useProductos';
import { useCadetes } from './hooks/useCadetes';
import { useSaldos } from './hooks/useSaldos';
import { formatDate } from './lib/dates';

// Componentes
import { ClientesTab, type ClientesTabHandle } from './components/tabs/ClientesTab';
import { PedidosTab } from './components/tabs/PedidosTab';
import { CadetesTab } from './components/tabs/CadetesTab';
import { EgresosTab } from './components/tabs/EgresosTab';
import { RendicionesTab } from './components/tabs/RendicionesTab';
import { ArqueosTab } from './components/tabs/ArqueosTab';

type ActiveTab =
  | 'resumen'
  | 'clientes'
  | 'cantina'
  | 'fanzolato'
  | 'mensuales'
  | 'pedidos'
  | 'cadetes'
  | 'egresos'
  | 'rendiciones'
  | 'arqueos';

export default function ReventaPage() {
  const { isDeveloper, isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const searchParams = useSearchParams();

  // State
  const [activeTab, setActiveTab] = useState<ActiveTab>('resumen');
  type ClientesResumenAction = {
    tipo: 'prearmado-editar' | 'prearmado-entregar' | 'prearmado-eliminar' | 'pedido-entregar';
    clienteId: string;
  };
  const clientesTabRef = useRef<ClientesTabHandle | null>(null);
  const resumenRefreshTimeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const [pendingClientesAction, setPendingClientesAction] = useState<ClientesResumenAction | null>(null);

  // Hooks de datos
  const clientesHook = useClientes();
  const productosHook = useProductos();
  const cadetesHook = useCadetes();
  const saldosHook = useSaldos();
  const refetchClientes = clientesHook.refetch;
  const refetchSaldos = saldosHook.refetch;
  const [resumenLoading, setResumenLoading] = useState(false);
  const [resumenError, setResumenError] = useState<string | null>(null);
  const [resumenUpdatedAt, setResumenUpdatedAt] = useState<Date | null>(null);
  const [resumenUpdatedLabel, setResumenUpdatedLabel] = useState<string>('');
  const [resumenCounts, setResumenCounts] = useState({
    prearmadosHoy: 0,
    pedidosHoy: 0,
    entregadosHoy: 0,
  });
  const [resumenDetalle, setResumenDetalle] = useState<
    | null
    | {
        tipo: 'prearmados' | 'pedidos' | 'entregados' | 'deudas';
        titulo: string;
      }
  >(null);
  const [detallePedido, setDetallePedido] = useState<{
    titulo: string;
    subtitulo: string;
    items: Array<{
      nombre: string;
      cantidad: number;
      unidad: string;
      observaciones: string;
    }>;
  } | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const [detalleLoading, setDetalleLoading] = useState(false);
  const [detalleError, setDetalleError] = useState<string | null>(null);
  const [resumenListas, setResumenListas] = useState<{
    prearmados: Array<{ clienteId: string; nombre: string }>;
    pedidos: Array<{
      id: string;
      pedidoReventa?: number | null;
      clienteId: string;
      nombre: string;
      entregado: boolean;
      cadeteId?: string | null;
    }>;
    entregados: Array<{
      id: string;
      pedidoReventa?: number | null;
      clienteId: string;
      nombre: string;
      cadeteId?: string | null;
    }>;
  }>({
    prearmados: [],
    pedidos: [],
    entregados: [],
  });

  const hoy = useMemo(() => formatDate(new Date()), []);
  const hoyDiaSemana = useMemo(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 7 : jsDay;
  }, []);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const cargarResumen = useCallback(async () => {
    setResumenLoading(true);
    setResumenError(null);
    try {
      const [prearmadosRes, pedidosRes, entregadosRes] = await Promise.all([
        (supabase as any)
          .from('reventa_plantillas')
          .select('cliente_id, cliente:reventa_clientes(nombre)')
          .eq('day_of_week', hoyDiaSemana),
        (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, pedido_reventa, cliente_id, entregado, cadete_id, cliente:reventa_clientes(nombre)')
          .eq('fecha_entrega', hoy),
        (supabase as any)
          .from('reventa_pedidos_dia')
          .select('id, pedido_reventa, cliente_id, cadete_id, cliente:reventa_clientes(nombre)')
          .eq('fecha_entrega', hoy)
          .eq('entregado', true),
      ]);

      if (prearmadosRes.error) throw prearmadosRes.error;
      if (pedidosRes.error) throw pedidosRes.error;
      if (entregadosRes.error) throw entregadosRes.error;

      if (!isMountedRef.current) return;
      const prearmados = (prearmadosRes.data ?? []).map((row: any) => ({
        clienteId: row.cliente_id,
        nombre: row.cliente?.nombre ?? 'Cliente',
      }));
      const pedidos = (pedidosRes.data ?? []).map((row: any) => ({
        id: row.id,
        pedidoReventa: row.pedido_reventa ?? null,
        clienteId: row.cliente_id,
        nombre: row.cliente?.nombre ?? 'Cliente',
        entregado: Boolean(row.entregado),
        cadeteId: row.cadete_id ?? null,
      }));
      const entregados = (entregadosRes.data ?? []).map((row: any) => ({
        id: row.id,
        pedidoReventa: row.pedido_reventa ?? null,
        clienteId: row.cliente_id,
        nombre: row.cliente?.nombre ?? 'Cliente',
        cadeteId: row.cadete_id ?? null,
      }));

      setResumenCounts({
        prearmadosHoy: prearmados.length,
        pedidosHoy: pedidos.length,
        entregadosHoy: entregados.length,
      });
      setResumenListas({
        prearmados,
        pedidos,
        entregados,
      });
      setResumenUpdatedAt(new Date());
    } catch (err) {
      console.error('Error cargando resumen de reventa:', err);
      if (isMountedRef.current) setResumenError('No se pudo cargar el resumen.');
    } finally {
      if (isMountedRef.current) setResumenLoading(false);
    }
  }, [hoy, hoyDiaSemana]);

  useEffect(() => {
    if (!resumenUpdatedAt) {
      setResumenUpdatedLabel('');
      return;
    }
    const formatElapsed = () => {
      const diffMs = Date.now() - resumenUpdatedAt.getTime();
      const diffSec = Math.max(Math.floor(diffMs / 1000), 0);
      if (diffSec < 60) return `${diffSec}s`;
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m`;
      const diffHr = Math.floor(diffMin / 60);
      return `${diffHr}h`;
    };
    setResumenUpdatedLabel(formatElapsed());
    const interval = window.setInterval(() => {
      setResumenUpdatedLabel(formatElapsed());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [resumenUpdatedAt]);

  const triggerResumenRefresh = useCallback(() => {
    if (resumenRefreshTimeoutRef.current) {
      window.clearTimeout(resumenRefreshTimeoutRef.current);
    }
    resumenRefreshTimeoutRef.current = window.setTimeout(() => {
      void cargarResumen();
      void refetchSaldos();
      void refetchClientes();
    }, 200);
  }, [cargarResumen, refetchSaldos, refetchClientes]);

  useEffect(() => {
    void cargarResumen();
  }, [cargarResumen]);

  useEffect(() => {
    const channel = (supabase as any)
      .channel('reventa-resumen-updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_pedidos_dia' },
        triggerResumenRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_plantillas' },
        triggerResumenRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_pagos_ajustes' },
        triggerResumenRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reventa_clientes' },
        triggerResumenRefresh,
      )
      .subscribe();

    return () => {
      if (resumenRefreshTimeoutRef.current) {
        window.clearTimeout(resumenRefreshTimeoutRef.current);
        resumenRefreshTimeoutRef.current = null;
      }
      (supabase as any).removeChannel(channel);
    };
  }, [triggerResumenRefresh]);

  const clientesConDeuda = useMemo(() => {
    const map = saldosHook.saldosMap;
    return clientesHook.clientes
      .map((cliente) => ({
        id: cliente.id,
        nombre: cliente.nombre,
        saldo: Number(map[cliente.id] ?? 0),
      }))
      .filter((cliente) => cliente.saldo < -0.01)
      .sort((a, b) => a.saldo - b.saldo);
  }, [clientesHook.clientes, saldosHook.saldosMap]);

  const topDeudas = useMemo(() => clientesConDeuda.slice(0, 5), [clientesConDeuda]);

  const openDetallePrearmado = async (clienteId: string, nombre: string) => {
    setDetalleLoading(true);
    setDetalleError(null);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_plantillas')
        .select('id, day_of_week, reventa_plantilla_items(producto_id, cantidad, observaciones, unidad, reventa_productos(nombre))')
        .eq('cliente_id', clienteId)
        .eq('day_of_week', hoyDiaSemana)
        .maybeSingle();

      let plantilla = data;
      let plantillaError = error;
      if (!plantilla && !plantillaError) {
        const fallback = await (supabase as any)
          .from('reventa_plantillas')
          .select('id, day_of_week, reventa_plantilla_items(producto_id, cantidad, observaciones, unidad, reventa_productos(nombre))')
          .eq('cliente_id', clienteId)
          .eq('day_of_week', 0)
          .maybeSingle();
        plantilla = fallback.data;
        plantillaError = fallback.error;
      }
      if (plantillaError) throw plantillaError;

      const items = (plantilla?.reventa_plantilla_items ?? []).map((item: any) => ({
        nombre: item.reventa_productos?.nombre ?? 'Producto',
        cantidad: Number(item.cantidad ?? 0),
        unidad: item.unidad ?? 'un',
        observaciones: item.observaciones ?? '',
      }));

      setDetallePedido({
        titulo: 'Prearmado de hoy',
        subtitulo: nombre,
        items,
      });
    } catch (err) {
      console.error('Error cargando prearmado del dia:', err);
      setDetalleError('No se pudo cargar el prearmado.');
    } finally {
      setDetalleLoading(false);
    }
  };

  const openDetallePedido = async (pedidoId: string, nombre: string, pedidoReventa?: number | null) => {
    setDetalleLoading(true);
    setDetalleError(null);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_pedido_items')
        .select('cantidad, observaciones, unidad, reventa_productos(nombre)')
        .eq('pedido_id', pedidoId);

      if (error) throw error;

      const items = (data ?? []).map((item: any) => ({
        nombre: item.reventa_productos?.nombre ?? 'Producto',
        cantidad: Number(item.cantidad ?? 0),
        unidad: item.unidad ?? 'un',
        observaciones: item.observaciones ?? '',
      }));

      const titulo = pedidoReventa ? `Pedido R${pedidoReventa}` : `Pedido ${pedidoId.slice(0, 6).toUpperCase()}`;
      setDetallePedido({
        titulo,
        subtitulo: nombre,
        items,
      });
    } catch (err) {
      console.error('Error cargando pedido:', err);
      setDetalleError('No se pudo cargar el pedido.');
    } finally {
      setDetalleLoading(false);
    }
  };

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const triggerClientesAction = (action: ClientesResumenAction) => {
    setPendingClientesAction(action);
    setResumenDetalle(null);
    setActiveTab('clientes');
  };

  useEffect(() => {
    if (activeTab !== 'clientes' || !pendingClientesAction || !clientesTabRef.current) return;

    const { tipo, clienteId } = pendingClientesAction;
    if (tipo === 'prearmado-editar') {
      clientesTabRef.current.openPrearmado(clienteId);
    } else if (tipo === 'prearmado-entregar') {
      clientesTabRef.current.openEntrega(clienteId, 'entrega');
    } else if (tipo === 'prearmado-eliminar') {
      void clientesTabRef.current.openEliminarPrearmado(clienteId);
    } else if (tipo === 'pedido-entregar') {
      clientesTabRef.current.openEntrega(clienteId, 'entrega');
    }

    setPendingClientesAction(null);
  }, [activeTab, pendingClientesAction]);

  useEffect(() => {
    const tab = searchParams.get('tab')?.toLowerCase();
    if (!tab) return;
    const allowedTabs: ActiveTab[] = [
      'resumen',
      'clientes',
      'cantina',
      'fanzolato',
      'mensuales',
      'pedidos',
      'cadetes',
      'egresos',
      'rendiciones',
      'arqueos',
    ];
    if (allowedTabs.includes(tab as ActiveTab)) {
      setActiveTab(tab as ActiveTab);
    }
  }, [searchParams]);

  // Solo desarrolladores y admins pueden acceder
  if (!isDeveloper && !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <X className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-3xl font-bold text-primary-dark dark:text-dark-text mb-2">
            Sección exclusiva para desarrolladores
          </h1>
          <p className="text-primary-dark dark:text-dark-text-secondary">
            No tenés permisos para acceder a esta sección.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-2 sm:px-4">
      <ToastContainer />
      {/* Header con pestañas */}
      <div className="card space-y-3">
        <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
          Reventa
        </p>
        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">
          Gestión de clientes revendedores
        </h1>

        <div className="flex flex-wrap gap-3 pt-2">
          {[
            { key: 'resumen', label: 'Resumen' },
            { key: 'clientes', label: 'Clientes' },
            { key: 'cantina', label: 'Cantina' },
            { key: 'fanzolato', label: 'Fanzolato' },
            { key: 'mensuales', label: 'Clientes mensuales' },
            { key: 'cadetes', label: 'Cadetes' },
            { key: 'pedidos', label: 'Pedidos entregados en local' },
            { key: 'egresos', label: 'Egresos' },
            { key: 'rendiciones', label: 'Rendiciones' },
            { key: 'arqueos', label: 'Arqueo de caja' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as ActiveTab)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-all hover:-translate-y-0.5 hover:shadow-md ${
                activeTab === tab.key
                  ? 'bg-primary text-white shadow'
                  : 'border border-primary/30 text-primary-dark hover:bg-primary/10 dark:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contenido de pestañas */}
      <div className="min-h-[360px] sm:min-h-[520px]">
        {activeTab === 'resumen' && (
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Resumen
                </p>
                <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Panorama del dia</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {resumenUpdatedLabel && (
                  <span className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Actualizado hace {resumenUpdatedLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={triggerResumenRefresh}
                  disabled={resumenLoading}
                  className="rounded-full border border-primary/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-primary-dark transition hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-dark-border dark:text-white dark:hover:bg-dark-hover"
                >
                  {resumenLoading ? 'Actualizando...' : 'Actualizar'}
                </button>
                <span className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  {hoy}
                </span>
              </div>
            </div>

            {resumenError ? (
              <p className="text-sm text-red-600 dark:text-red-300">{resumenError}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <button
                  type="button"
                  className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left transition hover:-translate-y-0.5 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'prearmados', titulo: 'Prearmados de hoy' })
                  }
                >
                  <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Prearmados hoy
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                    {resumenLoading ? '...' : resumenCounts.prearmadosHoy}
                  </p>
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left transition hover:-translate-y-0.5 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'pedidos', titulo: 'Pedidos creados hoy' })
                  }
                >
                  <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Pedidos creados
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                    {resumenLoading ? '...' : resumenCounts.pedidosHoy}
                  </p>
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left transition hover:-translate-y-0.5 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'entregados', titulo: 'Pedidos entregados hoy' })
                  }
                >
                  <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Entregados hoy
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                    {resumenLoading ? '...' : resumenCounts.entregadosHoy}
                  </p>
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-left transition hover:-translate-y-0.5 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-hover dark:hover:bg-dark-card"
                  onClick={() =>
                    setResumenDetalle({ tipo: 'deudas', titulo: 'Clientes con deuda' })
                  }
                >
                  <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Clientes con deuda
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                    {clientesConDeuda.length}
                  </p>
                </button>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
              <div className="bg-primary/5 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-primary-dark/60 dark:bg-dark-hover dark:text-dark-text-secondary">
                Clientes con deuda (top 5)
              </div>
              {clientesConDeuda.length === 0 ? (
                <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                  No hay clientes con deuda registrada.
                </p>
              ) : (
                <table className="min-w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-primary-dark dark:text-white">
                      <th className="px-4 py-2 font-semibold">Cliente</th>
                      <th className="px-4 py-2 font-semibold text-right">Deuda</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topDeudas.map((cliente) => (
                      <tr key={cliente.id} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">{cliente.nombre}</td>
                        <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-300">
                          {formatCurrency(Math.abs(cliente.saldo))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        )}
        {activeTab === 'clientes' && (
          <ClientesTab
            ref={clientesTabRef}
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'cantina' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            mode="cantina"
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'fanzolato' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            mode="fanzolato"
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'mensuales' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
            mode="mensuales"
            onResumenRefresh={triggerResumenRefresh}
          />
        )}

        {activeTab === 'pedidos' && (
          <PedidosTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            tipo="local"
            showToast={showToast}
          />
        )}

        {activeTab === 'cadetes' && (
          <CadetesTab
            cadetesHook={cadetesHook}
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            showToast={showToast}
          />
        )}

        {activeTab === 'egresos' && (
          <EgresosTab
            cadetesHook={cadetesHook}
            showToast={showToast}
          />
        )}

        {activeTab === 'rendiciones' && (
          <RendicionesTab
            cadetesHook={cadetesHook}
            showToast={showToast}
          />
        )}

        {activeTab === 'arqueos' && (
          <ArqueosTab
            showToast={showToast}
          />
        )}
      </div>

      {resumenDetalle && portalReady && createPortal(
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Resumen
                </p>
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">{resumenDetalle.titulo}</h3>
              </div>
              <button
                type="button"
                onClick={() => setResumenDetalle(null)}
                className="rounded-md p-2 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            {resumenDetalle.tipo === 'prearmados' && (
              <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {resumenListas.prearmados.length === 0 ? (
                  <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    No hay prearmados para hoy.
                  </p>
                ) : (
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-primary-dark dark:text-white">
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Cliente</th>
                        <th className="px-4 py-2 text-right font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                    {resumenListas.prearmados.map((item) => (
                        <tr key={item.clienteId} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-4 py-2">
                            <button
                              type="button"
                              className="text-left font-medium text-primary-dark transition hover:text-primary dark:text-white"
                              onClick={() => void openDetallePrearmado(item.clienteId, item.nombre)}
                            >
                              {item.nombre}
                            </button>
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                className="rounded-md border border-primary/20 bg-white px-2 py-1 text-xs font-semibold text-primary-dark transition hover:border-primary/50 hover:bg-primary/5 dark:border-dark-border dark:bg-dark-card dark:text-white"
                                onClick={() => triggerClientesAction({ tipo: 'prearmado-editar', clienteId: item.clienteId })}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="rounded-md border border-primary/20 bg-white px-2 py-1 text-xs font-semibold text-primary-dark transition hover:border-primary/50 hover:bg-primary/5 dark:border-dark-border dark:bg-dark-card dark:text-white"
                                onClick={() => triggerClientesAction({ tipo: 'prearmado-entregar', clienteId: item.clienteId })}
                              >
                                Entregar
                              </button>
                              <button
                                type="button"
                                className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-red-600 transition hover:border-red-400 hover:bg-red-50 hover:text-red-700 dark:border-red-900/40 dark:bg-dark-card dark:text-red-300 dark:hover:bg-red-900/30"
                                onClick={() => triggerClientesAction({ tipo: 'prearmado-eliminar', clienteId: item.clienteId })}
                              >
                                Eliminar
                              </button>
                            </div>
                          </td>
                        </tr>
                    ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {resumenDetalle.tipo === 'pedidos' && (
              <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {resumenListas.pedidos.length === 0 ? (
                  <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    No hay pedidos creados hoy.
                  </p>
                ) : (
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-primary-dark dark:text-white">
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Pedido</th>
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Cliente</th>
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Estado</th>
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Modo</th>
                        <th className="px-4 py-2 text-right font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenListas.pedidos.map((item) => {
                        const cadeteNombre = item.cadeteId
                          ? cadetesHook.cadetes.find((cadete) => cadete.id === item.cadeteId)?.nombre ?? 'Cadete'
                          : item.entregado
                            ? 'Local'
                            : 'Sin definir';
                        const entregaDisabled = item.entregado;
                        return (
                          <tr key={item.id} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2">
                              <button
                                type="button"
                                className="font-semibold text-primary-dark transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.pedidoReventa ? `R${item.pedidoReventa}` : item.id.slice(0, 6).toUpperCase()}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-primary-dark dark:text-white">
                              <button
                                type="button"
                                className="text-left text-primary-dark transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.nombre}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-primary-dark/70 dark:text-dark-text-secondary">
                              {item.entregado ? 'Entregado' : 'Pendiente'}
                            </td>
                            <td className="px-4 py-2 text-primary-dark/70 dark:text-dark-text-secondary">
                              {cadeteNombre}
                            </td>
                            <td className="px-4 py-2">
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  className={`rounded-md border px-2 py-1 text-xs font-semibold transition ${
                                    entregaDisabled
                                      ? 'border-primary/10 bg-primary/5 text-primary-dark/50 dark:border-dark-border dark:bg-dark-hover dark:text-dark-text-secondary'
                                      : 'border-primary/20 bg-white text-primary-dark hover:border-primary/50 hover:bg-primary/5 dark:border-dark-border dark:bg-dark-card dark:text-white'
                                  }`}
                                  onClick={() => triggerClientesAction({ tipo: 'pedido-entregar', clienteId: item.clienteId })}
                                  disabled={entregaDisabled}
                                >
                                  {entregaDisabled ? 'Entregado' : 'Entregar'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {resumenDetalle.tipo === 'entregados' && (
              <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {resumenListas.entregados.length === 0 ? (
                  <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    No hay pedidos entregados hoy.
                  </p>
                ) : (
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-primary-dark dark:text-white">
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Pedido</th>
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Cliente</th>
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Modo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenListas.entregados.map((item) => {
                        const cadeteNombre = item.cadeteId
                          ? cadetesHook.cadetes.find((cadete) => cadete.id === item.cadeteId)?.nombre ?? 'Cadete'
                          : 'Local';
                        return (
                          <tr key={item.id} className="border-t border-primary/10 dark:border-dark-border">
                            <td className="px-4 py-2">
                              <button
                                type="button"
                                className="font-semibold text-primary-dark transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.pedidoReventa ? `R${item.pedidoReventa}` : item.id.slice(0, 6).toUpperCase()}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-primary-dark dark:text-white">
                              <button
                                type="button"
                                className="text-left text-primary-dark transition hover:text-primary dark:text-white"
                                onClick={() => void openDetallePedido(item.id, item.nombre, item.pedidoReventa)}
                              >
                                {item.nombre}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-primary-dark/70 dark:text-dark-text-secondary">
                              {cadeteNombre}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {resumenDetalle.tipo === 'deudas' && (
              <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-primary/20 dark:border-dark-border">
                {clientesConDeuda.length === 0 ? (
                  <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    No hay clientes con deuda registrada.
                  </p>
                ) : (
                  <table className="min-w-full text-sm">
                    <thead className="bg-primary/5 dark:bg-dark-hover">
                      <tr className="text-left text-primary-dark dark:text-white">
                        <th className="px-4 py-2 font-semibold sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Cliente</th>
                        <th className="px-4 py-2 font-semibold text-right sticky top-0 z-10 bg-primary/5 dark:bg-dark-hover">Deuda</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientesConDeuda.map((cliente) => (
                        <tr key={cliente.id} className="border-t border-primary/10 dark:border-dark-border">
                          <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">{cliente.nombre}</td>
                          <td className="px-4 py-2 text-right font-semibold text-red-600 dark:text-red-300">
                            {formatCurrency(Math.abs(cliente.saldo))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

      {detallePedido && portalReady && createPortal(
        <div className="fixed inset-0 z-[100010] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-2xl dark:bg-dark-card">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                  Detalle
                </p>
                <h3 className="text-lg font-semibold text-primary-dark dark:text-white">{detallePedido.titulo}</h3>
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">{detallePedido.subtitulo}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetallePedido(null)}
                className="rounded-md p-2 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                X
              </button>
            </div>

            {detalleError ? (
              <p className="text-sm text-red-600 dark:text-red-300">{detalleError}</p>
            ) : detalleLoading ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando...</p>
            ) : detallePedido.items.length === 0 ? (
              <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Sin productos.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-primary/20 dark:border-dark-border">
                <table className="min-w-full text-sm">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr className="text-left text-primary-dark dark:text-white">
                      <th className="px-4 py-2 font-semibold">Producto</th>
                      <th className="px-4 py-2 font-semibold">Cantidad</th>
                      <th className="px-4 py-2 font-semibold">Unidad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detallePedido.items.map((item, index) => (
                      <tr key={`${item.nombre}-${index}`} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">{item.nombre}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{item.cantidad}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{item.unidad}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
