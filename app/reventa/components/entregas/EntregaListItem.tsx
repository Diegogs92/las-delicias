'use client';

import { AlertTriangle, ArrowUpCircle, Ban, CheckCircle2 } from 'lucide-react';
import { formatCurrency } from '@/lib/format';

interface EntregaListItemProps {
  clienteNombre: string;
  totalPedido: number;
  saldoPrevio: number;
  items: Array<{ nombre: string; cantidad: number; precio: number }>;
  bloqueado: boolean;
  bloqueadoRazon?: string | null;
  entregado: boolean;
  onEntregar: () => void;
  onRevertir?: () => void;
  onDesbloquear?: () => void;
}

export function EntregaListItem({
  clienteNombre,
  totalPedido,
  saldoPrevio,
  items,
  bloqueado,
  bloqueadoRazon,
  entregado,
  onEntregar,
  onRevertir,
  onDesbloquear,
}: EntregaListItemProps) {
  const totalEsperado = totalPedido - saldoPrevio;

  const estadoSaldo =
    Math.abs(saldoPrevio) < 0.01 ? 'al_dia' : saldoPrevio > 0 ? 'a_favor' : 'deuda';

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
            {!entregado && !bloqueado && estadoSaldo === 'deuda' && (
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            )}
            {!entregado && !bloqueado && estadoSaldo === 'a_favor' && (
              <ArrowUpCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
            )}
            <h4 className="font-semibold text-primary-dark dark:text-dark-text">
              {clienteNombre}
            </h4>
            {!bloqueado && (
              <>
                {!entregado ? (
                  <button
                    type="button"
                    onClick={onEntregar}
                    className="whitespace-nowrap rounded bg-green-600 px-3 py-1 text-sm font-medium text-white hover:bg-green-700 dark:bg-green-700 dark:hover:bg-green-800"
                  >
                    Entregar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRevertir}
                    className="group whitespace-nowrap rounded bg-green-600 px-3 py-1 text-sm font-medium text-white hover:bg-green-700 dark:bg-green-700 dark:hover:bg-green-800"
                  >
                    <span className="group-hover:hidden">Entregado</span>
                    <span className="hidden group-hover:inline">Revertir entrega</span>
                  </button>
                )}
              </>
            )}
          </div>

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
                          {formatCurrency(item.precio)} x{item.cantidad}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-primary-dark/70 dark:text-dark-text/70">Pedido:</span>
                <span className="font-medium text-primary-dark dark:text-dark-text">
                  {formatCurrency(totalPedido)}
                </span>
              </div>

              {estadoSaldo === 'deuda' && (
                <div className="flex items-center justify-between">
                  <span className="text-red-700 dark:text-red-400">Deuda:</span>
                  <span className="font-semibold text-red-700 dark:text-red-400">
                    {formatCurrency(Math.abs(saldoPrevio))}
                  </span>
                </div>
              )}

              {estadoSaldo === 'a_favor' && (
                <div className="flex items-center justify-between">
                  <span className="text-green-700 dark:text-green-400">A favor:</span>
                  <span className="font-semibold text-green-700 dark:text-green-400">
                    {formatCurrency(Math.abs(saldoPrevio))}
                  </span>
                </div>
              )}

              {estadoSaldo === 'al_dia' && (
                <div className="flex items-center justify-between">
                  <span className="text-primary-dark/70 dark:text-dark-text/70">Estado:</span>
                  <span className="font-medium text-primary dark:text-primary-light">Al dia</span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-primary/20 pt-1 dark:border-dark-border">
                <span className="font-semibold text-primary-dark dark:text-dark-text">Total:</span>
                <span className="text-base font-bold text-primary dark:text-primary-light">
                  {formatCurrency(totalEsperado)}
                </span>
              </div>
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
