'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { X } from 'lucide-react';

// Hooks
import { useClientes } from './hooks/useClientes';
import { useProductos } from './hooks/useProductos';
import { useCadetes } from './hooks/useCadetes';
import { useSaldos } from './hooks/useSaldos';

// Componentes
import { DashboardTab } from './components/tabs/DashboardTab';
import { ClientesTab } from './components/tabs/ClientesTab';
import { PedidosTab } from './components/tabs/PedidosTab';
import { CadetesTab } from './components/tabs/CadetesTab';
import { EgresosTab } from './components/tabs/EgresosTab';
import { RendicionesTab } from './components/tabs/RendicionesTab';
import { ArqueosTab } from './components/tabs/ArqueosTab';

type ActiveTab =
  | 'dashboard'
  | 'plantillas'
  | 'entregas'
  | 'egresos'
  | 'rendiciones'
  | 'arqueos'
  | 'cantina'
  | 'fanzolato'
  | 'mensuales'
  | 'cadetes'; // Mantener para backward compatibility

export default function ReventaPage() {
  const { isDeveloper, isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const searchParams = useSearchParams();

  // State
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');

  // Hooks de datos
  const clientesHook = useClientes();
  const productosHook = useProductos();
  const cadetesHook = useCadetes();
  const saldosHook = useSaldos();

  useEffect(() => {
    const tab = searchParams.get('tab')?.toLowerCase();
    if (!tab) return;
    const allowedTabs: ActiveTab[] = [
      'dashboard',
      'plantillas',
      'entregas',
      'egresos',
      'rendiciones',
      'arqueos',
      'cantina',
      'fanzolato',
      'mensuales',
      'cadetes',
    ];
    // Mapeamos tabs antiguos a nuevos nombres
    const tabMapping: Record<string, ActiveTab> = {
      'clientes': 'plantillas',
      'pedidos': 'entregas',
    };
    const mappedTab = tabMapping[tab] ?? tab;
    if (allowedTabs.includes(mappedTab as ActiveTab)) {
      setActiveTab(mappedTab as ActiveTab);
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

        <div className="space-y-3 pt-2">
          {/* OPERACIONES DIARIAS */}
          <div>
            <p className="text-xs uppercase tracking-wider text-primary-dark/50 dark:text-dark-text-secondary mb-2 px-1">
              Operaciones Diarias
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'dashboard', label: 'Dashboard' },
                { key: 'entregas', label: 'Entregas del Día' },
                { key: 'plantillas', label: 'Plantillas' },
                { key: 'cadetes', label: 'Cadetes' },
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

          {/* FINANZAS */}
          <div>
            <p className="text-xs uppercase tracking-wider text-primary-dark/50 dark:text-dark-text-secondary mb-2 px-1">
              Finanzas
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'egresos', label: 'Egresos' },
                { key: 'rendiciones', label: 'Rendiciones' },
                { key: 'arqueos', label: 'Arqueo de Caja' },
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

          {/* ESPECIALES */}
          <div>
            <p className="text-xs uppercase tracking-wider text-primary-dark/50 dark:text-dark-text-secondary mb-2 px-1">
              Especiales
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'cantina', label: 'Cantina' },
                { key: 'fanzolato', label: 'Fanzolato' },
                { key: 'mensuales', label: 'Clientes Mensuales' },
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
        </div>
      </div>

      {/* Contenido de pestañas */}
      <div className="min-h-[360px] sm:min-h-[520px]">
        {activeTab === 'dashboard' && (
          <DashboardTab
            onNavigateToTab={(tab) => setActiveTab(tab as ActiveTab)}
            showToast={showToast}
          />
        )}

        {activeTab === 'plantillas' && (
          <ClientesTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            productosHook={productosHook}
            cadetesHook={cadetesHook}
            showToast={showToast}
          />
        )}

        {activeTab === 'entregas' && (
          <PedidosTab
            clientesHook={clientesHook}
            saldosHook={saldosHook}
            tipo="local"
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
