'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { EntregaListItem } from './EntregaListItem';
import { formatDateDisplay } from '../../lib/dates';
import type { ReventaCliente } from '@/types/database';

interface PedidoDia {
  id: string;
  cliente_id: string;
  entregado: boolean;
  totalPedido: number;
  monto_pagado?: number | null;
  saldo_previo?: number | null;
  items: Array<{
    cantidad: number;
    reventa_productos: { nombre: string; precio: number };
  }>;
}

interface EntregasDiaPanelProps {
  fecha: string;
  pedidos: PedidoDia[];
  clientes: ReventaCliente[];
  onEntregar: (pedidoId: string, clienteId: string) => void;
  onRevertir: (pedidoId: string, clienteId: string) => void;
  onDesbloquearCliente: (clienteId: string) => void;
}

type FiltroEstado = 'todos' | 'pendientes' | 'completados' | 'con_deuda' | 'bloqueados';

export function EntregasDiaPanel({
  fecha,
  pedidos,
  clientes,
  onEntregar,
  onRevertir,
  onDesbloquearCliente,
}: EntregasDiaPanelProps) {
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<FiltroEstado>('todos');
  const [mostrarCompletados, setMostrarCompletados] = useState(false);

  const pedidosFiltrados = useMemo(() => {
    let resultado = pedidos;

    if (filtro === 'pendientes') {
      resultado = resultado.filter((p) => !p.entregado);
    } else if (filtro === 'completados') {
      resultado = resultado.filter((p) => p.entregado);
    } else if (filtro === 'con_deuda') {
      resultado = resultado.filter((p) => {
        if (!p.entregado) return false;
        const saldoPrevio = Number(p.saldo_previo ?? 0);
        const totalEsperado = p.totalPedido - saldoPrevio;
        const recibido = p.monto_pagado ?? totalEsperado;
        return totalEsperado - recibido > 0.01;
      });
    } else if (filtro === 'bloqueados') {
      resultado = resultado.filter((p) => {
        const cliente = clientes.find((c) => c.id === p.cliente_id);
        return cliente?.bloqueado;
      });
    }

    if (busqueda.trim()) {
      const termino = busqueda.toLowerCase();
      resultado = resultado.filter((p) => {
        const cliente = clientes.find((c) => c.id === p.cliente_id);
        return cliente?.nombre.toLowerCase().includes(termino);
      });
    }

    resultado.sort((a, b) => {
      const clienteA = clientes.find((c) => c.id === a.cliente_id);
      const clienteB = clientes.find((c) => c.id === b.cliente_id);

      if (clienteA?.bloqueado && !clienteB?.bloqueado) return -1;
      if (!clienteA?.bloqueado && clienteB?.bloqueado) return 1;

      return (clienteA?.nombre ?? '').localeCompare(clienteB?.nombre ?? '', 'es');
    });

    return resultado;
  }, [pedidos, filtro, busqueda, clientes]);

  const pendientes = pedidosFiltrados.filter((p) => !p.entregado);
  const completados = pedidosFiltrados.filter((p) => p.entregado);

  const totalPedidos = pedidos.length;
  const totalPendientes = pedidos.filter((p) => !p.entregado).length;
  const totalCompletados = pedidos.filter((p) => p.entregado).length;
  const totalConDeuda = pedidos.filter((p) => {
    if (!p.entregado) return false;
    const saldoPrevio = Number(p.saldo_previo ?? 0);
    const totalEsperado = p.totalPedido - saldoPrevio;
    const recibido = p.monto_pagado ?? totalEsperado;
    return totalEsperado - recibido > 0.01;
  }).length;
  const totalBloqueados = pedidos.filter((p) => {
    const cliente = clientes.find((c) => c.id === p.cliente_id);
    return cliente?.bloqueado;
  }).length;

  return (
    <div className="rounded-lg border border-primary/20 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
      <div className="mb-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold text-primary-dark dark:text-dark-text">
            Entregas del dia - {formatDateDisplay(fecha)}
          </h2>
          <div className="text-sm text-primary-dark/70 dark:text-dark-text/70">
            {totalPendientes} pendientes / {totalCompletados} completadas
          </div>
        </div>

        <div className="relative mb-3">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-primary-dark/40 dark:text-dark-text/40"
          />
          <input
            type="text"
            placeholder="Buscar cliente..."
            className="input-field w-full pl-10"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFiltro('todos')}
            className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
              filtro === 'todos'
                ? 'bg-primary text-white dark:bg-primary/40 dark:text-white'
                : 'bg-primary/10 text-primary hover:bg-primary/20 dark:bg-primary/30 dark:text-primary-light dark:hover:bg-primary/40'
            }`}
          >
            Todos ({totalPedidos})
          </button>
          <button
            type="button"
            onClick={() => setFiltro('pendientes')}
            className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
              filtro === 'pendientes'
                ? 'bg-primary text-white dark:bg-primary/40 dark:text-white'
                : 'bg-primary/10 text-primary hover:bg-primary/20 dark:bg-primary/30 dark:text-primary-light dark:hover:bg-primary/40'
            }`}
          >
            Pendientes ({totalPendientes})
          </button>
          <button
            type="button"
            onClick={() => setFiltro('completados')}
            className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
              filtro === 'completados'
                ? 'bg-primary text-white dark:bg-primary/40 dark:text-white'
                : 'bg-primary/10 text-primary hover:bg-primary/20 dark:bg-primary/30 dark:text-primary-light dark:hover:bg-primary/40'
            }`}
          >
            Completadas ({totalCompletados})
          </button>
          <button
            type="button"
            onClick={() => setFiltro('con_deuda')}
            className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
              filtro === 'con_deuda'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-400'
            }`}
          >
            Con deuda ({totalConDeuda})
          </button>
          {totalBloqueados > 0 && (
            <button
              type="button"
              onClick={() => setFiltro('bloqueados')}
              className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
                filtro === 'bloqueados'
                  ? 'bg-red-600 text-white'
                  : 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400'
              }`}
            >
              Bloqueados ({totalBloqueados})
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {pendientes.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-primary-dark/60 dark:text-dark-text/60">
              Pendientes ({pendientes.length})
            </h3>
            <div className="space-y-2">
              {pendientes.map((pedido) => {
                const cliente = clientes.find((c) => c.id === pedido.cliente_id);
                if (!cliente) return null;

                return (
                  <EntregaListItem
                    key={pedido.id}
                    clienteNombre={cliente.nombre}
                    totalPedido={pedido.totalPedido}
                    saldoPrevio={pedido.saldo_previo}
                    montoPagado={pedido.monto_pagado}
                    items={(pedido.items ?? []).map((item) => ({
                      nombre: item.reventa_productos?.nombre ?? 'Producto',
                      cantidad: item.cantidad,
                      precio: Number(item.reventa_productos?.precio ?? 0),
                    }))}
                    bloqueado={cliente.bloqueado}
                    bloqueadoRazon={cliente.bloqueado_razon}
                    entregado={false}
                    onEntregar={() => onEntregar(pedido.id, pedido.cliente_id)}
                    onDesbloquear={() => onDesbloquearCliente(pedido.cliente_id)}
                  />
                );
              })}
            </div>
          </div>
        )}

        {completados.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setMostrarCompletados(!mostrarCompletados)}
              className="mb-2 flex w-full items-center justify-between text-sm font-semibold uppercase tracking-wide text-primary-dark/60 hover:text-primary-dark dark:text-dark-text/60 dark:hover:text-dark-text"
            >
              <span>Completadas ({completados.length})</span>
              {mostrarCompletados ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            {mostrarCompletados && (
              <div className="space-y-2">
                {completados.map((pedido) => {
                  const cliente = clientes.find((c) => c.id === pedido.cliente_id);
                  if (!cliente) return null;

                  return (
                    <EntregaListItem
                      key={pedido.id}
                      clienteNombre={cliente.nombre}
                      totalPedido={pedido.totalPedido}
                      saldoPrevio={pedido.saldo_previo}
                      montoPagado={pedido.monto_pagado}
                      items={(pedido.items ?? []).map((item) => ({
                        nombre: item.reventa_productos?.nombre ?? 'Producto',
                        cantidad: item.cantidad,
                        precio: Number(item.reventa_productos?.precio ?? 0),
                      }))}
                      bloqueado={cliente.bloqueado}
                      bloqueadoRazon={cliente.bloqueado_razon}
                      entregado={true}
                      onEntregar={() => {}}
                      onRevertir={() => onRevertir(pedido.id, pedido.cliente_id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {pedidosFiltrados.length === 0 && (
          <div className="py-8 text-center text-primary-dark/50 dark:text-dark-text/50">
            No hay entregas {filtro !== 'todos' && `(${filtro})`}
          </div>
        )}
      </div>
    </div>
  );
}
