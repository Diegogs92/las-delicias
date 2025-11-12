'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Cliente } from '@/types/database';
import { normalizarTelefono } from '@/lib/pedidos/form-utils';

interface FormularioClienteProps {
  clientes: Cliente[];
  selectedClienteId: string;
  onSelectCliente: (id: string) => void;
  onCreateCliente: (nombre: string, telefono: string) => Promise<void>;
  disabled?: boolean;
}

export default function FormularioCliente({
  clientes,
  selectedClienteId,
  onSelectCliente,
  onCreateCliente,
  disabled = false,
}: FormularioClienteProps) {
  const [showNewForm, setShowNewForm] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [creando, setCreando] = useState(false);

  const handleCrearCliente = async () => {
    if (!nuevoNombre.trim()) return;

    setCreando(true);
    try {
      await onCreateCliente(nuevoNombre.trim(), nuevoTelefono.trim());
      setNuevoNombre('');
      setNuevoTelefono('');
      setShowNewForm(false);
    } catch (error) {
      console.error('Error creando cliente:', error);
    } finally {
      setCreando(false);
    }
  };

  const handleCancelar = () => {
    setShowNewForm(false);
    setNuevoNombre('');
    setNuevoTelefono('');
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold uppercase tracking-wide text-primary-dark dark:text-white">
        Cliente <span className="text-red-500">*</span>
      </label>

      {!showNewForm ? (
        <>
          <select
            value={selectedClienteId}
            onChange={(e) => onSelectCliente(e.target.value)}
            disabled={disabled}
            className="input-field w-full"
            required
          >
            <option value="">Seleccionar cliente</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.apellido_nombre}
                {c.telefono ? ` - ${c.telefono}` : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewForm(true)}
            disabled={disabled}
            className="btn-secondary flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Nuevo Cliente
          </button>
        </>
      ) : (
        <div className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 dark:border-white/10 dark:bg-white/5">
          <h3 className="text-sm font-bold uppercase tracking-wide text-primary-dark dark:text-white">
            Crear Nuevo Cliente
          </h3>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary-dark/80 dark:text-white/80">
              Nombre Completo <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              placeholder="Apellido y Nombre"
              disabled={creando}
              className="input-field w-full"
              autoFocus
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-primary-dark/80 dark:text-white/80">
              Teléfono (opcional)
            </label>
            <input
              type="tel"
              value={nuevoTelefono}
              onChange={(e) => setNuevoTelefono(normalizarTelefono(e.target.value))}
              placeholder="1234567890"
              disabled={creando}
              className="input-field w-full"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCrearCliente}
              disabled={!nuevoNombre.trim() || creando}
              className="btn-primary flex-1"
            >
              {creando ? 'Creando...' : 'Crear'}
            </button>
            <button
              type="button"
              onClick={handleCancelar}
              disabled={creando}
              className="btn-secondary flex items-center gap-1"
            >
              <X className="h-4 w-4" />
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
