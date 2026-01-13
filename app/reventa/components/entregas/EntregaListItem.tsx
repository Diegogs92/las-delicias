'use client';

import { ArrowUpDown, Ban, CheckCheck, CheckCircle2, DollarSign, Trash2 } from 'lucide-react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatDateDisplay } from '../../lib/dates';

const KILO_PATTERN = /\b(kg|kilo|kilos)\b/i;

const formatCantidad = (nombre: string, cantidad: number) => {
  if (!Number.isFinite(cantidad)) return '0';
  if (KILO_PATTERN.test(nombre)) {
    return cantidad.toLocaleString('es-AR', {
      minimumFractionDigits: cantidad % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  return formatNumber(cantidad);
};

interface EntregaListItemProps {
  pedidoReventa?: number | null;
  clienteNombre: string;
  totalPedido: number;
  montoPagado?: number | null;
  fechaEntrega?: string;
  items: Array<{ nombre: string; cantidad: number; precio: number }>;
  bloqueado: boolean;
  bloqueadoRazon?: string | null;
  entregado: boolean;
  mostrarPago?: boolean;
  mostrarEstadoEnvio?: boolean;
  estadoEnvio?: number;
  mostrarAccionesEnvio?: boolean;
  pagoEstadoTexto?: string | null;
  pagoEstadoCompleto?: boolean;
  mostrarRegistrarPago?: boolean;
  registrarPagoLabel?: string;
  estadoEnvioFinalLabel?: string;
  onRegistrarEntrega?: () => void;
  onRegistrarPago?: () => void;
  onEntregar?: () => void;
  onRevertir?: () => void;
  onEliminar?: () => void;
  onDesbloquear?: () => void;
}

export function EntregaListItem({
  pedidoReventa,
  clienteNombre,
  totalPedido,
  montoPagado,
  fechaEntrega,
  items,
  bloqueado,
  bloqueadoRazon,
  entregado,
  mostrarPago = true,
  mostrarAccionesEnvio = false,
  pagoEstadoTexto = null,
  pagoEstadoCompleto = false,
  mostrarRegistrarPago = true,
  registrarPagoLabel = 'Registrar pago',
  onRegistrarEntrega,
  onRegistrarPago,
  onEntregar,
  onRevertir,
  onEliminar,
  onDesbloquear,
}: EntregaListItemProps) {
  const pagado = entregado ? (montoPagado ?? totalPedido) : null;

  return (
    <div
      className={`relative rounded-lg border p-4 ${
        entregado
          ? 'border-green-200 bg-green-50/50 dark:border-green-800 dark:bg-green-900/10'
          : bloqueado
            ? 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-900/20'
            : 'border-primary/15 bg-white dark:border-dark-border dark:bg-dark-card'
      }`}
    >
      {onEliminar && (
        <button
          type="button"
          onClick={onEliminar}
          className="absolute right-3 top-3 rounded-full border border-red-200 p-1.5 text-red-600 transition-all hover:-translate-y-0.5 hover:bg-red-50 hover:shadow-md hover:shadow-red-200/40 dark:border-red-400/60 dark:text-red-400 dark:hover:bg-red-500/10"
          title="Eliminar pedido"
          aria-label="Eliminar pedido"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {bloqueado && <Ban className="h-4 w-4 text-red-600 dark:text-red-400" />}
            {entregado && <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />}
            {pedidoReventa ? (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary-dark dark:bg-primary/20 dark:text-white">
                R{pedidoReventa}
              </span>
            ) : null}
            <h4 className="font-semibold text-primary-dark dark:text-dark-text">
              {clienteNombre}
            </h4>
            {!bloqueado && (
              <>
                {mostrarAccionesEnvio ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {entregado ? (
                      <span className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-100">
                        <CheckCheck className="h-4 w-4" />
                        Entregado
                      </span>
                    ) : null}
                    {mostrarRegistrarPago ? (
                      <button
                        type="button"
                        onClick={onRegistrarPago}
                        className="whitespace-nowrap rounded-xl border border-primary/30 bg-white px-3.5 py-1.5 text-sm font-semibold text-primary-dark transition hover:border-primary/60 hover:bg-primary/10 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                        disabled={!onRegistrarPago}
                      >
                        {registrarPagoLabel}
                      </button>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${
                          pagoEstadoCompleto
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-100'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-100'
                        }`}
                      >
                        <DollarSign className="h-4 w-4" />
                        {pagoEstadoTexto ?? 'Pagado'}
                      </span>
                    )}
                    {entregado && (
                      <button
                        type="button"
                        onClick={onRevertir}
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-amber-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-amber-700"
                      >
                        <ArrowUpDown className="h-4 w-4" />
                        Revertir entrega
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {!entregado ? (
                      <button
                        type="button"
                        onClick={onEntregar}
                        className="whitespace-nowrap rounded bg-green-600 px-3 py-1 text-sm font-medium text-white hover:bg-green-700 dark:bg-green-700 dark:hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={!onEntregar}
                      >
                        Entregar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onRevertir}
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-amber-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-amber-700"
                      >
                        <ArrowUpDown className="h-4 w-4" />
                        Revertir entrega
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </div>

          {fechaEntrega && (
            <div className="mb-2 text-sm text-primary-dark/60 dark:text-dark-text/60">
              Fecha: {formatDateDisplay(fechaEntrega)}
            </div>
          )}

          {bloqueado && (
            <div className="mb-2 text-sm text-red-700 dark:text-red-400">
              <strong>BLOQUEADO:</strong> {bloqueadoRazon || 'Sin razon especificada'}
            </div>
          )}

          {!bloqueado && (
            <div className="space-y-1 text-sm">
              {items.length > 0 && (
                <div className="rounded-md border border-primary/10 bg-primary/5 p-2 text-xs text-primary-dark dark:border-dark-border dark:bg-dark-bg dark:text-dark-text">
                  <p className="mb-1 font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text/60">
                    Detalle
                  </p>
                  <div className="space-y-1">
                    {items.map((item, index) => (
                      <div key={`${item.nombre}-${index}`} className="flex items-center justify-between">
                        <span>{item.nombre}</span>
                        <span className="font-semibold">
                          {formatCurrency(item.precio)} x{formatCantidad(item.nombre, item.cantidad)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-primary-dark/70 dark:text-dark-text/70">Total:</span>
                <span className="font-medium text-primary-dark dark:text-dark-text">
                  {formatCurrency(totalPedido)}
                </span>
              </div>
              {mostrarPago && (
                <div className="flex items-center justify-between">
                  <span className="text-primary-dark/70 dark:text-dark-text/70">Pagó:</span>
                  <span className="font-medium text-primary-dark dark:text-dark-text">
                    {pagado !== null ? formatCurrency(pagado) : '--'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {bloqueado && onDesbloquear && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onDesbloquear}
              className="whitespace-nowrap rounded bg-amber-600 px-3 py-1 text-sm font-medium text-white hover:bg-amber-700"
            >
              Desbloquear
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
