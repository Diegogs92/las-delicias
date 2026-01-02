'use client';

import { formatCurrency, formatNumber } from '@/lib/format';
import type { ReventaCadete } from '@/types/database';

interface CadeteCardProps {
  cadete: ReventaCadete;
  entregas: Array<{ clienteNombre: string; monto: number }>;
  egresos: {
    insumosCasaCentral: number;
    insumosReventa: number;
    otrosEgresos: number;
    diferenciaAdelantos: number;
  };
  totalARendir: number;
  yaRendio: boolean;
  rendidoAt?: string;
  onMarcarRendido: () => void;
  onVerDetalle: () => void;
}

export function CadeteCard({
  cadete,
  entregas,
  egresos,
  totalARendir,
  yaRendio,
  rendidoAt,
  onMarcarRendido,
  onVerDetalle,
}: CadeteCardProps) {
  const totalEntregas = entregas.reduce((acc, e) => acc + e.monto, 0);
  const totalEgresos = egresos.insumosCasaCentral + egresos.insumosReventa + egresos.otrosEgresos;

  const formatHora = (isoString?: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div
      className={`rounded-lg border p-4 transition-colors ${
        yaRendio
          ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/10'
          : 'border-primary/20 bg-white dark:border-dark-border dark:bg-dark-card'
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-primary-dark dark:text-dark-text">
          {cadete.nombre}
        </h3>
        <div className="flex items-center gap-2">
          {yaRendio ? (
            <span className="rounded-full bg-green-600 px-3 py-1 text-sm font-medium text-white">
              Rendido{rendidoAt && ` ${formatHora(rendidoAt)}`}
            </span>
          ) : (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-800 dark:bg-amber-900/20 dark:text-amber-400">
              Pendiente
            </span>
          )}
        </div>
      </div>

      <div className="mb-3">
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="font-medium text-primary-dark/70 dark:text-dark-text/70">
            Entregas ({formatNumber(entregas.length)}):
          </span>
          <span className="font-semibold text-primary-dark dark:text-dark-text">
            {formatCurrency(totalEntregas)}
          </span>
        </div>
        {entregas.length > 0 && (
          <div className="ml-2 space-y-1 text-xs text-primary-dark/60 dark:text-dark-text/60">
            {entregas.slice(0, 3).map((entrega, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <span>{entrega.clienteNombre}</span>
                <span>{formatCurrency(entrega.monto)}</span>
              </div>
            ))}
            {entregas.length > 3 && (
              <button
                type="button"
                onClick={onVerDetalle}
                className="text-primary hover:underline dark:text-primary-light"
              >
                Ver todas...
              </button>
            )}
          </div>
        )}
      </div>

      {totalEgresos > 0 && (
        <div className="mb-3">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="font-medium text-primary-dark/70 dark:text-dark-text/70">Egresos:</span>
            <span className="font-semibold text-red-600 dark:text-red-400">
              -{formatCurrency(totalEgresos)}
            </span>
          </div>
          <div className="ml-2 space-y-1 text-xs text-primary-dark/60 dark:text-dark-text/60">
            {egresos.insumosCasaCentral > 0 && (
              <div className="flex items-center justify-between">
                <span>Insumos Casa Central</span>
                <span>{formatCurrency(egresos.insumosCasaCentral)}</span>
              </div>
            )}
            {egresos.insumosReventa > 0 && (
              <div className="flex items-center justify-between">
                <span>Insumos Reventa</span>
                <span>{formatCurrency(egresos.insumosReventa)}</span>
              </div>
            )}
            {egresos.otrosEgresos > 0 && (
              <div className="flex items-center justify-between">
                <span>Otros</span>
                <span>{formatCurrency(egresos.otrosEgresos)}</span>
              </div>
            )}
            {Math.abs(egresos.diferenciaAdelantos) > 0.01 && (
              <div className="flex items-center justify-between">
                <span>Devuelto</span>
                <span
                  className={
                    egresos.diferenciaAdelantos >= 0
                      ? 'text-green-600 dark:text-green-300'
                      : 'text-red-600 dark:text-red-300'
                  }
                >
                  {formatCurrency(egresos.diferenciaAdelantos)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mb-3 rounded-md border border-primary/20 bg-primary/5 p-2 dark:border-dark-border dark:bg-dark-bg">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-primary-dark dark:text-dark-text">Total a rendir:</span>
          <span className="text-lg font-bold text-primary dark:text-primary-light">
            {formatCurrency(totalARendir)}
          </span>
        </div>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={onMarcarRendido} className="btn-primary flex-1">
          {yaRendio ? 'Agregar rendicion' : 'Marcar como rendido'}
        </button>
        <button type="button" onClick={onVerDetalle} className="btn-secondary flex-1">
          Ver detalle
        </button>
      </div>
    </div>
  );
}
