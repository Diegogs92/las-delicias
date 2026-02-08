'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { X, Save, ArrowDownLeft, ArrowUpRight, RefreshCcw } from 'lucide-react';
import type { RawMaterial, MovementType } from '@/types/stock';
import { useAuth } from '@/contexts/AuthContext';
import ModalPortal from '@/components/ModalPortal';

interface StockAdjustmentProps {
    material: RawMaterial;
    onClose: () => void;
    onSuccess: () => void;
    onError?: (msg: string) => void;
}

export default function StockAdjustment({ material, onClose, onSuccess, onError }: StockAdjustmentProps) {
    const { userName } = useAuth();
    const [type, setType] = useState<MovementType>('IN');
    const [quantity, setQuantity] = useState<string>('');
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);

    // If type is ADJUSTMENT, we ask for the FINAL real quantity, 
    // and calculate the difference.
    // If type is IN/OUT, we ask for the amount to add/remove.

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const qty = parseFloat(quantity);
            let adjustmentQty = 0;
            let newTotal = 0;

            if (type === 'ADJUSTMENT') {
                adjustmentQty = qty - material.quantity;
                newTotal = qty;
            } else if (type === 'IN') {
                adjustmentQty = qty;
                newTotal = material.quantity + qty;
            } else if (type === 'OUT') {
                adjustmentQty = -qty; // Negative for storage
                newTotal = material.quantity - qty;
            }

            // 1. Create movement record
            const { error: moveError } = await (supabase as any)
                .from('stock_movements')
                .insert([{
                    material_id: material.id,
                    type,
                    quantity: Math.abs(adjustmentQty), // Store absolute value
                    reason: reason || (type === 'ADJUSTMENT' ? 'Ajuste manual' : type === 'IN' ? 'Compra/Ingreso' : 'Uso/Salida'),
                    user_id: userName
                }]);

            if (moveError) throw moveError;

            // 2. Update material quantity
            const { error: updateError } = await (supabase as any)
                .from('raw_materials')
                .update({ quantity: newTotal })
                .eq('id', material.id);

            if (updateError) throw updateError;

            onSuccess();
            onClose();
        } catch (error) {
            console.error('Error adjusting stock:', error);
            onError?.('Error al ajustar el stock');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ModalPortal>
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Ajustar Stock</h2>
                        <p className="text-sm text-slate-500">{material.name} (Actual: {material.quantity} {material.unit})</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                        <X className="h-5 w-5 text-slate-500" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid grid-cols-3 gap-2">
                        <button
                            type="button"
                            onClick={() => setType('IN')}
                            className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${type === 'IN'
                                    ? 'border-green-500 bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                        >
                            <ArrowDownLeft className="h-6 w-6" />
                            <span className="text-sm font-medium">Entrada</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setType('OUT')}
                            className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${type === 'OUT'
                                    ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                        >
                            <ArrowUpRight className="h-6 w-6" />
                            <span className="text-sm font-medium">Salida</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setType('ADJUSTMENT')}
                            className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${type === 'ADJUSTMENT'
                                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400'
                                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                        >
                            <RefreshCcw className="h-6 w-6" />
                            <span className="text-sm font-medium">Corrección</span>
                        </button>
                    </div>

                    <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            {type === 'ADJUSTMENT' ? 'Cantidad Real (Inventario)' : 'Cantidad a mover'}
                        </label>
                        <div className="relative">
                            <input
                                type="number"
                                step="0.01"
                                required
                                value={quantity}
                                onChange={(e) => setQuantity(e.target.value)}
                                className="w-full rounded-lg border border-slate-200 py-2.5 pl-4 pr-12 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                placeholder="0.00"
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">
                                {material.unit}
                            </span>
                        </div>
                        {type === 'ADJUSTMENT' && quantity && (
                            <p className="mt-1 text-xs text-slate-500">
                                Diferencia: {parseFloat(quantity) - material.quantity > 0 ? '+' : ''}{(parseFloat(quantity) - material.quantity).toFixed(2)}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            Motivo (Opcional)
                        </label>
                        <textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 p-2.5 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            rows={2}
                            placeholder={type === 'IN' ? 'Ej: Compra Coto' : type === 'OUT' ? 'Ej: Producción lunes' : 'Ej: Inventario mensual'}
                        />
                    </div>

                    <div className="pt-2 flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:opacity-50"
                        >
                            <Save className="h-4 w-4" />
                            {loading ? 'Guardando...' : 'Confirmar'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
        </ModalPortal>
    );
}
