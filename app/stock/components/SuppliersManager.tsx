'use client';

import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Save, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { RawMaterialSupplier } from '@/types/stock';
import ConfirmationModal from '@/components/ConfirmationModal';
import ModalPortal from '@/components/ModalPortal';

interface SuppliersManagerProps {
    onError?: (msg: string) => void;
}

const EMPTY_SUPPLIER = {
    name: '',
    contact_name: '',
    phone: '',
    email: '',
    notes: '',
    active: true
};

export default function SuppliersManager({ onError }: SuppliersManagerProps) {
    const [suppliers, setSuppliers] = useState<RawMaterialSupplier[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [openForm, setOpenForm] = useState(false);
    const [editing, setEditing] = useState<RawMaterialSupplier | null>(null);
    const [toDelete, setToDelete] = useState<RawMaterialSupplier | null>(null);
    const [form, setForm] = useState(EMPTY_SUPPLIER);

    useEffect(() => {
        fetchSuppliers();
    }, []);

    const fetchSuppliers = async () => {
        try {
            setLoading(true);
            const { data, error } = await (supabase as any)
                .from('raw_material_suppliers')
                .select('*')
                .order('name');

            if (error) throw error;
            setSuppliers(data || []);
        } catch (error) {
            console.error('Error fetching suppliers:', error);
            onError?.('Error al cargar proveedores');
        } finally {
            setLoading(false);
        }
    };

    const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_SUPPLIER);
        setOpenForm(true);
    };

    const openEdit = (supplier: RawMaterialSupplier) => {
        setEditing(supplier);
        setForm({
            name: supplier.name,
            contact_name: supplier.contact_name || '',
            phone: supplier.phone || '',
            email: supplier.email || '',
            notes: supplier.notes || '',
            active: supplier.active
        });
        setOpenForm(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);

        try {
            if (editing) {
                const { error } = await (supabase as any)
                    .from('raw_material_suppliers')
                    .update({ ...form, updated_at: new Date().toISOString() })
                    .eq('id', editing.id);

                if (error) throw error;
            } else {
                const { error } = await (supabase as any)
                    .from('raw_material_suppliers')
                    .insert([form]);

                if (error) throw error;
            }

            setOpenForm(false);
            fetchSuppliers();
        } catch (error) {
            console.error('Error saving supplier:', error);
            onError?.('Error al guardar proveedor');
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async () => {
        if (!toDelete) return;
        try {
            const { error } = await (supabase as any)
                .from('raw_material_suppliers')
                .delete()
                .eq('id', toDelete.id);
            if (error) throw error;
            fetchSuppliers();
        } catch (error) {
            console.error('Error deleting supplier:', error);
            onError?.('No se pudo eliminar proveedor (puede tener órdenes asociadas)');
        }
    };

    return (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">Proveedores</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Gestiona contactos y estado de proveedores.</p>
                </div>
                <button
                    onClick={openCreate}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
                >
                    <Plus className="h-4 w-4" />
                    Nuevo proveedor
                </button>
            </div>

            {loading ? (
                <div className="py-8 text-center text-sm text-slate-500">Cargando proveedores...</div>
            ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                            <tr>
                                <th className="px-4 py-3 font-medium">Proveedor</th>
                                <th className="px-4 py-3 font-medium">Contacto</th>
                                <th className="px-4 py-3 font-medium">Teléfono</th>
                                <th className="px-4 py-3 font-medium">Email</th>
                                <th className="px-4 py-3 font-medium">Estado</th>
                                <th className="px-4 py-3 text-right font-medium">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {suppliers.map((supplier) => (
                                <tr key={supplier.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{supplier.name}</td>
                                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{supplier.contact_name || '-'}</td>
                                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{supplier.phone || '-'}</td>
                                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{supplier.email || '-'}</td>
                                    <td className="px-4 py-3">
                                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${supplier.active
                                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                            }`}>
                                            {supplier.active ? 'Activo' : 'Inactivo'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex justify-end gap-2">
                                            <button
                                                onClick={() => openEdit(supplier)}
                                                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-primary dark:hover:bg-slate-800"
                                                title="Editar"
                                            >
                                                <Pencil className="h-4 w-4" />
                                            </button>
                                            <button
                                                onClick={() => setToDelete(supplier)}
                                                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-500 dark:hover:bg-slate-800"
                                                title="Eliminar"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {suppliers.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                                        No hay proveedores cargados.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {openForm && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                            <div className="mb-4 flex items-center justify-between">
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                                    {editing ? 'Editar proveedor' : 'Nuevo proveedor'}
                                </h3>
                                <button onClick={() => setOpenForm(false)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700">
                                    <X className="h-5 w-5 text-slate-500" />
                                </button>
                            </div>

                            <form onSubmit={handleSave} className="space-y-4">
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Nombre</label>
                                    <input
                                        required
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        placeholder="Nombre del proveedor"
                                    />
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Contacto</label>
                                        <input
                                            value={form.contact_name}
                                            onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Teléfono</label>
                                        <input
                                            value={form.phone}
                                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Email</label>
                                        <input
                                            type="email"
                                            value={form.email}
                                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        />
                                    </div>
                                    <label className="flex items-center gap-2 self-end pb-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                                        <input
                                            type="checkbox"
                                            checked={form.active}
                                            onChange={(e) => setForm({ ...form, active: e.target.checked })}
                                            className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                                        />
                                        Proveedor activo
                                    </label>
                                </div>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Notas</label>
                                    <textarea
                                        rows={3}
                                        value={form.notes}
                                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        placeholder="Observaciones de compra, horarios, condiciones, etc."
                                    />
                                </div>

                                <div className="flex justify-end gap-3 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setOpenForm(false)}
                                        className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
                                    >
                                        <Save className="h-4 w-4" />
                                        {saving ? 'Guardando...' : 'Guardar'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </ModalPortal>
            )}

            <ConfirmationModal
                isOpen={!!toDelete}
                onClose={() => setToDelete(null)}
                onConfirm={confirmDelete}
                title="Eliminar proveedor"
                message={`¿Seguro que quieres eliminar "${toDelete?.name}"?`}
                confirmText="Eliminar"
                isDangerous={true}
            />
        </div>
    );
}
