'use client';

import { useEffect, useState, useCallback, FormEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import type { ReventaCliente } from '@/types/database';

const ordenarClientes = (lista: ReventaCliente[]) =>
  [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));

export default function ReventaPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const [clientes, setClientes] = useState<ReventaCliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchClientes = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_clientes')
        .select('*')
        .order('nombre');
      if (error) throw error;
      setClientes(ordenarClientes(data ?? []));
    } catch (err) {
      console.error('Error cargando clientes de reventa:', err);
      showToast('No se pudo cargar la lista de reventa', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchClientes();
  }, [fetchClientes]);

  const handleAgregar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nombre = newName.trim();
    if (!nombre) return;
    if (clientes.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase())) {
      showToast('El cliente ya existe en reventa', 'info');
      return;
    }
    setSubmitting(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_clientes')
        .insert({ nombre })
        .select('*')
        .maybeSingle();
      if (error || !data) throw error ?? new Error('No se pudo agregar');
      setClientes((prev) => ordenarClientes([...prev, data]));
      setNewName('');
      showToast(`Cliente ${nombre} agregado`, 'success');
    } catch (err) {
      console.error('Error agregando cliente reventa:', err);
      showToast('No se pudo agregar el cliente', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="card space-y-3">
        <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Reventa</p>
        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Gestión de clientes revendedores</h1>
        <p className="text-primary-dark/70 dark:text-dark-text-secondary">
          Este listado es independiente de los clientes generales. Solo se guarda el nombre y se muestra siempre en
          orden alfabético.
        </p>
      </div>

      <section className="card space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Clientes revendedores</p>
            <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
              {clientes.length} {clientes.length === 1 ? 'cliente' : 'clientes'}
            </h2>
            <p className="text-xs text-primary-dark/60 dark:text-dark-text-secondary">Siempre ordenados alfabéticamente.</p>
          </div>
          {isAdmin && (
            <form className="flex w-full max-w-md flex-col gap-3 sm:flex-row" onSubmit={handleAgregar}>
              <input
                type="text"
                name="nombre"
                placeholder="Nombre del cliente"
                className="input-field flex-1"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                disabled={submitting}
              />
              <button
                type="submit"
                className="btn-primary w-full whitespace-nowrap"
                disabled={submitting || !newName.trim()}
              >
                {submitting ? 'Guardando...' : 'Agregar'}
              </button>
            </form>
          )}
        </div>
        {!isAdmin && (
          <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
            Solo el administrador puede sumar nuevos clientes. El listado es visible para todo el equipo.
          </p>
        )}
        <div className="rounded-xl border border-primary-darker/30 bg-primary-light/5 p-4 dark:border-dark-border dark:bg-dark-card">
          {loading ? (
            <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando clientes...</p>
          ) : clientes.length === 0 ? (
            <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay clientes registrados aún.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {clientes.map((cliente) => (
                <li
                  key={cliente.id}
                  className="rounded-lg border border-primary-darker/20 bg-white/80 px-4 py-3 text-sm font-medium text-primary-dark dark:border-dark-border dark:bg-dark-hover dark:text-white"
                >
                  {cliente.nombre}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <ToastContainer />
    </div>
  );
}
