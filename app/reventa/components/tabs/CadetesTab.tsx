'use client';

import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import type { ReventaCadete } from '@/types/database';
import { formatNumber } from '@/lib/format';

interface CadetesTabProps {
  cadetesHook: {
    cadetes: ReventaCadete[];
    loading: boolean;
    crearCadete: (nombre: string) => Promise<{ success: boolean; error?: string }>;
    actualizarCadete: (id: string, nombre: string) => Promise<{ success: boolean; error?: string }>;
    eliminarCadete: (id: string) => Promise<{ success: boolean; error?: string }>;
  };
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export function CadetesTab({ cadetesHook, showToast }: CadetesTabProps) {
  const { cadetes, loading, crearCadete, actualizarCadete, eliminarCadete } = cadetesHook;

  const [nuevoNombre, setNuevoNombre] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoNombre, setEditandoNombre] = useState('');

  const handleCrearCadete = async () => {
    if (!nuevoNombre.trim()) return;

    const result = await crearCadete(nuevoNombre);
    if (result.success) {
      showToast('Cadete creado exitosamente', 'success');
      setNuevoNombre('');
    } else {
      showToast(result.error ?? 'Error al crear cadete', 'error');
    }
  };

  const handleActualizarCadete = async () => {
    if (!editandoId || !editandoNombre.trim()) return;

    const result = await actualizarCadete(editandoId, editandoNombre);
    if (result.success) {
      showToast('Cadete actualizado', 'success');
      setEditandoId(null);
      setEditandoNombre('');
    } else {
      showToast(result.error ?? 'Error al actualizar cadete', 'error');
    }
  };

  const handleEliminarCadete = async (id: string, nombre: string) => {
    if (!confirm(`Eliminar al cadete "${nombre}"?`)) return;

    const result = await eliminarCadete(id);
    if (result.success) {
      showToast('Cadete eliminado', 'success');
    } else {
      showToast(result.error ?? 'Error al eliminar cadete', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">
              Cadetes
            </p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              {formatNumber(cadetes.length)} {cadetes.length === 1 ? 'cadete' : 'cadetes'}
            </h2>
          </div>
          <div className="flex-1" />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Nombre del nuevo cadete"
              className="input-field"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleCrearCadete()}
            />
            <button
              type="button"
              className="btn-primary flex items-center gap-2"
              onClick={() => void handleCrearCadete()}
            >
              <Plus size={16} />
              Agregar
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando...</p>
        ) : (
          <div className="space-y-2">
            {cadetes.map((cadete) => {
              const esEdicion = editandoId === cadete.id;

              return (
                <div
                  key={cadete.id}
                  className="flex items-center gap-3 rounded-lg border border-primary/20 bg-white p-3 dark:border-dark-border dark:bg-dark-card"
                >
                  {esEdicion ? (
                    <>
                      <input
                        type="text"
                        className="input-field flex-1"
                        value={editandoNombre}
                        onChange={(e) => setEditandoNombre(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleActualizarCadete()}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => void handleActualizarCadete()}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        className="btn-secondary text-sm"
                        onClick={() => {
                          setEditandoId(null);
                          setEditandoNombre('');
                        }}
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 font-medium text-primary-dark dark:text-white">
                        {cadete.nombre}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditandoId(cadete.id);
                          setEditandoNombre(cadete.nombre);
                        }}
                        className="rounded p-1 hover:bg-primary/10"
                      >
                        <Pencil size={16} className="text-primary" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEliminarCadete(cadete.id, cadete.nombre)}
                        className="rounded p-1 hover:bg-red-100"
                      >
                        <Trash2 size={16} className="text-red-600" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
