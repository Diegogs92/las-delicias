'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EntregaListItem } from './EntregaListItem';
import { formatDateDisplay } from '../../lib/dates';
import type { ReventaCliente } from '@/types/database';

const SPECIAL_CLIENTE_NAMES = ['FANZOLATO', 'CANTINA'];
const normalizeClienteNombre = (value: string) => value.trim().toLowerCase();
const SPECIAL_CLIENTE_SET = new Set(SPECIAL_CLIENTE_NAMES.map(normalizeClienteNombre));
const isSpecialCliente = (nombre: string) => SPECIAL_CLIENTE_SET.has(normalizeClienteNombre(nombre));

interface PedidoDia {
  id: string;
  cliente_id: string;
  pedido_reventa?: number | null;
  fecha_entrega: string;
  entregado: boolean;
  cadete_id?: string | null;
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
  titulo?: string;
  mostrarPago?: (pedido: PedidoDia, cliente: ReventaCliente) => boolean;
  mostrarTitulo?: boolean;
  mostrarEstadoEnvio?: boolean;
  filtrarEntregados?: boolean;
  obtenerEstadoEnvio?: (pedido: PedidoDia) => number;
  obtenerPagoEstado?: (pedido: PedidoDia) => { texto: string; completo: boolean } | null;
  onRegistrarEntrega?: (pedido: PedidoDia) => void;
  onRegistrarPago?: (pedido: PedidoDia) => void;
  onEliminar?: (pedido: PedidoDia) => void;
  registrarPagoLabel?: string;
  estadoEnvioFinalLabel?: string;
}

export function EntregasDiaPanel({
  fecha,
  pedidos,
  clientes,
  onRevertir,
  titulo = 'Pedidos entregados',
  mostrarPago,
  mostrarTitulo = true,
  mostrarEstadoEnvio = false,
  filtrarEntregados = true,
  obtenerEstadoEnvio,
  obtenerPagoEstado,
  onRegistrarEntrega,
  onRegistrarPago,
  onEliminar,
  registrarPagoLabel,
  estadoEnvioFinalLabel,
}: EntregasDiaPanelProps) {
  const [busqueda, setBusqueda] = useState('');

  const pedidosFiltrados = useMemo(() => {
    let resultado = pedidos;

    if (filtrarEntregados) {
      resultado = resultado.filter((p) => p.entregado);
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
  }, [pedidos, busqueda, clientes]);

  const completados = filtrarEntregados ? pedidosFiltrados.filter((p) => p.entregado) : pedidosFiltrados;

  const totalCompletados = filtrarEntregados
    ? pedidos.filter((p) => p.entregado).length
    : pedidos.length;
  const tituloFecha = fecha ? formatDateDisplay(fecha) : 'Todas las fechas';

  return (
    <div className="rounded-lg border border-primary/20 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
      <div className="mb-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold text-primary-dark dark:text-dark-text">
            {mostrarTitulo ? `${titulo} - ${tituloFecha}` : tituloFecha}
          </h2>
          <div className="text-sm text-primary-dark/70 dark:text-dark-text/70">
            Total: {totalCompletados}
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
            Total ({totalCompletados})
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {completados.map((pedido) => {
          const cliente = clientes.find((c) => c.id === pedido.cliente_id);
          if (!cliente) return null;
          const esEspecial = isSpecialCliente(cliente.nombre);
          const mostrarPagoPedido = mostrarPago ? mostrarPago(pedido, cliente) : !esEspecial;

          const estadoEnvio = obtenerEstadoEnvio ? obtenerEstadoEnvio(pedido) : 0;
          const pagoEstado = obtenerPagoEstado ? obtenerPagoEstado(pedido) : null;
          const pagoParcial = Boolean(pagoEstado && !pagoEstado.completo);

          return (
            <EntregaListItem
              key={pedido.id}
              pedidoReventa={pedido.pedido_reventa ?? null}
              clienteNombre={cliente.nombre}
              totalPedido={pedido.totalPedido}
              montoPagado={pedido.monto_pagado}
              fechaEntrega={pedido.fecha_entrega}
              items={(pedido.items ?? []).map((item) => ({
                nombre: item.reventa_productos?.nombre ?? 'Producto',
                cantidad: item.cantidad,
                precio: Number(item.reventa_productos?.precio ?? 0),
              }))}
              bloqueado={cliente.bloqueado}
              bloqueadoRazon={cliente.bloqueado_razon}
              entregado={pedido.entregado}
              mostrarPago={mostrarPagoPedido}
              mostrarEstadoEnvio={mostrarEstadoEnvio}
              estadoEnvio={estadoEnvio}
              mostrarAccionesEnvio={mostrarEstadoEnvio}
              pagoEstadoTexto={pagoEstado?.texto ?? null}
              pagoEstadoCompleto={pagoEstado?.completo ?? false}
              mostrarRegistrarPago={!pagoEstado || pagoParcial}
              registrarPagoLabel={pagoParcial ? 'Completar pago' : registrarPagoLabel}
              estadoEnvioFinalLabel={estadoEnvioFinalLabel}
              onRegistrarEntrega={onRegistrarEntrega ? () => onRegistrarEntrega(pedido) : undefined}
              onRegistrarPago={onRegistrarPago ? () => onRegistrarPago(pedido) : undefined}
              onEliminar={onEliminar ? () => onEliminar(pedido) : undefined}
              onRevertir={() => onRevertir(pedido.id, pedido.cliente_id, pedido.fecha_entrega)}
            />
          );
        })}

        {pedidosFiltrados.length === 0 && (
          <div className="py-8 text-center text-primary-dark/50 dark:text-dark-text/50">
            No hay entregas
          </div>
        )}
      </div>
    </div>
  );
}
