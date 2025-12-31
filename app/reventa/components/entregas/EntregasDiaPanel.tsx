'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { EntregaListItem } from './EntregaListItem';
import { formatDateDisplay } from '../../lib/dates';
import type { ReventaCliente } from '@/types/database';

interface PedidoDia {
  id: string;
  cliente_id: string;
  fecha_entrega: string;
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
  onRevertir: (pedidoId: string, clienteId: string, pedidoFecha: string) => void;
}

export function EntregasDiaPanel({
  fecha,
  pedidos,
  clientes,
  onRevertir,
}: EntregasDiaPanelProps) {
  const [busqueda, setBusqueda] = useState('');
  const [mostrarCompletados, setMostrarCompletados] = useState(false);

  const pedidosFiltrados = useMemo(() => {
    let resultado = pedidos;

    resultado = resultado.filter((p) => p.entregado);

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
  }, [pedidos, busqueda, clientes]);

  const completados = pedidosFiltrados.filter((p) => p.entregado);

  const totalCompletados = pedidos.filter((p) => p.entregado).length;
  const tituloFecha = fecha ? formatDateDisplay(fecha) : 'Todas las fechas';

  return (
    <div className="rounded-lg border border-primary/20 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
      <div className="mb-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold text-primary-dark dark:text-dark-text">
            Pedidos entregados - {tituloFecha}
          </h2>
          <div className="text-sm text-primary-dark/70 dark:text-dark-text/70">
            {totalCompletados} entregadas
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
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary dark:bg-primary/30 dark:text-primary-light">
            Entregadas ({totalCompletados})
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {completados.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setMostrarCompletados(!mostrarCompletados)}
              className="mb-2 flex w-full items-center justify-between text-sm font-semibold uppercase tracking-wide text-primary-dark/60 hover:text-primary-dark dark:text-dark-text/60 dark:hover:text-dark-text"
            >
              <span>Entregadas ({completados.length})</span>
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
                      onRevertir={() => onRevertir(pedido.id, pedido.cliente_id, pedido.fecha_entrega)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {pedidosFiltrados.length === 0 && (
          <div className="py-8 text-center text-primary-dark/50 dark:text-dark-text/50">
            No hay entregas
          </div>
        )}
      </div>
    </div>
  );
}
