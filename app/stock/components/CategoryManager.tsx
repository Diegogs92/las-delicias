'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { X, Trash2, Plus, Pencil, Check } from 'lucide-react';
import type { StockCategory } from '@/types/stock';
import ConfirmationModal from '@/components/ConfirmationModal';
import ModalPortal from '@/components/ModalPortal';

interface CategoryManagerProps {
    onClose: () => void;
    onUpdate: () => void;
    onError?: (msg: string) => void;
}

export default function CategoryManager({ onClose, onUpdate, onError }: CategoryManagerProps) {
    const [categories, setCategories] = useState<StockCategory[]>([]);
    const [newCategory, setNewCategory] = useState('');
    const [loading, setLoading] = useState(false);

    const [categoryToDelete, setCategoryToDelete] = useState<{ id: string; name: string } | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingName, setEditingName] = useState('');

    useEffect(() => {
        fetchCategories();
    }, []);

    const fetchCategories = async () => {
        try {
            const { data, error } = await (supabase as any)
                .from('raw_material_categories')
                .select('*')
                .order('name');
            if (error) throw error;
            setCategories(data || []);
        } catch (error) {
            console.error('Error categories:', error);
        }
    };

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCategory.trim()) return;
        setLoading(true);

        try {
            const { error } = await (supabase as any)
                .from('raw_material_categories')
                .insert([{ name: newCategory.trim() }]);

            if (error) throw error;
            setNewCategory('');
            fetchCategories();
            onUpdate();
        } catch (error) {
            console.error('Error adding category:', error);
            onError?.('Error al agregar categoría (puede que ya exista)');
        } finally {
            setLoading(false);
        }
    };

    const handleStartEdit = (cat: StockCategory) => {
        setEditingId(cat.id);
        setEditingName(cat.name);
    };

    const handleSaveEdit = async () => {
        if (!editingId || !editingName.trim()) return;

        try {
            const { error } = await (supabase as any)
                .from('raw_material_categories')
                .update({ name: editingName.trim() })
                .eq('id', editingId);

            if (error) throw error;
            setEditingId(null);
            setEditingName('');
            fetchCategories();
            onUpdate();
        } catch (error) {
            console.error('Error updating category:', error);
            onError?.('Error al actualizar categoría');
        }
    };

    const confirmDelete = async () => {
        if (!categoryToDelete) return;

        try {
            const { error } = await (supabase as any)
                .from('raw_material_categories')
                .delete()
                .eq('id', categoryToDelete.id);

            if (error) throw error;
            fetchCategories();
            onUpdate();
        } catch (error) {
            console.error('Error deleting category:', error);
            onError?.('Error al eliminar categoría');
        } finally {
            setCategoryToDelete(null);
        }
    };

    return (
        <>
            <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                    <div className="mb-6 flex items-center justify-between">
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Categorías</h2>
                            <p className="text-sm text-slate-500">Administrar categorías de insumos</p>
                        </div>
                        <button
                            onClick={onClose}
                            className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                            <X className="h-5 w-5 text-slate-500" />
                        </button>
                    </div>

                    <form onSubmit={handleAdd} className="mb-6 flex gap-2">
                        <input
                            type="text"
                            value={newCategory}
                            onChange={(e) => setNewCategory(e.target.value)}
                            placeholder="Nueva categoría..."
                            className="flex-1 rounded-lg border border-slate-200 p-2 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                            type="submit"
                            disabled={loading || !newCategory.trim()}
                            className="rounded-lg bg-primary px-4 py-2 text-white hover:bg-primary-dark disabled:opacity-50"
                        >
                            <Plus className="h-5 w-5" />
                        </button>
                    </form>

                    <div className="max-h-[300px] overflow-y-auto space-y-2">
                        {categories.length === 0 ? (
                            <p className="text-center text-sm text-slate-500 py-4">No hay categorías personalizadas.</p>
                        ) : (
                            categories.map((cat) => (
                                <div key={cat.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 bg-slate-50 dark:bg-slate-800/50 dark:border-slate-700">
                                    {editingId === cat.id ? (
                                        <form
                                            onSubmit={(e) => { e.preventDefault(); handleSaveEdit(); }}
                                            className="flex flex-1 items-center gap-2"
                                        >
                                            <input
                                                type="text"
                                                value={editingName}
                                                onChange={(e) => setEditingName(e.target.value)}
                                                className="flex-1 rounded-md border border-slate-200 px-2 py-1 text-sm focus:border-primary focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                                                autoFocus
                                            />
                                            <button
                                                type="submit"
                                                disabled={!editingName.trim()}
                                                className="rounded p-1 text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-50"
                                            >
                                                <Check className="h-4 w-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingId(null)}
                                                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                                            >
                                                <X className="h-4 w-4" />
                                            </button>
                                        </form>
                                    ) : (
                                        <>
                                            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{cat.name}</span>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    onClick={() => handleStartEdit(cat)}
                                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-primary dark:hover:bg-slate-700"
                                                >
                                                    <Pencil className="h-4 w-4" />
                                                </button>
                                                <button
                                                    onClick={() => setCategoryToDelete({ id: cat.id, name: cat.name })}
                                                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
            </ModalPortal>

            <ConfirmationModal
                isOpen={!!categoryToDelete}
                onClose={() => setCategoryToDelete(null)}
                onConfirm={confirmDelete}
                title="Eliminar Categoría"
                message={`¿Eliminar categoría "${categoryToDelete?.name}"? Si hay productos en ella, podrían quedar sin categoría.`}
                confirmText="Eliminar"
                isDangerous={true}
            />
        </>
    );
}
