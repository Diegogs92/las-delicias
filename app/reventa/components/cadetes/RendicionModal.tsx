'use client';

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowUpCircle, CheckCircle2, X } from 'lucide-react';
import { formatCurrency } from '@/lib/format';

interface RendicionModalProps {
  isOpen: boolean;
  onClose: () => void;
  cadeteNombre: string;
  montoEsperado: number;
  onConfirmar: (params: { montoRendido: number; notas: string }) => Promise<void>;
}

export function RendicionModal({
  isOpen,
  onClose,
  cadeteNombre,
  montoEsperado,
  onConfirmar,
}: RendicionModalProps) {
  const [montoRendido, setMontoRendido] = useState('');
  const [notas, setNotas] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setMontoRendido(montoEsperado === 0 ? '' : montoEsperado.toString());
      setNotas('');
    }
  }, [isOpen, montoEsperado]);

  const diferencia = useMemo(() => {
    const monto = Number(montoRendido);
    if (!Number.isFinite(monto)) return null;
    return monto - montoEsperado;
  }, [montoRendido, montoEsperado]);

  const estadoDiferencia = useMemo(() => {
    if (diferencia === null) return null;
    if (Math.abs(diferencia) < 0.01) return 'exacto';
    return diferencia > 0 ? 'excedente' : 'faltante';
  }, [diferencia]);

  const handleConfirmar = async () => {
    const monto = Number(montoRendido);
    if (!Number.isFinite(monto)) {
      return;
    }

    setSubmitting(true);
    try {
      await onConfirmar({
        montoRendido: monto,
        notas,
      });
      setMontoRendido('');
      setNotas('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !portalReady) return null;

  return createPortal(
    <div className="fixed left-0 top-0 right-0 bottom-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-card">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-primary-dark dark:text-dark-text">
            Confirmar rendicion - {cadeteNombre}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded p-1 hover:bg-primary/10 dark:hover:bg-dark-border disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-md border border-primary/15 bg-primary/5 p-3 text-sm dark:border-dark-border dark:bg-dark-bg">
            <div className="flex items-center justify-between">
              <span className="text-primary-dark/70 dark:text-dark-text/70">Total a rendir:</span>
              <span className="text-lg font-bold text-primary dark:text-primary-light">
                {formatCurrency(montoEsperado)}
              </span>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-dark-text">
              Monto rendido
            </label>
            <input
              type="text"
              inputMode="decimal"
              className="input-field w-full"
              value={montoRendido}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '' || raw === '-') {
                  setMontoRendido(raw);
                  return;
                }
                if (/^-?\d+([.,]\d*)?$/.test(raw)) {
                  setMontoRendido(raw);
                }
              }}
              placeholder="0.00"
              disabled={submitting}
              autoFocus
            />
          </div>

          {estadoDiferencia && (
            <div
              className={`rounded-md border p-3 text-sm ${
                estadoDiferencia === 'exacto'
                  ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-900/20 dark:text-green-400'
                  : estadoDiferencia === 'faltante'
                    ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400'
                    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-400'
              }`}
            >
              {estadoDiferencia === 'exacto' && (
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="font-medium">Monto exacto</span>
                </div>
              )}
              {estadoDiferencia === 'faltante' && diferencia !== null && (
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  <div>
                    <div className="font-medium">Falta {formatCurrency(Math.abs(diferencia))}</div>
                    <div className="mt-1 text-xs opacity-80">
                      Se registrara la diferencia en las notas
                    </div>
                  </div>
                </div>
              )}
              {estadoDiferencia === 'excedente' && diferencia !== null && (
                <div className="flex items-center gap-2">
                  <ArrowUpCircle className="h-4 w-4" />
                  <div>
                    <div className="font-medium">Excedente de {formatCurrency(diferencia)}</div>
                    <div className="mt-1 text-xs opacity-80">
                      Se registrara la diferencia en las notas
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-primary-dark dark:text-dark-text">
              Notas (opcional)
            </label>
            <textarea
              className="input-field w-full"
              rows={3}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Agregar observaciones..."
              disabled={submitting}
            />
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} disabled={submitting} className="btn-secondary">
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmar}
              disabled={submitting || !montoRendido}
              className="btn-primary"
            >
              {submitting ? 'Confirmando...' : 'Confirmar rendicion'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

