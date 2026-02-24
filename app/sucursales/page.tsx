'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Edit, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';

type Sucursal = {
  id: string;
  codigo: string;
  nombre: string;
  direccion: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
};

type SucursalForm = {
  codigo: string;
  nombre: string;
  direccion: string;
  activo: boolean;
};

const INITIAL_FORM: SucursalForm = {
  codigo: '',
  nombre: '',
  direccion: '',
  activo: true,
};

export default function SucursalesPage() {
  const { isDeveloper } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const [items, setItems] = useState<Sucursal[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<SucursalForm>(INITIAL_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Sucursal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSucursales = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await (supabase as any)
        .from('sucursales')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setItems((data ?? []) as Sucursal[]);
    } catch (error) {
      console.error('Error cargando sucursales:', error);
      showToast('No se pudieron cargar las sucursales.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isDeveloper) return;
    void fetchSucursales();
  }, [isDeveloper, fetchSucursales]);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => {
      return (
        item.nombre.toLowerCase().includes(term) ||
        item.codigo.toLowerCase().includes(term) ||
        (item.direccion ?? '').toLowerCase().includes(term)
      );
    });
  }, [items, query]);

  const resetForm = useCallback(() => {
    setForm(INITIAL_FORM);
    setEditingId(null);
  }, []);

  const handleSubmit = async () => {
    const codigo = form.codigo.trim().toUpperCase();
    const nombre = form.nombre.trim();
    const direccion = form.direccion.trim();

    if (!codigo || !nombre) {
      showToast('Codigo y nombre son obligatorios.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const { error } = await (supabase as any)
          .from('sucursales')
          .update({
            codigo,
            nombre,
            direccion: direccion || null,
            activo: form.activo,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId);
        if (error) throw error;
        showToast('Sucursal actualizada.', 'success');
      } else {
        const { error } = await (supabase as any).from('sucursales').insert({
          codigo,
          nombre,
          direccion: direccion || null,
          activo: form.activo,
        });
        if (error) throw error;
        showToast('Sucursal creada.', 'success');
      }

      resetForm();
      await fetchSucursales();
    } catch (error: any) {
      console.error('Error guardando sucursal:', error);
      const message = String(error?.message || '');
      if (message.toLowerCase().includes('duplicate key') || message.toLowerCase().includes('unique')) {
        showToast('El codigo de sucursal ya existe.', 'error');
      } else {
        showToast('No se pudo guardar la sucursal.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: Sucursal) => {
    setEditingId(item.id);
    setForm({
      codigo: item.codigo,
      nombre: item.nombre,
      direccion: item.direccion ?? '',
      activo: item.activo,
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await (supabase as any).from('sucursales').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      showToast('Sucursal eliminada.', 'success');
      setDeleteTarget(null);
      await fetchSucursales();
    } catch (error) {
      console.error('Error eliminando sucursal:', error);
      showToast('No se pudo eliminar la sucursal.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (!isDeveloper) {
    return (
      <div className="app-module max-w-3xl mx-auto py-12">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Acceso restringido</h1>
          <p className="text-slate-600 dark:text-slate-400">Solo desarrolladores pueden administrar sucursales.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module max-w-screen-2xl mx-auto space-y-6">
      <header className="module-hero space-y-1">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Sucursales</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Gestion de sucursales del sistema.</p>
      </header>

      <section className="card space-y-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="label-field">Codigo</label>
            <input
              value={form.codigo}
              onChange={(e) => setForm((prev) => ({ ...prev, codigo: e.target.value.toUpperCase() }))}
              placeholder="YB"
              className="input-field"
            />
          </div>
          <div className="space-y-1">
            <label className="label-field">Nombre</label>
            <input
              value={form.nombre}
              onChange={(e) => setForm((prev) => ({ ...prev, nombre: e.target.value }))}
              placeholder="Fanzolato"
              className="input-field"
            />
          </div>
          <div className="space-y-1">
            <label className="label-field">Direccion</label>
            <input
              value={form.direccion}
              onChange={(e) => setForm((prev) => ({ ...prev, direccion: e.target.value }))}
              placeholder="Fanzolato y Avellaneda"
              className="input-field"
            />
          </div>
          <div className="space-y-1">
            <label className="label-field">Estado</label>
            <select
              value={form.activo ? 'true' : 'false'}
              onChange={(e) => setForm((prev) => ({ ...prev, activo: e.target.value === 'true' }))}
              className="input-field"
            >
              <option value="true">Activa</option>
              <option value="false">Inactiva</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            className="btn-primary inline-flex items-center gap-2"
          >
            {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Crear sucursal'}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="btn-secondary inline-flex items-center gap-2">
              <X className="h-4 w-4" />
              Cancelar
            </button>
          )}
        </div>
      </section>

      <section className="card space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-field pl-10"
            placeholder="Buscar por codigo, nombre o direccion..."
          />
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Cargando sucursales...</p>
        ) : filteredItems.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No hay sucursales para mostrar.</p>
        ) : (
          <div className="space-y-2">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-slate-900 dark:text-white">{item.nombre}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Codigo: {item.codigo}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Direccion: {item.direccion || 'Sin direccion'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-1 text-[11px] font-semibold ${
                        item.activo
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                      }`}
                    >
                      {item.activo ? 'Activa' : 'Inactiva'}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="btn-icon btn-icon-sm btn-icon-ghost text-slate-600 dark:text-slate-300"
                      title="Editar sucursal"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="btn-icon btn-icon-sm btn-icon-ghost text-rose-600 dark:text-rose-300"
                      title="Eliminar sucursal"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {deleteTarget && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4">
          <div className="card w-full max-w-md space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-rose-100 p-2 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Eliminar sucursal</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Esta accion eliminara <span className="font-semibold">{deleteTarget.nombre}</span>.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button type="button" onClick={() => void handleDelete()} disabled={deleting} className="btn-danger">
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
}
