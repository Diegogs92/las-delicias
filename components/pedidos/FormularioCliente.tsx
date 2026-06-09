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
      <label className="label-field">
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
        <div className="space-y-3 rounded-md border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-800/30">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            Crear nuevo cliente
          </h3>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Nombre completo <span className="text-red-500">*</span>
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
            <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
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
