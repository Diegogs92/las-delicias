'use client';

import { useState, useEffect } from 'react';
import { Plus, Search, Pencil, Trash2, AlertTriangle, Save, X, History, ArrowRightLeft, Settings, Package } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import type { RawMaterial, NewRawMaterial } from '@/types/stock';
import StockAdjustment from './components/StockAdjustment';
import MovementHistory from './components/MovementHistory';
import CategoryManager from './components/CategoryManager';
import StockDashboard from './components/StockDashboard';
import SuppliersManager from './components/SuppliersManager';
import PurchaseOrdersManager from './components/PurchaseOrdersManager';
import ConfirmationModal from '@/components/ConfirmationModal';
import ModalPortal from '@/components/ModalPortal';

export default function StockPage() {
    const { isDeveloper } = useAuth();
    const { showToast, ToastContainer } = useToast();
    const [materials, setMaterials] = useState<RawMaterial[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string>('');
    const [activeSection, setActiveSection] = useState<'inventory' | 'orders' | 'suppliers'>('inventory');

    // Modals
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
    const [editingMaterial, setEditingMaterial] = useState<RawMaterial | null>(null);
    const [adjustingMaterial, setAdjustingMaterial] = useState<RawMaterial | null>(null);
    const [viewingHistory, setViewingHistory] = useState<RawMaterial | null>(null);
    const [materialToDelete, setMaterialToDelete] = useState<RawMaterial | null>(null);
    const [saving, setSaving] = useState(false);

    // Form state
    const [formData, setFormData] = useState<NewRawMaterial>({
        name: '',
        quantity: 0,
        unit: 'kg',
        min_stock: 0,
        cost: 0,
        category: 'General'
    });

    useEffect(() => {
        fetchMaterials();
        fetchCategories();
    }, []);

    const fetchMaterials = async () => {
        try {
            setLoading(true);
            const { data, error } = await (supabase as any)
                .from('raw_materials')
                .select('*')
                .order('name');

            if (error) throw error;
            setMaterials(data || []);
        } catch (error) {
            console.error('Error fetching materials:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchCategories = async () => {
        try {
            const { data, error } = await (supabase as any)
                .from('raw_material_categories')
                .select('name')
                .order('name');

            if (error) throw error;
            setCategories((data || []).map((c: any) => c.name));
        } catch (error) {
            console.error('Error fetching categories:', error);
            setCategories([]);
        }
    };

    const handleOpenModal = (material?: RawMaterial) => {
        if (material) {
            setEditingMaterial(material);
            setFormData({
                name: material.name,
                quantity: material.quantity,
                unit: material.unit,
                min_stock: material.min_stock,
                cost: material.cost,
                category: material.category || 'General'
            });
        } else {
            setEditingMaterial(null);
            setFormData({
                name: '',
                quantity: 0,
                unit: 'kg',
                min_stock: 0,
                cost: 0,
                category: 'General'
            });
        }
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setEditingMaterial(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            if (editingMaterial) {
                const { error } = await (supabase as any)
                    .from('raw_materials')
                    .update(formData)
                    .eq('id', editingMaterial.id);
                if (error) throw error;
            } else {
                const { error } = await (supabase as any)
                    .from('raw_materials')
                    .insert([formData]);
                if (error) throw error;
            }
            handleCloseModal();
            fetchMaterials();
            showToast(editingMaterial ? 'Material actualizado' : 'Material creado', 'success');
        } catch (error) {
            console.error('Error saving material:', error);
            showToast('Error al guardar el material', 'error');
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async () => {
        if (!materialToDelete) return;

        try {
            const { error } = await (supabase as any)
                .from('raw_materials')
                .delete()
                .eq('id', materialToDelete.id);

            if (error) throw error;
            fetchMaterials();
            showToast('Material eliminado', 'success');
        } catch (error) {
            console.error('Error deleting material:', error);
            showToast('Error al eliminar el material', 'error');
        } finally {
            setMaterialToDelete(null);
        }
    };

    const filteredMaterials = materials.filter(m => {
        const matchesSearch = m.name.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = selectedCategory ? m.category === selectedCategory : true;
        return matchesSearch && matchesCategory;
    });

    if (!isDeveloper) {
        return (
            <div className="flex h-[50vh] items-center justify-center">
                <p className="text-lg text-slate-500">Acceso restringido.</p>
            </div>
        );
    }

    return (
        <div className="max-w-screen-2xl mx-auto space-y-6">
            <ToastContainer />

            {/* Header */}
            <header>
                <div className="flex items-center gap-2 text-primary mb-2">
                    <Package className="h-6 w-6" />
                    <p className="font-bold uppercase tracking-widest text-primary/80 text-xs">Inventario</p>
                </div>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Stock de Materia Prima</h1>
                        <p className="text-slate-500 dark:text-slate-400 mt-1">Gestión simplificada de insumos.</p>
                    </div>                    {activeSection === 'inventory' && (
                        <div className="flex gap-2">
                            <button
                                onClick={() => setIsCategoryManagerOpen(true)}
                                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                                <Settings className="h-4 w-4" />
                                Categor�as
                            </button>
                            <button
                                onClick={() => handleOpenModal()}
                                className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-semibold text-sm shadow-lg shadow-primary/20 hover:bg-primary-dark transition-all hover:scale-105 active:scale-95"
                            >
                                <Plus className="h-4 w-4" />
                                Nuevo Material
                            </button>
                        </div>
                    )}
                </div>
            </header>

            {/* Dashboard */}
            <StockDashboard materials={materials} />

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                    onClick={() => setActiveSection('inventory')}
                    className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition ${activeSection === 'inventory'
                        ? 'border-primary bg-primary text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                >
                    Inventario
                </button>
                <button
                    onClick={() => setActiveSection('orders')}
                    className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition ${activeSection === 'orders'
                        ? 'border-primary bg-primary text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                >
                    Órdenes de compra
                </button>
                <button
                    onClick={() => setActiveSection('suppliers')}
                    className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition ${activeSection === 'suppliers'
                        ? 'border-primary bg-primary text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                >
                    Proveedores
                </button>
            </div>

            {activeSection === 'inventory' && (
            <>
            {/* Search & Filters */}
            <div className="flex flex-col gap-4 sm:flex-row">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Buscar material..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm focus:border-primary focus:ring-1 focus:ring-primary dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0">
                    <button
                        onClick={() => setSelectedCategory('')}
                        className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition ${!selectedCategory
                            ? 'border-primary bg-primary/10 text-primary dark:bg-primary/20'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                    >
                        Todos
                    </button>
                    {categories.map(cat => (
                        <button
                            key={cat}
                            onClick={() => setSelectedCategory(cat)}
                            className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition ${selectedCategory === cat
                                ? 'border-primary bg-primary/10 text-primary dark:bg-primary/20'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            {/* Table */}
            {loading ? (
                <div className="flex justify-center p-8">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
                </div>
            ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                            <tr>
                                <th className="px-6 py-4 font-medium">Nombre</th>
                                <th className="px-6 py-4 font-medium">Categoría</th>
                                <th className="px-6 py-4 font-medium">Cantidad</th>
                                <th className="px-6 py-4 font-medium">Costo</th>
                                <th className="px-6 py-4 font-medium">Estado</th>
                                <th className="px-6 py-4 text-right font-medium">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredMaterials.map((material) => (
                                <tr key={material.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <td className="px-6 py-4 font-medium text-slate-900 dark:text-white">
                                        {material.name}
                                    </td>
                                    <td className="px-6 py-4 text-slate-600 dark:text-slate-400">
                                        <span className="inline-flex rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                            {material.category || 'General'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-slate-600 dark:text-slate-300">
                                        <div className="flex items-center gap-2">
                                            <span className="font-semibold">{material.quantity}</span>
                                            <span className="text-xs text-slate-500">{material.unit}</span>
                                            <button
                                                onClick={() => setAdjustingMaterial(material)}
                                                title="Ajustar Stock"
                                                className="ml-1 rounded p-1 text-primary hover:bg-primary/10"
                                            >
                                                <ArrowRightLeft className="h-3 w-3" />
                                            </button>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 font-semibold text-slate-600 dark:text-slate-300">
                                        {formatCurrency(material.cost)}
                                    </td>
                                    <td className="px-6 py-4">
                                        {material.quantity <= material.min_stock && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                                                <AlertTriangle className="h-3 w-3" />
                                                Bajo Stock
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex justify-end gap-2">
                                            <button
                                                onClick={() => setViewingHistory(material)}
                                                title="Ver Historial"
                                                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-700"
                                            >
                                                <History className="h-4 w-4" />
                                            </button>
                                            <button
                                                onClick={() => handleOpenModal(material)}
                                                title="Editar"
                                                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-primary dark:text-slate-400 dark:hover:bg-slate-700"
                                            >
                                                <Pencil className="h-4 w-4" />
                                            </button>
                                            <button
                                                onClick={() => setMaterialToDelete(material)}
                                                title="Eliminar"
                                                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-500 dark:text-slate-400 dark:hover:bg-slate-700"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredMaterials.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                                        No se encontraron materiales
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}
            </>
            )}

            {activeSection === 'orders' && (
                <PurchaseOrdersManager
                    materials={materials}
                    onStockUpdated={fetchMaterials}
                    onError={(msg) => showToast(msg, 'error')}
                />
            )}

            {activeSection === 'suppliers' && (
                <SuppliersManager onError={(msg) => showToast(msg, 'error')} />
            )}

            {/* Edit/Create Modal */}
            {isModalOpen && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                            <div className="mb-6 flex items-center justify-between">
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                    {editingMaterial ? 'Editar Material' : 'Nuevo Material'}
                                </h2>
                                <button
                                    onClick={handleCloseModal}
                                    className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                                >
                                    <X className="h-5 w-5 text-slate-500" />
                                </button>
                            </div>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Nombre
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        placeholder="Ej. Harina 000"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Categoría
                                    </label>
                                    <select
                                        value={formData.category || 'General'}
                                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    >
                                        {categories.map(cat => (
                                            <option key={cat} value={cat}>{cat}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Cantidad Inicial
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            required
                                            value={formData.quantity}
                                            onChange={(e) => setFormData({ ...formData, quantity: parseFloat(e.target.value) })}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                            placeholder="0"
                                            disabled={!!editingMaterial}
                                        />
                                        {editingMaterial && <p className="text-xs text-slate-500 mt-1">Usa el botón de ajuste para cambiar stock</p>}
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Unidad
                                        </label>
                                        <select
                                            value={formData.unit}
                                            onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        >
                                            <option value="kg">kg</option>
                                            <option value="g">g</option>
                                            <option value="l">l</option>
                                            <option value="ml">ml</option>
                                            <option value="unidades">unidades</option>
                                            <option value="paquetes">paquetes</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Stock Mínimo
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            required
                                            value={formData.min_stock}
                                            onChange={(e) => setFormData({ ...formData, min_stock: parseFloat(e.target.value) })}
                                            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                            placeholder="0"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                            Costo Unitario
                                        </label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                required
                                                value={formData.cost}
                                                onChange={(e) => setFormData({ ...formData, cost: parseFloat(e.target.value) })}
                                                className="w-full rounded-lg border border-slate-200 py-2.5 pl-7 pr-3 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                                placeholder="0"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-4 flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={handleCloseModal}
                                        className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:opacity-50"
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

            {/* Category Manager Modal */}
            {isCategoryManagerOpen && (
                <CategoryManager
                    onClose={() => setIsCategoryManagerOpen(false)}
                    onUpdate={fetchCategories}
                    onError={(msg) => showToast(msg, 'error')}
                />
            )}

            {/* Adjust Modal */}
            {adjustingMaterial && (
                <StockAdjustment
                    material={adjustingMaterial}
                    onClose={() => setAdjustingMaterial(null)}
                    onSuccess={() => {
                        fetchMaterials();
                        showToast('Stock ajustado', 'success');
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                />
            )}

            {/* History Modal */}
            {viewingHistory && (
                <MovementHistory
                    materialId={viewingHistory.id}
                    materialName={viewingHistory.name}
                    onClose={() => setViewingHistory(null)}
                />
            )}

            {/* Delete Confirmation */}
            <ConfirmationModal
                isOpen={!!materialToDelete}
                onClose={() => setMaterialToDelete(null)}
                onConfirm={confirmDelete}
                title="Eliminar Material"
                message={`¿Estás seguro de eliminar "${materialToDelete?.name}"? Esta acción no se puede deshacer.`}
                confirmText="Eliminar"
                isDangerous={true}
            />
        </div>
    );
}

