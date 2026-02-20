import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { getOrCreateOpenPeriodo } from '@/lib/empleadosPeriodos';
import ModalPortal from '@/components/ModalPortal';

interface LateArrivalModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    empleadoId: string;
    initialData?: { id: string; observaciones?: string; fecha?: string } | null;
}

export default function LateArrivalModal({ isOpen, onClose, onSuccess, empleadoId, initialData }: LateArrivalModalProps) {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    const [observaciones, setObservaciones] = useState('');
    const [fecha, setFecha] = useState('');

    useEffect(() => {
        const today = new Date().toISOString().split('T')[0];
        if (isOpen && initialData) {
            setObservaciones(initialData.observaciones || '');
            setFecha(initialData.fecha || today);
        } else if (isOpen) {
            setObservaciones('');
            setFecha(today);
        }
    }, [isOpen, initialData]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            let error;

            if (initialData?.id) {
                const { error: updateError } = await (supabase as any)
                    .from('empleados_planilla_dias')
                    .update({ observaciones: observaciones || null, fecha })
                    .eq('id', initialData.id);
                error = updateError;
            } else {
                const periodData = await getOrCreateOpenPeriodo();

                const { error: insertError } = await (supabase as any)
                    .from('empleados_planilla_dias')
                    .insert([{
                        empleado_id: empleadoId,
                        fecha,
                        tipo: 'llegada_tarde',
                        trabajado: true,
                        observaciones: observaciones || null,
                        periodo_id: periodData.id,
                    }]);
                error = insertError;
            }

            if (error) throw error;

            showToast(initialData ? 'Llegada tarde actualizada' : 'Llegada tarde registrada', 'success');
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error('Error processing late arrival:', error);
            showToast(error.message || 'Error al procesar llegada tarde', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                    <div className="mb-6 flex items-center justify-between">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                            {initialData ? 'Editar Llegada Tarde' : 'Registrar Llegada Tarde'}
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
                                Observaciones (opcional)
                            </label>
                            <textarea
                                value={observaciones}
                                onChange={(e) => setObservaciones(e.target.value)}
                                className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                rows={3}
                                placeholder="Ej: Llegó 30 minutos tarde..."
                            />
                        </div>

                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-700">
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
                                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50 shadow-sm"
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
