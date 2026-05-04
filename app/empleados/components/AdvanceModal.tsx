import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { getOrCreateOpenPeriodo, getPeriodoByRange } from '@/lib/empleadosPeriodos';
import ModalPortal from '@/components/ModalPortal';

interface AdvanceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    empleadoId: string;
    initialData?: { id: string; monto: number; mes?: number; anio?: number; fecha?: string } | null;
    defaultFecha?: string;
    periodoFecha?: { inicio: string; fin: string };
}

export default function AdvanceModal({ isOpen, onClose, onSuccess, empleadoId, initialData, defaultFecha, periodoFecha }: AdvanceModalProps) {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    const [monto, setMonto] = useState('');
    const [fecha, setFecha] = useState('');

    useEffect(() => {
        const today = new Date().toISOString().split('T')[0];
        if (isOpen && initialData) {
            setMonto(String(initialData.monto));
            setFecha(initialData.fecha || today);
        } else if (isOpen) {
            setMonto('');
            setFecha(defaultFecha || today);
        }
    }, [isOpen, initialData, defaultFecha]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!monto) return;

        setLoading(true);
        try {
            let error;

            if (initialData?.id) {
                const { error: updateError } = await (supabase as any)
                    .from('empleados_vales')
                    .update({ monto: parseFloat(monto), fecha })
                    .eq('id', initialData.id);
                error = updateError;
            } else {
                const periodData = periodoFecha
                    ? await getPeriodoByRange(periodoFecha.inicio, periodoFecha.fin)
                    : await getOrCreateOpenPeriodo();
                const parsedDate = new Date(`${fecha}T00:00:00`);
                const mes = parsedDate.getMonth() + 1;
                const anio = parsedDate.getFullYear();

                const { error: insertError } = await (supabase as any)
                    .from('empleados_vales')
                    .insert([
                        {
                            empleado_id: empleadoId,
                            fecha,
                            monto: parseFloat(monto),
                            tipo: 'Adelanto',
                            periodo_id: periodData.id,
                            descripcion: `Adelanto ${mes}/${anio}`,
                        },
                    ]);
                error = insertError;
            }

            if (error) throw error;

            showToast(initialData ? 'Adelanto actualizado' : 'Adelanto registrado', 'success');
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error('Error processing advance:', error);
            showToast(error.message || 'Error al procesar adelanto', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-slate-900">
                    <div className="mb-6 flex items-center justify-between">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                            {initialData ? 'Editar Adelanto' : 'Registrar Adelanto'}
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
                                Fecha
                            </label>
                            <input
                                type="date"
                                required
                                value={fecha}
                                onChange={(e) => setFecha(e.target.value)}
                                className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Monto del Adelanto
                            </label>
                            <div className="relative">
                                <span className="absolute left-3 top-2.5 text-slate-500">$</span>
                                <input
                                    type="number"
                                    required
                                    min="0"
                                    step="1"
                                    value={monto}
                                    onChange={(e) => setMonto(e.target.value)}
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
