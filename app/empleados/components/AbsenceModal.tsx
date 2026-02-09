import { useState, useEffect } from 'react';
import { X, Upload } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import ModalPortal from '@/components/ModalPortal';

interface AbsenceModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    empleadoId: string;
    initialData?: { id: string; tipo: string; certificado_url?: string } | null;
}

export default function AbsenceModal({ isOpen, onClose, onSuccess, empleadoId, initialData }: AbsenceModalProps) {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);

    const [conCertificado, setConCertificado] = useState(false);
    const [file, setFile] = useState<File | null>(null);

    useEffect(() => {
        if (isOpen && initialData) {
            // Map existing DB types to UI state
            if (initialData.tipo === 'falta_con_cert') {
                setConCertificado(true);
            } else {
                setConCertificado(false);
            }
            setFile(null);
        } else if (isOpen) {
            setConCertificado(false);
            setFile(null);
        }
    }, [isOpen, initialData]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            let certificadoUrl = initialData?.certificado_url || null;
            let uploadFailed = false;

            if (conCertificado && file) {
                try {
                    const fileExt = file.name.split('.').pop();
                    const filePath = `certificados/${empleadoId}_${Date.now()}.${fileExt}`;

                    // Timeout to prevent hanging if storage policies aren't configured
                    const uploadPromise = supabase.storage
                        .from('empleados-documentos')
                        .upload(filePath, file);

                    const timeoutPromise = new Promise<never>((_, reject) =>
                        setTimeout(() => reject(new Error('Upload timeout')), 15000)
                    );

                    const { error: uploadError } = await Promise.race([uploadPromise, timeoutPromise]);

                    if (uploadError) throw uploadError;

                    const { data } = supabase.storage.from('empleados-documentos').getPublicUrl(filePath);
                    certificadoUrl = data.publicUrl;
                } catch (uploadErr: any) {
                    console.error('Error uploading certificate:', uploadErr);
                    uploadFailed = true;
                }
            }

            let error;

            // Simplified logic: either 'falta_con_cert' or 'falta_sin_aviso'
            const finalType = conCertificado ? 'falta_con_cert' : 'falta_sin_aviso';

            const payload: any = {
                tipo: finalType,
                certificado_url: certificadoUrl,
            };

            if (initialData?.id) {
                const { error: updateError } = await (supabase as any).from('empleados_planilla_dias').update(payload).eq('id', initialData.id);
                error = updateError;
            } else {
                // 1. Get active period
                const { data: periodData, error: periodError } = await (supabase as any)
                    .from('empleados_periodos')
                    .select('id')
                    .eq('abierto', true)
                    .single();

                if (periodError || !periodData) {
                    throw new Error('No hay un periodo de liquidación abierto.');
                }

                payload.empleado_id = empleadoId;
                payload.fecha = new Date().toISOString().split('T')[0];
                payload.trabajado = false;
                payload.periodo_id = periodData.id;

                const { error: insertError } = await (supabase as any).from('empleados_planilla_dias').insert([payload]);
                error = insertError;
            }

            if (error) throw error;

            if (uploadFailed) {
                showToast('Falta guardada, pero no se pudo subir el archivo', 'error');
            } else {
                showToast(initialData ? 'Falta actualizada' : 'Falta registrada', 'success');
            }
            onSuccess();
            onClose();
        } catch (error: any) {
            console.error('Error processing absence:', error);
            showToast(error.message || 'Error al procesar falta', 'error');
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
                            {initialData ? 'Editar Falta' : 'Registrar Falta'}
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
                            <label className="mb-3 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Tipo de Falta
                            </label>

                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => setConCertificado(false)}
                                    className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition-all ${!conCertificado
                                        ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 dark:text-slate-300'
                                        }`}
                                >
                                    Sin Certificado
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setConCertificado(true)}
                                    className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition-all ${conCertificado
                                        ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 dark:text-slate-300'
                                        }`}
                                >
                                    Con Certificado
                                </button>
                            </div>
                        </div>

                        {conCertificado && (
                            <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center dark:border-slate-600 animate-in fade-in zoom-in-95 duration-200">
                                <input
                                    type="file"
                                    id="file-upload"
                                    accept="image/*,.pdf"
                                    className="hidden"
                                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                                />
                                <label
                                    htmlFor="file-upload"
                                    className="cursor-pointer flex flex-col items-center gap-2 text-sm text-slate-500 hover:text-primary dark:text-slate-400"
                                >
                                    <div className="rounded-full bg-slate-100 p-3 dark:bg-slate-800">
                                        <Upload className="h-6 w-6 text-slate-500" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="font-semibold text-primary">Clic para subir</span>
                                        <span className="text-xs">Imagen o PDF (max 5MB)</span>
                                    </div>
                                    {file && <span className="mt-2 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md">{file.name}</span>}
                                </label>
                            </div>
                        )}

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
                                {loading ? 'Guardando...' : 'Guardar Falta'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </ModalPortal>
    );
}
