'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import type { Cliente } from '@/types/database';
import { Phone, Search, Edit, X, Save, Trash2, ChevronRight, ChevronDown } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { toTitleCase, formatNumber } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';

export default function ClientesPage() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [pedidosCounts, setPedidosCounts] = useState<Record<string, number>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Cliente | null>(null);
  const [expandedLetters, setExpandedLetters] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<Cliente | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { showToast, ToastContainer } = useToast();
  const { isAdmin } = useAuth();

  const fetchClientes = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('clientes')
        .select('*')
        .order('apellido_nombre');

      if (error) throw error;

      if (data) {
        setClientes(data as Cliente[]);

        const { data: pedidosData, error: pedidosError } = await supabase
          .from('pedidos')
          .select('cliente_id');

        if (pedidosError) {
          console.error('Error fetching pedidos:', pedidosError);
          setPedidosCounts({});
        } else {
          const counts: Record<string, number> = {};
          (pedidosData ?? []).forEach((pedido) => {
            const clienteId = (pedido as { cliente_id: string }).cliente_id;
            counts[clienteId] = (counts[clienteId] ?? 0) + 1;
          });
          setPedidosCounts(counts);
        }
      }
    } catch (error) {
      console.error('Error fetching clientes:', error);
      showToast('Error al cargar los clientes', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isAdmin) return;
    void fetchClientes();
  }, [fetchClientes, isAdmin]);

  const filteredClientes = useMemo(() => {
    if (!searchTerm.trim()) return clientes;
    const term = searchTerm.toLowerCase();
    return clientes.filter((cliente) => {
      const nombre = cliente.apellido_nombre.toLowerCase();
      const telefono = cliente.telefono ?? '';
      return nombre.includes(term) || telefono.includes(term);
    });
  }, [clientes, searchTerm]);

  const clientesOrdenados = useMemo(
    () => filteredClientes.slice().sort((a, b) => a.apellido_nombre.localeCompare(b.apellido_nombre, 'es')),
    [filteredClientes]
  );

  const clientesAgrupados = useMemo(() => {
    const grupos = new Map<string, Cliente[]>();
    clientesOrdenados.forEach((cliente) => {
      const inicialRaw = cliente.apellido_nombre.trim().charAt(0).toLocaleUpperCase('es');
      const inicial = inicialRaw ? inicialRaw : '#';
      const letra = /[A-ZÑ]/i.test(inicial) ? inicial : '#';
      if (!grupos.has(letra)) {
        grupos.set(letra, []);
      }
      grupos.get(letra)?.push(cliente);
    });
    return Array.from(grupos.entries());
  }, [clientesOrdenados]);

  const handleToggleGrupo = useCallback((letra: string) => {
    setExpandedLetters((prev) => ({ ...prev, [letra]: !prev[letra] }));
  }, []);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-AR');
  };

  const handleEdit = (cliente: Cliente) => {
    setEditingId(cliente.id);
    setEditForm({ ...cliente });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const handleSaveEdit = async () => {
    if (!editForm) return;

    try {
      // Verificar si el teléfono cambió
      const clienteOriginal = clientes.find(c => c.id === editForm.id);
      const telefonoNormalizado = editForm.telefono.replace(/\D/g, '');

      if (clienteOriginal && clienteOriginal.telefono !== telefonoNormalizado) {
        // Verificar si ya existe otro cliente con el mismo teléfono
        const { data: clienteExistente, error: checkError } = await (supabase as any)
          .from('clientes')
          .select('id, apellido_nombre, telefono')
          .eq('telefono', telefonoNormalizado)
          .neq('id', editForm.id)
          .maybeSingle();

        if (checkError) {
          console.error('Error verificando teléfono duplicado:', checkError);
          throw checkError;
        }

        if (clienteExistente) {
          showToast(
            `Ya existe otro cliente con el teléfono ${telefonoNormalizado}: ${clienteExistente.apellido_nombre}`,
            'error'
          );
          return;
        }
      }

      const updateData = {
        apellido_nombre: toTitleCase(editForm.apellido_nombre),
        telefono: telefonoNormalizado,
      };

      const { error } = await (supabase as any)
        .from('clientes')
        .update(updateData)
        .eq('id', editForm.id);

      if (error) throw error;

      showToast('Cliente actualizado exitosamente', 'success');
      setEditingId(null);
      setEditForm(null);
      void fetchClientes();
    } catch (error) {
      console.error('Error updating cliente:', error);
      showToast('Error al actualizar el cliente', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!isAdmin) return;

    setDeleting(true);
    try {
      const { error } = await supabase.from('clientes').delete().eq('id', deleteTarget.id);
      if (error) throw error;

      showToast('Cliente eliminado correctamente', 'success');
      await fetchClientes();
    } catch (error) {
      console.error('Error deleting cliente:', error);
      showToast('Error al eliminar el cliente', 'error');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="card max-w-3xl mx-auto text-center space-y-4">
        <h1 className="text-3xl font-bold text-primary-dark dark:text-white">Acceso restringido</h1>
        <p className="text-primary-dark/70 dark:text-dark-text-secondary">
          Sólo los administradores pueden administrar la base de clientes.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-screen-2xl mx-auto">
      <h1 className="text-4xl font-bold text-primary-dark dark:text-dark-text mb-8">Clientes</h1>

      {/* Buscador */}
      <div className="card mb-8">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-primary-dark dark:text-dark-text-secondary w-5 h-5" />
          <input
            type="text"
            placeholder="Buscar por nombre o teléfono..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-12"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={`cliente-skeleton-${index}`} className="card p-4 animate-pulse">
              <div className="mb-2 h-4 w-36 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="mb-2 h-3 w-24 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="h-3 w-32 rounded bg-gray-200 dark:bg-gray-700" />
            </div>
          ))}
        </div>
      ) : filteredClientes.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-xl text-primary-dark dark:text-dark-text-secondary">
            {searchTerm ? 'No se encontraron clientes' : 'No hay clientes registrados'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {clientesAgrupados.map(([letra, grupo]) => {
            const isSearchActive = Boolean(searchTerm.trim());
            const isExpanded = isSearchActive ? true : Boolean(expandedLetters[letra]);
            return (
              <div key={letra} className="space-y-4">
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-md bg-primary/5 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/70 transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary/10 hover:shadow-md dark:bg-dark-hover dark:text-dark-text-secondary"
                  onClick={() => handleToggleGrupo(letra)}
                  aria-expanded={isExpanded}
                >
                  <span>{letra}</span>
                  <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-dark/50 dark:text-dark-text-secondary">
                    {formatNumber(grupo.length)}
                    {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </span>
                </button>
                {isExpanded && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {grupo.map((cliente) => (
                      <div key={cliente.id} className="card p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl animate-fade-in">
                        {editingId === cliente.id && editForm ? (
                          <div className="space-y-3">
                            <h3 className="text-lg font-bold text-primary-dark dark:text-dark-text mb-3">
                              Editar Cliente
                            </h3>

                            <div>
                              <label className="label-field">Apellido y Nombre</label>
                              <input
                                type="text"
                                value={editForm.apellido_nombre}
                                onChange={(e) => setEditForm({ ...editForm, apellido_nombre: e.target.value })}
                                className="input-field"
                              />
                            </div>

                            <div>
                              <label className="label-field">Telefono</label>
                              <input
                                type="tel"
                                value={editForm.telefono}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    telefono: e.target.value.replace(/\D/g, ''),
                                  })
                                }
                                inputMode="numeric"
                                pattern="\d*"
                                className="input-field"
                              />
                            </div>

                            <div className="flex gap-2 pt-3">
                              <button
                                onClick={handleSaveEdit}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-1.5 text-sm bg-green-600 text-white rounded-lg transition-all duration-300 hover:-translate-y-0.5 hover:scale-105 hover:bg-green-700 hover:shadow-lg hover:shadow-green-400/30 dark:bg-green-700 dark:hover:bg-green-800"
                              >
                                <Save className="w-4 h-4" />
                                Guardar
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-1.5 text-sm bg-gray-500 text-white rounded-lg transition-all duration-300 hover:-translate-y-0.5 hover:scale-105 hover:bg-gray-600 hover:shadow-lg hover:shadow-gray-400/30 dark:bg-gray-600 dark:hover:bg-gray-700"
                              >
                                <X className="w-4 h-4" />
                                Cancelar
                              </button>
                            </div>
                            {isAdmin && (
                              <button
                                onClick={() => setDeleteTarget(cliente)}
                                className="mt-3 flex items-center justify-center gap-2 px-4 py-1.5 text-sm bg-red-500 text-white rounded-lg transition-all duration-300 hover:-translate-y-0.5 hover:scale-105 hover:bg-red-600 hover:shadow-lg hover:shadow-red-400/30"
                              >
                                <Trash2 className="w-4 h-4" />
                                Eliminar cliente
                              </button>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex justify-between items-start mb-3">
                              <h3 className="text-lg font-bold text-primary-dark dark:text-dark-text">
                                {cliente.apellido_nombre}
                              </h3>
                              <button
                                onClick={() => handleEdit(cliente)}
                                className="rounded-full p-1 text-primary transition-all duration-300 hover:-translate-y-0.5 hover:scale-110 hover:bg-primary/10 hover:text-primary-dark hover:shadow-sm dark:text-dark-accent dark:hover:bg-white/10 dark:hover:text-white"
                                title="Editar cliente"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="space-y-1 text-primary-dark dark:text-dark-text-secondary mb-3">
                              <div className="flex items-center justify-between">
                                <div>
                                  <span className="font-semibold">Telefono:</span> {cliente.telefono}
                                </div>
                                <a
                                  href={`https://wa.me/${cliente.telefono.replace(/\D/g, '')}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-full p-1 text-primary transition-all duration-300 hover:-translate-y-0.5 hover:scale-110 hover:bg-primary/10 hover:text-primary-dark hover:shadow-sm dark:text-dark-accent dark:hover:bg-white/10 dark:hover:text-white"
                                  title="Abrir WhatsApp"
                                >
                                  <Phone className="w-4 h-4" />
                                </a>
                              </div>
                            </div>

                            <div className="pt-3 border-t border-primary-darker dark:border-dark-border">
                              <div className="flex justify-between items-center text-sm text-primary-dark dark:text-dark-text-secondary">
                                <span>Pedidos realizados:</span>
                                <span className="font-bold text-base text-primary dark:text-dark-accent">
                                  {formatNumber(pedidosCounts[cliente.id] || 0)}
                                </span>
                              </div>
                              <div className="text-xs text-primary-dark dark:text-dark-text-secondary mt-1">
                                <span>Registrado: {formatDate(cliente.created_at)}</span>
                              </div>
                            </div>
                            {isAdmin && (
                              <button
                                onClick={() => setDeleteTarget(cliente)}
                                className="mt-3 flex items-center justify-center gap-2 px-4 py-1.5 text-sm bg-red-500 text-white rounded-lg transition-all duration-300 hover:-translate-y-0.5 hover:scale-105 hover:bg-red-600 hover:shadow-lg hover:shadow-red-400/30"
                              >
                                <Trash2 className="w-4 h-4" />
                                Eliminar cliente
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 px-4 py-10">
          <div className="card w-full max-w-lg animate-slide-in">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.3em] text-primary-dark/70 dark:text-dark-text-secondary">
                  Confirmar eliminación
                </p>
                <h3 className="text-2xl font-bold text-primary-dark dark:text-white mt-1">
                  Eliminar cliente
                </h3>
                <p className="text-primary-dark/80 dark:text-dark-text-secondary mt-2">
                  ¿Eliminar a <span className="font-semibold">{deleteTarget.apellido_nombre}</span>? También se eliminarán sus pedidos asociados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                className="rounded-full p-1 text-primary-dark transition-all duration-200 hover:bg-primary/10 hover:text-primary dark:text-dark-text-secondary"
                aria-label="Cerrar confirmación"
                disabled={deleting}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary hover:-translate-y-0.5 hover:shadow-md"
                disabled={deleting}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="btn-primary bg-red-600 text-white border-red-700 hover:-translate-y-0.5 hover:bg-red-700 hover:shadow-lg hover:shadow-red-500/30"
                disabled={deleting}
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Estadísticas */}
      <div className="card mt-8">
        <h2 className="text-2xl font-bold text-primary-dark dark:text-dark-text mb-4">Estadísticas</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center">
            <p className="text-4xl font-bold text-primary dark:text-dark-accent">{formatNumber(clientes.length)}</p>
            <p className="text-primary-dark dark:text-dark-text-secondary mt-2">Total de Clientes</p>
          </div>
          <div className="text-center">
            <p className="text-4xl font-bold text-primary dark:text-dark-accent">
              {formatNumber(Object.values(pedidosCounts).reduce((a, b) => a + b, 0))}
            </p>
            <p className="text-primary-dark dark:text-dark-text-secondary mt-2">Total de Pedidos</p>
          </div>
          <div className="text-center">
            <p className="text-4xl font-bold text-primary dark:text-dark-accent">
              {clientes.length > 0
                ? (Object.values(pedidosCounts).reduce((a, b) => a + b, 0) / clientes.length).toLocaleString(
                    'es-AR',
                    { minimumFractionDigits: 1, maximumFractionDigits: 1 }
                  )
                : '0'}
            </p>
            <p className="text-primary-dark dark:text-dark-text-secondary mt-2">Promedio por Cliente</p>
          </div>
        </div>
      </div>

      <ToastContainer />
    </div>
  );
}
