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
    const [tipo, setTipo] = useState('falta_sin_aviso');
    const [conCertificado, setConCertificado] = useState(false);
    const [file, setFile] = useState<File | null>(null);

    useEffect(() => {
        if (isOpen && initialData) {
            setTipo(initialData.tipo === 'falta_con_cert' ? 'falta_sin_aviso' : initialData.tipo); // Reset if cert
            if (initialData.tipo === 'falta_con_cert') {
                setConCertificado(true);
            } else {
                setConCertificado(false);
                setTipo(initialData.tipo);
            }
            setFile(null);
        } else if (isOpen) {
            setTipo('falta_sin_aviso');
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

            if (conCertificado && file) {
                const fileExt = file.name.split('.').pop();
                const filePath = `certificados/${empleadoId}_${Date.now()}.${fileExt}`;
                const { error: uploadError } = await supabase.storage
                    .from('empleados-documentos')
                    .upload(filePath, file);

                if (uploadError) throw uploadError;

                const { data } = supabase.storage.from('empleados-documentos').getPublicUrl(filePath);
                certificadoUrl = data.publicUrl;
            }

            let error;

            const payload: any = {
                tipo: conCertificado ? 'falta_con_cert' : tipo,
                certificado_url: certificadoUrl,
            };

            if (initialData?.id) {
                const { error: updateError } = await (supabase as any).from('empleados_planilla_dias').update(payload).eq('id', initialData.id);
                error = updateError;
            } else {
                payload.empleado_id = empleadoId;
                payload.fecha = new Date().toISOString().split('T')[0];
                payload.trabajado = false;
                payload.periodo_id = null;

                const { error: insertError } = await (supabase as any).from('empleados_planilla_dias').insert([payload]);
                error = insertError;
            }

            if (error) throw error;

            showToast(initialData ? 'Falta actualizada' : 'Falta registrada', 'success');
            onSuccess();
            onClose();
        } catch (error) {
            console.error('Error processing absence:', error);
            showToast('Error al procesar falta', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ModalPortal>
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800">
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
                            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                Tipo de Falta
                            </label>
                            <select
                                value={tipo}
                                onChange={(e) => setTipo(e.target.value)}
                                disabled={conCertificado}
                                className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                                <option value="falta_sin_aviso">Falta sin aviso</option>
                                <option value="falta_con_aviso">Falta con aviso</option>
                                <option value="enfermedad">Enfermedad</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="certificado"
                                checked={conCertificado}
                                onChange={(e) => setConCertificado(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                            />
                            <label htmlFor="certificado" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                Presenta Certificado
                            </label>
                        </div>

                        {conCertificado && (
                            <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center dark:border-slate-600">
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
                                    <Upload className="h-8 w-8" />
                                    {file ? file.name : 'Subir certificado'}
                                </label>
                            </div>
                        )}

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
