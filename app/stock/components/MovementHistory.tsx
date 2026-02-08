'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { X, ArrowUpRight, ArrowDownLeft, RefreshCcw } from 'lucide-react';
import type { StockMovement } from '@/types/stock';
import ModalPortal from '@/components/ModalPortal';

interface MovementHistoryProps {
    materialId: string;
    materialName: string;
    onClose: () => void;
}

export default function MovementHistory({ materialId, materialName, onClose }: MovementHistoryProps) {
    const [movements, setMovements] = useState<StockMovement[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchMovements = async () => {
            try {
                setLoading(true);
                const { data, error } = await (supabase as any)
                    .from('stock_movements')
                    .select('*')
                    .eq('material_id', materialId)
                    .order('created_at', { ascending: false });

                if (error) throw error;
                setMovements(data || []);
            } catch (error) {
                console.error('Error fetching movements:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchMovements();
    }, [materialId]);

    const getIcon = (type: string) => {
        switch (type) {
            case 'IN': return <ArrowDownLeft className="h-4 w-4 text-green-500" />;
            case 'OUT': return <ArrowUpRight className="h-4 w-4 text-red-500" />;
            default: return <RefreshCcw className="h-4 w-4 text-blue-500" />;
        }
    };

    const getLabel = (type: string) => {
        switch (type) {
            case 'IN': return 'Entrada';
            case 'OUT': return 'Salida';
            default: return 'Ajuste';
        }
    };

    return (
        <ModalPortal>
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900 max-h-[80vh] flex flex-col">
                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Historial de Movimientos</h2>
                        <p className="text-sm text-slate-500">{materialName}</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                        <X className="h-5 w-5 text-slate-500" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto">
                    {loading ? (
                        <div className="flex justify-center p-8">
                            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
                        </div>
                    ) : movements.length === 0 ? (
                        <div className="py-12 text-center text-slate-500">
                            No hay movimientos registrados
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {movements.map((movement) => (
                                <div key={movement.id} className="flex items-start justify-between rounded-lg border border-slate-100 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                                    <div className="flex gap-3">
                                        <div className="mt-1 rounded-full bg-slate-100 p-2 dark:bg-slate-700">
                                            {getIcon(movement.type)}
                                        </div>
                                        <div>
                                            <p className="font-medium text-slate-900 dark:text-white">
                                                {getLabel(movement.type)}
                                                <span className="ml-2 font-bold">
                                                    {movement.type === 'OUT' ? '-' : '+'}{movement.quantity}
                                                </span>
                                            </p>
                                            <p className="text-sm text-slate-500">
                                                {format(new Date(movement.created_at), "d 'de' MMMM, HH:mm", { locale: es })}
                                            </p>
                                            {movement.reason && (
                                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                                    Motivo: {movement.reason}
                                                </p>
                                            )}
                                            {movement.user_id && (
                                                <p className="text-xs text-slate-400 mt-1">
                                                    Por: {movement.user_id}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
        </ModalPortal>
    );
}
