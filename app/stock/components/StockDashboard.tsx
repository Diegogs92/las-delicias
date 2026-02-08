'use client';

import { useMemo, useState } from 'react';
import { DollarSign, Package, AlertTriangle, Layers, X } from 'lucide-react';
import type { RawMaterial } from '@/types/stock';
import { DashboardKpi } from '@/components/DashboardKpi';
import { formatCurrency } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

type ModalType = 'valor' | 'items' | 'bajo' | null;

interface StockDashboardProps {
    materials: RawMaterial[];
}

export default function StockDashboard({ materials }: StockDashboardProps) {
    const [activeModal, setActiveModal] = useState<ModalType>(null);

    const stats = useMemo(() => {
        const totalItems = materials.length;
        const totalValue = materials.reduce((acc, curr) => acc + (curr.quantity * curr.cost), 0);
        const lowStockItems = materials.filter(m => m.quantity <= m.min_stock);
        const lowStockCount = lowStockItems.length;

        // Group by category
        const byCategory: Record<string, { count: number; value: number; items: RawMaterial[] }> = {};
        materials.forEach(m => {
            const cat = m.category || 'Sin Categoría';
            if (!byCategory[cat]) byCategory[cat] = { count: 0, value: 0, items: [] };
            byCategory[cat].count++;
            byCategory[cat].value += m.quantity * m.cost;
            byCategory[cat].items.push(m);
        });

        const categoriesCount = Object.keys(byCategory).length;

        const valueByCategory = Object.entries(byCategory)
            .map(([name, data]) => ({ name, value: data.value, count: data.count }))
            .sort((a, b) => b.value - a.value);

        const maxVal = Math.max(...valueByCategory.map(c => c.value), 1);

        return { totalItems, totalValue, lowStockCount, lowStockItems, categoriesCount, valueByCategory, maxVal };
    }, [materials]);

    return (
        <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <DashboardKpi
                    label="Valor Total"
                    value={formatCurrency(stats.totalValue)}
                    meta={`${stats.totalItems} materiales en stock`}
                    icon={DollarSign}
                    accent="emerald"
                    onClick={() => setActiveModal('valor')}
                />
                <DashboardKpi
                    label="Total Items"
                    value={String(stats.totalItems)}
                    meta={`${stats.categoriesCount} categorías`}
                    icon={Package}
                    onClick={() => setActiveModal('items')}
                />
                <DashboardKpi
                    label="Stock Bajo"
                    value={String(stats.lowStockCount)}
                    meta={stats.lowStockCount > 0 ? 'Materiales bajo mínimo' : 'Todo en orden'}
                    icon={AlertTriangle}
                    accent="amber"
                    onClick={() => setActiveModal('bajo')}
                />
                <DashboardKpi
                    label="Categorías"
                    value={String(stats.categoriesCount)}
                    meta="Grupos de materiales"
                    icon={Layers}
                />
            </div>

            {/* Detail Modals */}
            {activeModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setActiveModal(null)}>
                        <div className="w-full max-w-2xl max-h-[80vh] rounded-2xl bg-white shadow-xl dark:bg-slate-900 flex flex-col" onClick={(e) => e.stopPropagation()}>
                            {/* Modal Header */}
                            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                    {activeModal === 'valor' && 'Valor por Categoría'}
                                    {activeModal === 'items' && 'Items por Categoría'}
                                    {activeModal === 'bajo' && 'Stock Bajo Mínimo'}
                                </h2>
                                <button onClick={() => setActiveModal(null)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
                                    <X className="h-5 w-5 text-slate-500" />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="flex-1 overflow-y-auto p-6">
                                {activeModal === 'valor' && (
                                    stats.valueByCategory.length === 0 ? (
                                        <p className="text-center text-sm text-slate-500 py-8">No hay datos disponibles.</p>
                                    ) : (
                                        <div className="space-y-4">
                                            {stats.valueByCategory.map(({ name, value }) => (
                                                <div key={name}>
                                                    <div className="mb-1.5 flex justify-between text-sm">
                                                        <span className="font-medium text-slate-700 dark:text-slate-300">{name}</span>
                                                        <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(value)}</span>
                                                    </div>
                                                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                        <div
                                                            className="h-full rounded-full bg-primary transition-all duration-500"
                                                            style={{ width: `${(value / stats.maxVal) * 100}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                                                <span className="text-sm text-slate-500">{stats.valueByCategory.length} categorías</span>
                                                <span className="text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(stats.totalValue)}</span>
                                            </div>
                                        </div>
                                    )
                                )}

                                {activeModal === 'items' && (
                                    stats.valueByCategory.length === 0 ? (
                                        <p className="text-center text-sm text-slate-500 py-8">No hay datos disponibles.</p>
                                    ) : (
                                        <table className="w-full text-left">
                                            <thead>
                                                <tr className="border-b border-slate-100 dark:border-slate-800">
                                                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Categoría</th>
                                                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center">Items</th>
                                                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Valor</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                                                {stats.valueByCategory.map(({ name, count, value }) => (
                                                    <tr key={name}>
                                                        <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">{name}</td>
                                                        <td className="py-3 text-sm text-slate-500 text-center">{count}</td>
                                                        <td className="py-3 text-sm font-semibold text-slate-900 dark:text-white text-right">{formatCurrency(value)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )
                                )}

                                {activeModal === 'bajo' && (
                                    stats.lowStockItems.length === 0 ? (
                                        <p className="text-center text-sm text-slate-500 py-8">No hay materiales bajo stock mínimo.</p>
                                    ) : (
                                        <table className="w-full text-left">
                                            <thead>
                                                <tr className="border-b border-slate-100 dark:border-slate-800">
                                                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Material</th>
                                                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center">Actual</th>
                                                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center">Mínimo</th>
                                                    <th className="pb-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Faltante</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                                                {stats.lowStockItems.map((m) => (
                                                    <tr key={m.id}>
                                                        <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">{m.name}</td>
                                                        <td className="py-3 text-sm text-slate-500 text-center">
                                                            <span className="text-amber-600 font-semibold">{m.quantity}</span> {m.unit}
                                                        </td>
                                                        <td className="py-3 text-sm text-slate-500 text-center">{m.min_stock} {m.unit}</td>
                                                        <td className="py-3 text-sm font-semibold text-right">
                                                            <span className="inline-flex items-center rounded-md bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                                                                -{(m.min_stock - m.quantity).toFixed(1)} {m.unit}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )
                                )}
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </>
    );
}
