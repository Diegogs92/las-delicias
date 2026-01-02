'use client';

import { ArrowUpDown, Ban, CheckCircle2 } from 'lucide-react';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatDateDisplay } from '../../lib/dates';

interface EntregaListItemProps {
  clienteNombre: string;
  totalPedido: number;
  montoPagado?: number | null;
  fechaEntrega?: string;
  items: Array<{ nombre: string; cantidad: number; precio: number }>;
  bloqueado: boolean;
  bloqueadoRazon?: string | null;
  entregado: boolean;
  mostrarPago?: boolean;
  onEntregar?: () => void;
  onRevertir?: () => void;
  onDesbloquear?: () => void;
}

export function EntregaListItem({
  clienteNombre,
  totalPedido,
  montoPagado,
  fechaEntrega,
  items,
  bloqueado,
  bloqueadoRazon,
  entregado,
  mostrarPago = true,
  onEntregar,
  onRevertir,
  onDesbloquear,
}: EntregaListItemProps) {
  const pagado = entregado ? (montoPagado ?? totalPedido) : null;

  return (
    <div
      className={`rounded-lg border p-4 ${
        entregado
          ? 'border-green-200 bg-green-50/50 dark:border-green-800 dark:bg-green-900/10'
          : bloqueado
            ? 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-900/20'
            : 'border-primary/15 bg-white dark:border-dark-border dark:bg-dark-card'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {bloqueado && <Ban className="h-4 w-4 text-red-600 dark:text-red-400" />}
            {entregado && <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />}
            <h4 className="font-semibold text-primary-dark dark:text-dark-text">
              {clienteNombre}
            </h4>
            {!bloqueado && (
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
          </div>

          {fechaEntrega && (
            <div className="mb-2 text-sm text-primary-dark/60 dark:text-dark-text/60">
              Pedido: {formatDateDisplay(fechaEntrega)}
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
                          {formatCurrency(item.precio)} x{formatNumber(item.cantidad)}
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
