'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { formatCurrency } from '@/lib/format';

interface CadeteDetalleModalProps {
  isOpen: boolean;
  onClose: () => void;
  cadeteNombre: string;
  fecha: string;
  entregas: Array<{ clienteNombre: string; monto: number }>;
  egresos: Array<{ concepto: string; monto: number; observaciones?: string | null }>;
  totalARendir: number;
  rendicionId?: string;
  onRevertirRendicion?: (id: string) => void;
}

export function CadeteDetalleModal({
  isOpen,
  onClose,
  cadeteNombre,
  fecha,
  entregas,
  egresos,
  totalARendir,
  rendicionId,
  onRevertirRendicion,
}: CadeteDetalleModalProps) {
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const totalEntregas = useMemo(
    () => entregas.reduce((acc, item) => acc + item.monto, 0),
    [entregas]
  );

  const totalEgresos = useMemo(
    () => egresos.reduce((acc, item) => acc + item.monto, 0),
    [egresos]
  );

  if (!isOpen || !portalReady) return null;

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-lg bg-white p-4 shadow-xl dark:bg-dark-card">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-primary-dark dark:text-white">
              {cadeteNombre} - {fecha}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border border-primary/15 bg-primary/5 p-2.5 dark:border-dark-border dark:bg-dark-bg">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-primary-dark dark:text-white">
              <span>Entregas</span>
              <span>{formatCurrency(totalEntregas)}</span>
            </div>
            {entregas.length === 0 ? (
              <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                Sin entregas.
              </p>
            ) : (
              <div className="space-y-0.5 text-xs text-primary-dark/70 dark:text-dark-text/70">
                {entregas.map((entrega, index) => (
                  <div key={`${entrega.clienteNombre}-${index}`} className="flex items-center justify-between">
                    <span>{entrega.clienteNombre}</span>
                    <span>{formatCurrency(entrega.monto)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-md border border-primary/15 bg-primary/5 p-2.5 dark:border-dark-border dark:bg-dark-bg">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-primary-dark dark:text-white">
              <span>Egresos</span>
              <span>-{formatCurrency(totalEgresos)}</span>
            </div>
            {egresos.length === 0 ? (
              <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                Sin egresos.
              </p>
            ) : (
              <div className="space-y-0.5 text-xs text-primary-dark/70 dark:text-dark-text/70">
                {egresos.map((egreso, index) => (
                  <div key={`${egreso.concepto}-${index}`} className="flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span>{egreso.concepto}</span>
                      {egreso.observaciones ? (
                        <span className="text-[10px] text-primary-dark/60 dark:text-dark-text-secondary">
                          {egreso.observaciones}
                        </span>
                      ) : null}
                    </div>
                    <span>{formatCurrency(egreso.monto)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 rounded-md border border-primary/15 bg-white p-2.5 dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center justify-between text-sm font-semibold text-primary-dark dark:text-white">
            <span>Total a rendir</span>
            <span>{formatCurrency(totalARendir)}</span>
          </div>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          {rendicionId && onRevertirRendicion && (
            <button
              type="button"
              className="btn-secondary text-sm"
              onClick={() => onRevertirRendicion(rendicionId)}
            >
              Revertir rendicion
            </button>
          )}
          <button type="button" className="btn-primary text-sm" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}


