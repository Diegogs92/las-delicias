'use client';

import { useMemo } from 'react';
import type { RawMaterial } from '@/types/stock';
import { DollarSign, Package, AlertTriangle, TrendingUp } from 'lucide-react';

interface StockDashboardProps {
    materials: RawMaterial[];
}

export default function StockDashboard({ materials }: StockDashboardProps) {
    const stats = useMemo(() => {
        const totalItems = materials.length;
        const totalValue = materials.reduce((acc, curr) => acc + (curr.quantity * curr.cost), 0);
        const lowStockCount = materials.filter(m => m.quantity <= m.min_stock).length;

        // Group item count by category
        const itemsByCategory: Record<string, number> = {};
        materials.forEach(m => {
            const cat = m.category || 'Sin Categoría';
            itemsByCategory[cat] = (itemsByCategory[cat] || 0) + 1;
        });

        // Group value by category (Top 5)
        const valueByCategory: Record<string, number> = {};
        materials.forEach(m => {
            const cat = m.category || 'Sin Categoría';
            valueByCategory[cat] = (valueByCategory[cat] || 0) + (m.quantity * m.cost);
        });

        const topCategoriesValue = Object.entries(valueByCategory)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5);

        const maxVal = Math.max(...Object.values(valueByCategory), 1); // Avoid division by zero

        return { totalItems, totalValue, lowStockCount, topCategoriesValue, maxVal };
    }, [materials]);

    return (
        <div className="mb-8 space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="rounded-full bg-blue-100 p-2 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
                            <DollarSign className="h-6 w-6" />
                        </div>
                        <div>
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Valor Total</p>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                                ${stats.totalValue.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                            </h3>
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="rounded-full bg-purple-100 p-2 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400">
                            <Package className="h-6 w-6" />
                        </div>
                        <div>
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Total Items</p>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{stats.totalItems}</h3>
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="rounded-full bg-amber-100 p-2 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                            <AlertTriangle className="h-6 w-6" />
                        </div>
                        <div>
                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Stock Bajo</p>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{stats.lowStockCount}</h3>
                        </div>
                    </div>
                </div>
            </div>

            {/* Simple Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Valor por Categoría (Top 5)</h3>
                    <TrendingUp className="h-5 w-5 text-slate-400" />
                </div>

                <div className="space-y-4">
                    {stats.topCategoriesValue.map(([cat, val]) => (
                        <div key={cat}>
                            <div className="mb-1 flex justify-between text-sm">
                                <span className="font-medium text-slate-700 dark:text-slate-300">{cat}</span>
                                <span className="text-slate-500">${val.toLocaleString('es-AR', { maximumFractionDigits: 0 })}</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                                <div
                                    className="h-full rounded-full bg-primary transition-all duration-500"
                                    style={{ width: `${(val / stats.maxVal) * 100}%` }}
                                ></div>
                            </div>
                        </div>
                    ))}
                    {stats.topCategoriesValue.length === 0 && (
                        <p className="text-center text-sm text-slate-500">Sin datos suficientes</p>
                    )}
                </div>
            </div>
        </div>
    );
}
