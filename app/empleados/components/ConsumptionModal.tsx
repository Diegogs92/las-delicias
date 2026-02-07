import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import ModalPortal from '@/components/ModalPortal';

interface ConsumptionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    empleadoId: string;
    initialData?: { id: string; descripcion: string; monto: number } | null;
}

export default function ConsumptionModal({ isOpen, onClose, onSuccess, empleadoId, initialData }: ConsumptionModalProps) {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        descripcion: '',
        monto: '',
    });

    // Load initial data when modal opens
    useEffect(() => {
        if (isOpen && initialData) {
            setFormData({
                descripcion: initialData.descripcion,
                monto: String(initialData.monto)
            });
        } else if (isOpen) {
            setFormData({ descripcion: '', monto: '' });
        }
    }, [isOpen, initialData]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.descripcion || !formData.monto) return;

        setLoading(true);
        try {
            let error;

            if (initialData?.id) {
                // Update
                const { error: updateError } = await (supabase as any).from('empleados_consumos').update({
                    descripcion: formData.descripcion,
                    monto: parseFloat(formData.monto)
                }).eq('id', initialData.id);
                error = updateError;
            } else {
                // Insert
                // 1. Get active period
                const { data: periodData, error: periodError } = await (supabase as any)
                    .from('empleados_periodos')
                    .select('id')
                    .eq('abierto', true)
                    .single();

                if (periodError || !periodData) {
                    throw new Error('No hay un periodo de liquidación abierto.');
                }

                const { error: insertError } = await (supabase as any).from('empleados_consumos').insert([
                    {
                        empleado_id: empleadoId,
                        fecha: new Date().toISOString().split('T')[0],
                        descripcion: formData.descripcion,
                        monto: parseFloat(formData.monto),
                        periodo_id: periodData.id,
                    },
                ]);
                error = insertError;
            }

            if (error) throw error;

            showToast(initialData ? 'Consumo actualizado' : 'Consumo registrado', 'success');
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error('Error process consumption:', error);
            showToast(error.message || 'Error al procesar consumo', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800 relative z-[10000]">
                    <div className="mb-6 flex items-center justify-between">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                            {initialData ? 'Editar Consumo' : 'Registrar Consumo'}
                        </h2>
                        <button
                            onClick={onClose}
                            className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                        >
                            <X className="h-5 w-5 text-slate-500" />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                ¿Qué consume?
                            </label>
                            <input
                                type="text"
                                required
                                value={formData.descripcion}
                                onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
                                className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                placeholder="Ej. Gaseosa, Sandwich..."
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Precio
                            </label>
                            <div className="relative">
                                <span className="absolute left-3 top-2.5 text-slate-500">$</span>
                                <input
                                    type="number"
                                    required
                                    min="0"
                                    step="1"
                                    value={formData.monto}
                                    onChange={(e) => setFormData({ ...formData, monto: e.target.value })}
                                    className="w-full rounded-lg border border-slate-200 p-2.5 pl-7 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    placeholder="0"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={loading}
                                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
                            >
                                {loading ? 'Guardando...' : 'Guardar'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
}
