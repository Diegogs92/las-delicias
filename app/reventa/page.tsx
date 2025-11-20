'use client';

import { useEffect, useState, useCallback, FormEvent, useMemo } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import { formatCurrency } from '@/lib/format';
import type { ReventaCliente, ReventaProducto } from '@/types/database';

const ordenarClientes = (lista: ReventaCliente[]) =>
  [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));

export default function ReventaPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const [clientes, setClientes] = useState<ReventaCliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [productos, setProductos] = useState<ReventaProducto[]>([]);
  const [loadingProductos, setLoadingProductos] = useState(true);
  const [activeTab, setActiveTab] = useState<'productos' | 'clientes'>('productos');
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReventaCliente | null>(null);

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

  const fetchProductos = useCallback(async () => {
    setLoadingProductos(true);
    try {
      const { data, error } = await (supabase as any)
        .from('reventa_productos')
        .select('*')
        .order('nombre');
      if (error) throw error;
      setProductos(data ?? []);
    } catch (err) {
      console.error('Error cargando productos de reventa:', err);
      showToast('No se pudo cargar el catálogo de reventa', 'error');
    } finally {
      setLoadingProductos(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.all([fetchClientes(), fetchProductos()]);
  }, [fetchClientes, fetchProductos]);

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
      setShowAddModal(false);
      showToast(`Cliente ${nombre} agregado`, 'success');
    } catch (err) {
      console.error('Error agregando cliente reventa:', err);
      showToast('No se pudo agregar el cliente', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (cliente: ReventaCliente) => {
    setEditingId(cliente.id);
    setEditingName(cliente.nombre);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingName('');
    setSavingEdit(false);
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const nombre = editingName.trim();
    if (!nombre) return;
    if (clientes.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase() && c.id !== editingId)) {
      showToast('Ya existe otro cliente con ese nombre', 'info');
      return;
    }
    setSavingEdit(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_clientes')
        .update({ nombre })
        .eq('id', editingId);
      if (error) throw error;
      setClientes((prev) => ordenarClientes(prev.map((c) => (c.id === editingId ? { ...c, nombre } : c))));
      showToast('Nombre actualizado', 'success');
      cancelEdit();
    } catch (err) {
      console.error('Error editando cliente reventa:', err);
      showToast('No se pudo editar el cliente', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const performDelete = async () => {
    if (!deleteTarget) return;
    const cliente = deleteTarget;
    try {
      const { error } = await (supabase as any)
        .from('reventa_clientes')
        .delete()
        .eq('id', cliente.id);
      if (error) throw error;
      setClientes((prev) => prev.filter((c) => c.id !== cliente.id));
      showToast('Cliente eliminado', 'success');
      if (editingId === cliente.id) cancelEdit();
    } catch (err) {
      console.error('Error eliminando cliente reventa:', err);
      showToast('No se pudo eliminar el cliente', 'error');
    } finally {
      setDeleteTarget(null);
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
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('productos')}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'productos'
                ? 'bg-primary text-white shadow'
                : 'border border-primary/30 text-primary-dark hover:bg-primary/10 dark:text-white'
            }`}
          >
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('clientes')}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'clientes'
                ? 'bg-primary text-white shadow'
                : 'border border-primary/30 text-primary-dark hover:bg-primary/10 dark:text-white'
            }`}
          >
            Clientes
          </button>
        </div>
      </div>

      {activeTab === 'productos' && (
        <section className="card space-y-4">
          <p className="text-sm uppercase tracking-[0.5em] text-primary-dark/60 dark:text-dark-text-secondary">Productos</p>
          <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Catalogo para revendedores</h2>
          <div className="rounded-xl border border-primary-darker/30 bg-primary-light/5 p-0 dark:border-dark-border dark:bg-dark-card">
            {loadingProductos ? (
              <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">Cargando productos de reventa...</p>
            ) : productos.length === 0 ? (
              <p className="p-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">No hay productos configurados.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-primary-darker/20 dark:border-dark-border bg-white/70 dark:bg-dark-hover">
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Producto</th>
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Precio revendedor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productos.map((producto) => (
                      <tr
                        key={producto.id}
                        className="border-b border-primary-darker/10 last:border-b-0 dark:border-dark-border hover:bg-primary/10 dark:hover:bg-dark-hover"
                      >
                        <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">{producto.nombre}</td>
                        <td className="px-4 py-2 text-primary-dark dark:text-white">{formatCurrency(producto.precio)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'clientes' && (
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
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="btn-primary w-full sm:w-auto whitespace-nowrap px-6"
                >
                  Agregar
                </button>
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
                    {isAdmin && (
                      <th className="px-4 py-2 text-left font-semibold text-primary-dark dark:text-white">Acciones</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {clientesFiltrados.map((cliente) => (
                    <tr
                      key={cliente.id}
                      className="border-b border-primary-darker/10 last:border-b-0 dark:border-dark-border hover:bg-primary/10 dark:hover:bg-dark-hover"
                    >
                      <td className="px-4 py-2 font-medium text-primary-dark dark:text-white">
                        {editingId === cliente.id ? (
                          <form onSubmit={saveEdit} className="flex items-center gap-2">
                            <input
                              autoFocus
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="input-field py-1 px-2 text-sm"
                              disabled={savingEdit}
                            />
                            <button
                              type="submit"
                              className="btn-primary px-3 py-1 text-xs"
                              disabled={savingEdit || !editingName.trim()}
                            >
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="btn-secondary px-3 py-1 text-xs"
                              disabled={savingEdit}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </form>
                        ) : (
                          cliente.nombre
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-2 text-primary-dark dark:text-white">
                          {editingId !== cliente.id && (
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => startEdit(cliente)}
                                className="rounded-md border border-primary/30 px-2 py-1 text-xs font-semibold hover:bg-primary/10 dark:border-white/20 dark:hover:bg-white/10"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(cliente)}
                                className="rounded-md border border-red-300 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-600/40 dark:text-red-400 dark:hover:bg-red-600/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        </section>
      )}
      {showAddModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Nuevo cliente revendedor</h3>
              <button
                type="button"
                onClick={() => !submitting && setShowAddModal(false)}
                className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAgregar} className="space-y-4">
              <div>
                <label className="label-field">Nombre</label>
                <input
                  type="text"
                  className="input-field"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  disabled={submitting}
                  placeholder="Ej: FREDY"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => !submitting && setShowAddModal(false)}
                  className="btn-secondary"
                  disabled={submitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting || !newName.trim()}
                >
                  {submitting ? 'Guardando...' : 'Agregar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {deleteTarget && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-dark-card">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-primary-dark dark:text-white">Eliminar cliente</h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-md p-1 text-primary-dark hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-6 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
              ¿Confirmas eliminar {deleteTarget.nombre}? Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={performDelete}
                className="btn-danger"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
      <ToastContainer />
    </div>
  );
}
