'use client';

import { useState } from 'react';
import { Modal } from './Modal';

interface Categoria {
  nombre: string;
  cantidad: number;
}

interface RenombrarCategoriaModalProps {
  isOpen: boolean;
  onClose: () => void;
  categorias: Categoria[];
  onRenombrar: (categoriaActual: string, categoriaNueva: string) => Promise<void>;
  onShowToast: (mensaje: string, tipo: 'success' | 'error') => void;
}

export function RenombrarCategoriaModal({
  isOpen,
  onClose,
  categorias,
  onRenombrar,
  onShowToast,
}: RenombrarCategoriaModalProps) {
  const [categoriaActual, setCategoriaActual] = useState('');
  const [categoriaNueva, setCategoriaNueva] = useState('');
  const [saving, setSaving] = useState(false);

  const categoriaSeleccionada = categorias.find((c) => c.nombre === categoriaActual);
  const nombreValido = categoriaNueva.trim().length > 0 && categoriaNueva.trim() !== categoriaActual;

  const handleSubmit = async () => {
    if (!categoriaActual || !nombreValido) return;

    setSaving(true);
    try {
      await onRenombrar(categoriaActual, categoriaNueva.trim());
      onShowToast(`Categoría renombrada a "${categoriaNueva.trim()}"`, 'success');
      handleClose();
    } catch {
      onShowToast('Error al renombrar categoría', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setCategoriaActual('');
    setCategoriaNueva('');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Renombrar Categoría" size="md">
      <div className="space-y-4">
        <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
          Esta acción renombrará la categoría en las tablas de Reventa y Salón.
        </p>

        <div>
          <label className="mb-1 block text-xs font-medium text-primary-dark dark:text-white">
            Categoría actual
          </label>
          <select
            value={categoriaActual}
            onChange={(e) => {
              setCategoriaActual(e.target.value);
              setCategoriaNueva(e.target.value);
            }}
            className="w-full rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm text-primary-dark focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:border-dark-border dark:bg-dark-card dark:text-white"
          >
            <option value="">Seleccionar categoría</option>
            {categorias.map((cat) => (
              <option key={cat.nombre} value={cat.nombre}>
                {cat.nombre} ({cat.cantidad} productos)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-primary-dark dark:text-white">
            Nuevo nombre
          </label>
          <input
            type="text"
            value={categoriaNueva}
            onChange={(e) => setCategoriaNueva(e.target.value)}
            placeholder="Nuevo nombre de categoría"
            className="w-full rounded-lg border border-primary/20 bg-white px-3 py-2 text-sm text-primary-dark focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary dark:border-dark-border dark:bg-dark-card dark:text-white"
          />
        </div>

        {categoriaSeleccionada && (
          <div className="rounded-lg bg-primary/5 p-3 dark:bg-dark-hover">
            <p className="text-sm text-primary-dark dark:text-white">
              <strong>{categoriaSeleccionada.cantidad}</strong> productos serán afectados en ambas tablas
              (Reventa y Salón).
            </p>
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
            disabled={saving || !categoriaActual || !nombreValido}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? 'Renombrando...' : 'Renombrar'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
