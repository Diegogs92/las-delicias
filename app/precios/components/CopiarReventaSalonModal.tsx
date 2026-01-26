'use client';

import { useState, useMemo } from 'react';
import { Copy, AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { formatCurrency } from '@/lib/format';

interface ProductoPreview {
  nombre: string;
  precioReventa: number;
  precioSalonActual: number | null;
  precioSalonNuevo: number;
  esNuevo: boolean;
}

interface CopiarReventaSalonModalProps {
  isOpen: boolean;
  onClose: () => void;
  preciosReventa: { nombre: string; precio: number }[];
  preciosSalon: { nombre: string; precio: number }[];
  onCopiar: (margenPorcentaje: number) => Promise<void>;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
}

export function CopiarReventaSalonModal({
  isOpen,
  onClose,
  preciosReventa,
  preciosSalon,
  onCopiar,
  onShowToast,
}: CopiarReventaSalonModalProps) {
  const [margen, setMargen] = useState('25');
  const [saving, setSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const margenNum = Number(margen) || 0;

  const preview = useMemo<ProductoPreview[]>(() => {
    const salonMap = new Map(preciosSalon.map((p) => [p.nombre, p.precio]));

    return preciosReventa.map((reventa) => {
      const precioSalonActual = salonMap.get(reventa.nombre) ?? null;
      return {
        nombre: reventa.nombre,
        precioReventa: reventa.precio,
        precioSalonActual,
        precioSalonNuevo: Math.round(reventa.precio * (1 + margenNum / 100)),
        esNuevo: precioSalonActual === null,
      };
    });
  }, [preciosReventa, preciosSalon, margenNum]);

  const productosNuevos = preview.filter((p) => p.esNuevo).length;
  const productosActualizados = preview.filter((p) => !p.esNuevo).length;

  const handleSubmit = async () => {
    if (!showConfirm) {
      setShowConfirm(true);
      return;
    }

    setSaving(true);
    try {
      await onCopiar(margenNum);
      onShowToast(
        `${productosActualizados} actualizados, ${productosNuevos} creados con margen de ${margenNum}%`,
        'success'
      );
      handleClose();
    } catch {
      onShowToast('Error al copiar precios', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setMargen('25');
    setShowConfirm(false);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Copiar Reventa a Salón" size="lg">
      {showConfirm ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg bg-blue-50 p-4 dark:bg-blue-900/20">
            <Copy className="h-5 w-5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
            <div>
              <p className="font-medium text-blue-800 dark:text-blue-300">Confirmar copia</p>
              <p className="mt-1 text-sm text-blue-700 dark:text-blue-400">
                Se copiarán <strong>{preciosReventa.length}</strong> productos de Reventa a Salón con un margen de{' '}
                <strong>+{margenNum}%</strong>.
              </p>
              <ul className="mt-2 text-sm text-blue-700 dark:text-blue-400">
                <li>
                  • <strong>{productosActualizados}</strong> productos serán actualizados
                </li>
                <li>
                  • <strong>{productosNuevos}</strong> productos nuevos serán creados
                </li>
              </ul>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowConfirm(false)}
              className="rounded-lg px-4 py-2 text-sm font-medium text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
            >
              Volver
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? 'Copiando...' : 'Confirmar copia'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
            Esta acción copiará todos los precios de Reventa a Salón, aplicando el margen que especifiques.
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary-dark dark:text-white">
              Margen sobre precio Reventa
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={margen}
                onChange={(e) => setMargen(e.target.value)}
                placeholder="25"
                className="w-24 rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm text-primary-dark focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:border-dark-border dark:bg-dark-card dark:text-white"
              />
              <span className="text-sm text-primary-dark dark:text-white">%</span>
              <div className="flex gap-1">
                {[10, 20, 25, 30, 35].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setMargen(String(p))}
                    className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                      margen === String(p)
                        ? 'bg-primary text-white'
                        : 'text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover'
                    }`}
                  >
                    +{p}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-primary/5 p-3 dark:bg-dark-hover">
            <div className="flex items-center justify-between text-sm">
              <span className="text-primary-dark/70 dark:text-dark-text-secondary">
                Productos a procesar:
              </span>
              <span className="font-medium text-primary-dark dark:text-white">{preciosReventa.length}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-sm">
              <span className="text-primary-dark/70 dark:text-dark-text-secondary">Serán actualizados:</span>
              <span className="font-medium text-blue-600 dark:text-blue-400">{productosActualizados}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-sm">
              <span className="text-primary-dark/70 dark:text-dark-text-secondary">Serán creados:</span>
              <span className="font-medium text-green-600 dark:text-green-400">{productosNuevos}</span>
            </div>
          </div>

          {preview.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-primary-dark dark:text-white">Vista previa</p>
              <div className="max-h-48 overflow-y-auto rounded-lg border border-primary/10 dark:border-dark-border">
                <table className="min-w-full text-xs">
                  <thead className="bg-primary/5 dark:bg-dark-hover">
                    <tr>
                      <th className="px-2 py-1.5 text-left font-medium text-primary-dark dark:text-white">
                        Producto
                      </th>
                      <th className="px-2 py-1.5 text-right font-medium text-primary-dark dark:text-white">
                        Reventa
                      </th>
                      <th className="px-2 py-1.5 text-right font-medium text-primary-dark dark:text-white">
                        Salón Actual
                      </th>
                      <th className="px-2 py-1.5 text-right font-medium text-primary-dark dark:text-white">
                        Salón Nuevo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.slice(0, 10).map((p) => (
                      <tr key={p.nombre} className="border-t border-primary/10 dark:border-dark-border">
                        <td className="px-2 py-1.5 text-primary-dark dark:text-white">
                          {p.nombre}
                          {p.esNuevo && (
                            <span className="ml-1 inline-block rounded bg-green-100 px-1 text-[10px] font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
                              nuevo
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-right text-blue-600 dark:text-blue-400">
                          {formatCurrency(p.precioReventa)}
                        </td>
                        <td className="px-2 py-1.5 text-right text-primary-dark/60 dark:text-dark-text-secondary">
                          {p.precioSalonActual ? formatCurrency(p.precioSalonActual) : '-'}
                        </td>
                        <td className="px-2 py-1.5 text-right font-medium text-purple-600 dark:text-purple-400">
                          {formatCurrency(p.precioSalonNuevo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.length > 10 && (
                  <p className="px-2 py-1.5 text-center text-xs text-primary-dark/60 dark:text-dark-text-secondary">
                    ... y {preview.length - 10} más
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-dark-hover"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving || preciosReventa.length === 0}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              Copiar precios
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
