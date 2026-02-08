'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { X, Save, Trash2, Plus } from 'lucide-react';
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
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{cat.name}</span>
                                    <button
                                        onClick={() => setCategoryToDelete({ id: cat.id, name: cat.name })}
                                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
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
