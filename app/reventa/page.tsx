'use client';

import { useEffect, useState, useCallback, FormEvent, useMemo } from 'react';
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
  const [search, setSearch] = useState('');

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
        .select('*');
      if (error || !data || !Array.isArray(data) || data.length === 0) throw error ?? new Error('No se pudo agregar');
      setClientes((prev) => ordenarClientes([...prev, data[0]]));
      setNewName('');
      showToast(`Cliente ${nombre} agregado`, 'success');
    } catch (err) {
      console.error('Error agregando cliente reventa:', err);
      showToast('No se pudo agregar el cliente', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const clientesFiltrados = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return clientes;
    return clientes.filter((c) => c.nombre.toLowerCase().includes(term));
  }, [clientes, search]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="card space-y-3">
        <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Reventa</p>
        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Gestión de clientes revendedores</h1>
        <p className="text-primary-dark/70 dark:text-dark-text-secondary">
          Listado independiente de los clientes generales. Solo se guarda el nombre.
        </p>
      </div>

      <section className="card space-y-6">
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-6">
            <div className="flex-1 min-w-[220px] space-y-1">
              <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Clientes revendedores</p>
              <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">
                {clientes.length} {clientes.length === 1 ? 'cliente' : 'clientes'}
              </h2>
            </div>
            <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row">
              <input
                type="text"
                placeholder="Buscar..."
                className="input-field flex-1"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {isAdmin && (
                <form className="flex flex-1 flex-row gap-3" onSubmit={handleAgregar}>
                  <input
                    type="text"
                    name="nombre"
                    placeholder="Nuevo cliente"
                    className="input-field flex-1"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    disabled={submitting}
                  />
                  <button
                    type="submit"
                    className="btn-primary whitespace-nowrap px-6"
                    disabled={submitting || !newName.trim()}
                  >
                    {submitting ? 'Guardando...' : 'Agregar'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
        {!isAdmin && (
          <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
            Solo el administrador puede sumar nuevos clientes. El listado es visible para todo el equipo.
          </p>
        )}
        <div className="rounded-xl border border-primary-darker/30 bg-primary-light/5 p-0 dark:border-dark-border dark:bg-dark-card">
          {loading ? (
            <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando clientes...</p>
          ) : clientesFiltrados.length === 0 ? (
            <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay coincidencias.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-primary-darker/20 dark:border-dark-border bg-white/70 dark:bg-dark-hover">
                    <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Nombre</th>
                  </tr>
                </thead>
                <tbody>
                  {clientesFiltrados.map((cliente) => (
                    <tr
                      key={cliente.id}
                      className="border-b border-primary-darker/10 last:border-b-0 dark:border-dark-border hover:bg-primary/10 dark:hover:bg-dark-hover"
                    >
                      <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">{cliente.nombre}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
      <ToastContainer />
    </div>
  );
}
