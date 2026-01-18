'use client';

import { useEffect, useMemo, useState } from 'react';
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
import { ClientesTab } from './components/tabs/ClientesTab';
import { PedidosTab } from './components/tabs/PedidosTab';
import { CadetesTab } from './components/tabs/CadetesTab';
import { EgresosTab } from './components/tabs/EgresosTab';
import { RendicionesTab } from './components/tabs/RendicionesTab';
import { ArqueosTab } from './components/tabs/ArqueosTab';

type ActiveTab =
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
  const [activeTab, setActiveTab] = useState<ActiveTab>('clientes');

  // Hooks de datos
  const clientesHook = useClientes();
  const productosHook = useProductos();
  const cadetesHook = useCadetes();
  const saldosHook = useSaldos();
  const [resumenLoading, setResumenLoading] = useState(false);
  const [resumenError, setResumenError] = useState<string | null>(null);
  const [resumenCounts, setResumenCounts] = useState({
    prearmadosHoy: 0,
    pedidosHoy: 0,
    entregadosHoy: 0,
  });

  const hoy = useMemo(() => formatDate(new Date()), []);
  const hoyDiaSemana = useMemo(() => {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 7 : jsDay;
  }, []);

  useEffect(() => {
    let isActive = true;
    const cargarResumen = async () => {
      setResumenLoading(true);
      setResumenError(null);
      try {
        const [prearmadosRes, pedidosRes, entregadosRes] = await Promise.all([
          (supabase as any)
            .from('reventa_plantillas')
            .select('cliente_id', { count: 'exact', head: true })
            .eq('day_of_week', hoyDiaSemana),
          (supabase as any)
            .from('reventa_pedidos_dia')
            .select('id', { count: 'exact', head: true })
            .eq('fecha_entrega', hoy),
          (supabase as any)
            .from('reventa_pedidos_dia')
            .select('id', { count: 'exact', head: true })
            .eq('fecha_entrega', hoy)
            .eq('entregado', true),
        ]);

        if (prearmadosRes.error) throw prearmadosRes.error;
        if (pedidosRes.error) throw pedidosRes.error;
        if (entregadosRes.error) throw entregadosRes.error;

        if (!isActive) return;
        setResumenCounts({
          prearmadosHoy: prearmadosRes.count ?? 0,
          pedidosHoy: pedidosRes.count ?? 0,
          entregadosHoy: entregadosRes.count ?? 0,
        });
      } catch (err) {
        console.error('Error cargando resumen de reventa:', err);
        if (isActive) setResumenError('No se pudo cargar el resumen.');
      } finally {
        if (isActive) setResumenLoading(false);
      }
    };

    void cargarResumen();
    return () => {
      isActive = false;
    };
  }, [hoy, hoyDiaSemana]);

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

  useEffect(() => {
    const tab = searchParams.get('tab')?.toLowerCase();
    if (!tab) return;
    const allowedTabs: ActiveTab[] = [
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
      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Resumen
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Panorama del dia</h2>
          </div>
          <span className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
            {hoy}
          </span>
        </div>

        {resumenError ? (
          <p className="text-sm text-red-600 dark:text-red-300">{resumenError}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
              <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                Prearmados hoy
              </p>
              <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                {resumenLoading ? '...' : resumenCounts.prearmadosHoy}
              </p>
            </div>
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
              <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                Pedidos creados
              </p>
              <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                {resumenLoading ? '...' : resumenCounts.pedidosHoy}
              </p>
            </div>
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
              <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                Entregados hoy
              </p>
              <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                {resumenLoading ? '...' : resumenCounts.entregadosHoy}
              </p>
            </div>
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 dark:border-dark-border dark:bg-dark-hover">
              <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                Clientes con deuda
              </p>
              <p className="mt-2 text-3xl font-semibold text-primary-dark dark:text-white">
                {clientesConDeuda.length}
              </p>
            </div>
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
        {activeTab === 'clientes' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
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
    </div>
  );
}
