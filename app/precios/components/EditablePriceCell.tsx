'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, X, AlertTriangle } from 'lucide-react';
import { formatCurrency, stripNonDigits } from '@/lib/format';

interface EditablePriceCellProps {
  precio: number;
  onSave: (nuevoPrecio: number) => Promise<void>;
  disabled?: boolean;
  className?: string;
  confirmarCambiosGrandes?: boolean;
}

export function EditablePriceCell({ precio, onSave, disabled, className, confirmarCambiosGrandes = true }: EditablePriceCellProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const precioNumerico = Number(value) || 0;
  const cambio = precioNumerico - precio;
  const porcentajeCambio = precio > 0 ? Math.round((cambio / precio) * 100) : 0;
  const esCambioGrande = Math.abs(porcentajeCambio) > 50;

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const handleStartEdit = useCallback(() => {
    if (disabled) return;
    setValue(String(precio));
    setEditing(true);
  }, [precio, disabled]);

  const handleCancel = useCallback(() => {
    setEditing(false);
    setValue('');
    setShowConfirm(false);
  }, []);

  const handleSave = useCallback(async (forzar = false) => {
    const nuevoPrecio = Number(value);
    if (!Number.isFinite(nuevoPrecio) || nuevoPrecio <= 0) {
      handleCancel();
      return;
    }

    if (nuevoPrecio === precio) {
      handleCancel();
      return;
    }

    const cambioActual = precio > 0 ? Math.abs((nuevoPrecio - precio) / precio) : 0;
    if (confirmarCambiosGrandes && cambioActual > 0.5 && !forzar) {
      setShowConfirm(true);
      return;
    }

    setSaving(true);
    setShowConfirm(false);
    try {
      await onSave(nuevoPrecio);
      setEditing(false);
      setValue('');
    } catch (err) {
      console.error('Error guardando precio:', err);
    } finally {
      setSaving(false);
    }
  }, [value, precio, onSave, handleCancel, confirmarCambiosGrandes]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void handleSave();
      } else if (e.key === 'Escape') {
        handleCancel();
      }
    },
    [handleSave, handleCancel]
  );

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setValue(stripNonDigits(e.target.value));
  }, []);

  if (editing) {
    if (showConfirm) {
      return (
        <div className={`flex flex-col gap-2 ${className ?? ''}`}>
          <div className="flex items-center gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-2 dark:border-yellow-600/50 dark:bg-yellow-900/20">
            <AlertTriangle className="h-4 w-4 flex-shrink-0 text-yellow-600 dark:text-yellow-400" />
            <div className="text-xs">
              <p className="font-medium text-yellow-800 dark:text-yellow-300">Cambio significativo</p>
              <p className="text-yellow-700 dark:text-yellow-400">
                {cambio > 0 ? 'Aumento' : 'Disminución'} de {Math.abs(porcentajeCambio)}%
              </p>
            </div>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setShowConfirm(false)}
              className="rounded px-2 py-1 text-xs font-medium text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
            >
              Volver
            </button>
            <button
              type="button"
              onClick={() => void handleSave(true)}
              disabled={saving}
              className="rounded bg-yellow-500 px-2 py-1 text-xs font-medium text-white hover:bg-yellow-600 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Confirmar'}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className={`flex items-center gap-2 ${className ?? ''}`}>
        <div className="flex flex-col">
          <div className="flex items-center gap-1">
            <span className="text-xs text-primary-dark/50 dark:text-dark-text-secondary">$</span>
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              value={value}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              disabled={saving}
              className={`w-20 rounded border bg-white px-2 py-1 text-sm font-medium text-primary-dark focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:bg-dark-card dark:text-white ${
                esCambioGrande
                  ? 'border-yellow-400 dark:border-yellow-600'
                  : 'border-primary/30 dark:border-dark-border'
              }`}
            />
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="rounded p-1 text-green-600 hover:bg-green-50 disabled:opacity-50 dark:text-green-400 dark:hover:bg-green-900/30"
              title="Guardar (Enter)"
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={saving}
              className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-900/30"
              title="Cancelar (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {cambio !== 0 && (
            <div className="mt-1 flex items-center gap-1 text-xs">
              <span className="text-primary-dark/60 dark:text-dark-text-secondary">
                {formatCurrency(precio)}
              </span>
              <span className="text-primary-dark/40 dark:text-dark-text-secondary">→</span>
              <span
                className={
                  cambio > 0
                    ? 'font-medium text-green-600 dark:text-green-400'
                    : 'font-medium text-red-600 dark:text-red-400'
                }
              >
                {formatCurrency(precioNumerico)}
              </span>
              <span
                className={
                  esCambioGrande
                    ? 'font-medium text-yellow-600 dark:text-yellow-400'
                    : cambio > 0
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-600 dark:text-red-400'
                }
              >
                ({cambio > 0 ? '+' : ''}
                {porcentajeCambio}%)
                {esCambioGrande && ' ⚠'}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleStartEdit}
      disabled={disabled}
      className={`rounded px-2 py-1 text-left font-medium text-primary-dark transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50 dark:text-white dark:hover:bg-dark-hover ${className ?? ''}`}
      title="Click para editar"
    >
      {formatCurrency(precio)}
    </button>
  );
}
