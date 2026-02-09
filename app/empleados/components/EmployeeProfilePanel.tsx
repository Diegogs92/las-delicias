import { useEffect, useMemo, useState } from 'react';
import { X, Pizza, Wallet, AlertCircle, Clock, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { getInitials, formatNombreCompleto, formatDateDisplay } from '../utils';
import ConsumptionModal from './ConsumptionModal';
import AdvanceModal from './AdvanceModal';
import AbsenceModal from './AbsenceModal';
import ConfirmationModal from '@/components/ConfirmationModal';

interface EmployeeProfilePanelProps {
    empleado: any;
    onClose: () => void;
    onEdit?: (empleado: any) => void;
    onDelete?: (id: string) => void;
    onDataChange?: () => void;
}

export default function EmployeeProfilePanel({ empleado, onClose, onEdit, onDelete, onDataChange }: EmployeeProfilePanelProps) {
    const { showToast } = useToast();
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [typeFilter, setTypeFilter] = useState<'all' | 'consumo' | 'adelanto' | 'falta' | 'llegada_tarde'>('all');

    // Modals state
    const [showConsumption, setShowConsumption] = useState(false);
    const [showAdvance, setShowAdvance] = useState(false);


    const [showAbsence, setShowAbsence] = useState(false);
    const [showLateArrivalConfirm, setShowLateArrivalConfirm] = useState(false);

    // Confirmation Modal state
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<any>(null);

    const [editingItem, setEditingItem] = useState<any>(null);

    const handleDataSuccess = () => {
        fetchHistory();
        onDataChange?.();
    };

    const fetchHistory = async () => {
        setLoading(true);
        try {
            const { data: consumos } = await (supabase as any)
                .from('empleados_consumos')
                .select('*')
                .eq('empleado_id', empleado.id);

            const { data: vales } = await (supabase as any)
                .from('empleados_vales')
                .select('*')
                .eq('empleado_id', empleado.id);

            const { data: planillaDias } = await (supabase as any)
                .from('empleados_planilla_dias')
                .select('*')
                .eq('empleado_id', empleado.id);

            const faltas = (planillaDias || []).filter((d: any) => d.trabajado === false);
            const llegadasTarde = (planillaDias || []).filter((d: any) => d.tipo === 'llegada_tarde');

            const combined = [
                ...(consumos || []).map((c: any) => ({ ...c, type: 'consumo' })),
                ...(vales || []).map((v: any) => ({ ...v, type: 'adelanto' })),
                ...faltas.map((f: any) => ({ ...f, type: 'falta' })),
                ...llegadasTarde.map((lt: any) => ({ ...lt, type: 'llegada_tarde' })),
            ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

            setHistory(combined);
        } catch (error) {
            console.error('Error fetching history:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (empleado) fetchHistory();
    }, [empleado]);

    const handleDeleteClick = (item: any) => {
        setItemToDelete(item);
        setShowDeleteConfirm(true);
    };

    const handleConfirmDelete = async () => {
        if (!itemToDelete) return;

        let table = '';
        if (itemToDelete.type === 'consumo') table = 'empleados_consumos';
        else if (itemToDelete.type === 'adelanto') table = 'empleados_vales';
        else if (itemToDelete.type === 'falta' || itemToDelete.type === 'llegada_tarde') table = 'empleados_planilla_dias';

        if (!table) return;

        try {
            const { error } = await (supabase as any).from(table).delete().eq('id', itemToDelete.id);
            if (error) throw error;
            showToast('Registro eliminado', 'success');
            handleDataSuccess();
        } catch (error) {
            console.error(error);
            showToast('Error al eliminar', 'error');
        } finally {
            setShowDeleteConfirm(false);
            setItemToDelete(null);
        }
    };

    const handleEditItem = (item: any) => {
        setEditingItem(item);
        if (item.type === 'consumo') setShowConsumption(true);
        else if (item.type === 'adelanto') setShowAdvance(true);
        else if (item.type === 'falta') setShowAbsence(true);
    };

    const handleCloseModal = (setter: any) => {
        setter(false);
        setEditingItem(null);
    };

    const handleConfirmLateArrival = async () => {
        try {
            const { data: periodData, error: periodError } = await (supabase as any)
                .from('empleados_periodos')
                .select('id')
                .eq('abierto', true)
                .single();

            if (periodError || !periodData) {
                throw new Error('No hay un periodo de liquidación abierto.');
            }

            const { error } = await (supabase as any)
                .from('empleados_planilla_dias')
                .insert([{
                    empleado_id: empleado.id,
                    fecha: new Date().toISOString().split('T')[0],
                    tipo: 'llegada_tarde',
                    trabajado: true,
                    periodo_id: periodData.id,
                }]);

            if (error) throw error;
            showToast('Llegada tarde registrada', 'success');
            handleDataSuccess();
        } catch (error: any) {
            console.error('Error registering late arrival:', error);
            showToast(error.message || 'Error al registrar llegada tarde', 'error');
        }
    };

    const filteredHistory = useMemo(() => {
        return history.filter(item => {
            if (typeFilter !== 'all' && item.type !== typeFilter) return false;
            if (dateFrom && item.fecha < dateFrom) return false;
            if (dateTo && item.fecha > dateTo) return false;
            return true;
        });
    }, [history, dateFrom, dateTo, typeFilter]);

    const totalMercaderia = useMemo(() => {
        return filteredHistory.filter(i => i.type === 'consumo').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [filteredHistory]);

    const totalAdelantos = useMemo(() => {
        return filteredHistory.filter(i => i.type === 'adelanto').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [filteredHistory]);

    const totalDescontar = totalMercaderia + totalAdelantos;

    return (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:sticky lg:top-6">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-lg font-bold text-slate-800 dark:text-white">Perfil del Empleado</h2>
                    <div className="flex items-center gap-1">
                        {onEdit && (
                            <button onClick={() => onEdit(empleado)} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors" title="Editar">
                                <Pencil className="h-4 w-4" />
                            </button>
                        )}
                        {onDelete && (
                            <button onClick={() => onDelete(empleado.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Eliminar">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        )}
                        <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full dark:hover:bg-slate-800">
                            <X className="h-4 w-4 text-slate-500" />
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden text-xl font-bold text-slate-500 border-2 border-white shadow-sm">
                        {empleado.foto_url ? (
                            <img src={empleado.foto_url} alt="Avatar" className="h-full w-full object-cover" />
                        ) : (
                            getInitials(formatNombreCompleto(empleado))
                        )}
                    </div>
                    <div>
                        <h3 className="text-xl font-bold text-slate-900 dark:text-white">{formatNombreCompleto(empleado)}</h3>
                        <div className="flex flex-col text-sm text-slate-500 space-y-0.5">
                            <span>Legajo: {empleado.legajo || '-'}</span>
                            <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-600 dark:bg-white/10 w-fit mt-1">
                                {empleado.lugar_trabajo || 'Sin Asignar'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-4 gap-2 mt-6">
                    <button
                        onClick={() => setShowConsumption(true)}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl bg-orange-50 p-3 text-orange-700 hover:bg-orange-100 transition-colors border border-orange-100 dark:bg-orange-900/20 dark:border-orange-900/30 dark:text-orange-300"
                    >
                        <Pizza className="h-5 w-5" />
                        <span className="text-xs font-semibold">Mercadería</span>
                    </button>
                    <button
                        onClick={() => setShowAdvance(true)}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl bg-emerald-50 p-3 text-emerald-700 hover:bg-emerald-100 transition-colors border border-emerald-100 dark:bg-emerald-900/20 dark:border-emerald-900/30 dark:text-emerald-300"
                    >
                        <Wallet className="h-5 w-5" />
                        <span className="text-xs font-semibold">Adelanto</span>
                    </button>
                    <button
                        onClick={() => setShowAbsence(true)}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl bg-red-50 p-3 text-red-700 hover:bg-red-100 transition-colors border border-red-100 dark:bg-red-900/20 dark:border-red-900/30 dark:text-red-300"
                    >
                        <AlertCircle className="h-5 w-5" />
                        <span className="text-xs font-semibold">Falta</span>
                    </button>
                    <button
                        onClick={() => setShowLateArrivalConfirm(true)}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl bg-blue-50 p-3 text-blue-700 hover:bg-blue-100 transition-colors border border-blue-100 dark:bg-blue-900/20 dark:border-blue-900/30 dark:text-blue-300"
                    >
                        <Clock className="h-5 w-5" />
                        <span className="text-xs font-semibold">Llegada tarde</span>
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="p-4 bg-slate-50 border-b border-slate-100 dark:bg-slate-800/50 dark:border-slate-800 space-y-3">
                <div className="flex gap-1.5">
                    {([
                        { key: 'all', label: 'Todos', color: 'slate' },
                        { key: 'consumo', label: 'Mercadería', color: 'orange' },
                        { key: 'adelanto', label: 'Adelanto', color: 'emerald' },
                        { key: 'falta', label: 'Falta', color: 'red' },
                        { key: 'llegada_tarde', label: 'Llegada tarde', color: 'blue' },
                    ] as const).map(({ key, label, color }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setTypeFilter(key)}
                            className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                                typeFilter === key
                                    ? color === 'slate'
                                        ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900'
                                        : color === 'orange'
                                            ? 'bg-orange-500 text-white'
                                            : color === 'emerald'
                                                ? 'bg-emerald-500 text-white'
                                                : color === 'blue'
                                                    ? 'bg-blue-500 text-white'
                                                    : 'bg-red-500 text-white'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-700'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="flex gap-2">
                    <div className="flex-1">
                        <label className="block text-xs font-medium text-slate-500 mb-1 ml-1">Desde</label>
                        <input
                            type="date"
                            value={dateFrom}
                            onChange={(e) => setDateFrom(e.target.value)}
                            className="w-full rounded-lg border-slate-200 text-sm py-1.5 dark:bg-slate-900 dark:border-slate-700"
                        />
                    </div>
                    <div className="flex-1">
                        <label className="block text-xs font-medium text-slate-500 mb-1 ml-1">Hasta</label>
                        <input
                            type="date"
                            value={dateTo}
                            onChange={(e) => setDateTo(e.target.value)}
                            className="w-full rounded-lg border-slate-200 text-sm py-1.5 dark:bg-slate-900 dark:border-slate-700"
                        />
                    </div>
                </div>
            </div>

            {/* Totals */}
            {(totalMercaderia > 0 || totalAdelantos > 0) && (
                <div className="px-4 pt-3 space-y-2">
                    <div className="flex gap-3">
                        {totalMercaderia > 0 && (
                            <div className="flex-1 rounded-lg bg-orange-50 border border-orange-100 p-2.5 dark:bg-orange-900/20 dark:border-orange-900/30">
                                <p className="text-[10px] uppercase font-bold text-orange-500 dark:text-orange-400">Mercadería</p>
                                <p className="text-sm font-bold text-orange-700 dark:text-orange-300">{formatCurrency(totalMercaderia)}</p>
                            </div>
                        )}
                        {totalAdelantos > 0 && (
                            <div className="flex-1 rounded-lg bg-emerald-50 border border-emerald-100 p-2.5 dark:bg-emerald-900/20 dark:border-emerald-900/30">
                                <p className="text-[10px] uppercase font-bold text-emerald-500 dark:text-emerald-400">Adelantos</p>
                                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{formatCurrency(totalAdelantos)}</p>
                            </div>
                        )}
                    </div>
                    <div className="rounded-lg bg-slate-800 p-2.5 dark:bg-slate-700">
                        <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-300">Total a descontar</p>
                        <p className="text-sm font-bold text-white">{formatCurrency(totalDescontar)}</p>
                    </div>
                </div>
            )}

            {/* History List */}
            <div className="overflow-y-auto max-h-[40vh] p-4 space-y-3">
                {loading ? (
                    <div className="text-center py-8 text-slate-500">Cargando historial...</div>
                ) : filteredHistory.length === 0 ? (
                    <div className="text-center py-8 text-slate-500 text-sm">No hay movimientos registrados en este período.</div>
                ) : (
                    filteredHistory.map((item) => (
                        <div key={`${item.type}-${item.id}`} className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-white shadow-sm dark:bg-slate-800 dark:border-slate-700">
                            <div className={`
                h-10 w-10 rounded-full flex items-center justify-center shrink-0
                ${item.type === 'consumo' ? 'bg-orange-100 text-orange-600' : ''}
                ${item.type === 'adelanto' ? 'bg-emerald-100 text-emerald-600' : ''}
                ${item.type === 'falta' ? 'bg-red-100 text-red-600' : ''}
                ${item.type === 'llegada_tarde' ? 'bg-blue-100 text-blue-600' : ''}
              `}>
                                {item.type === 'consumo' && <Pizza className="h-5 w-5" />}
                                {item.type === 'adelanto' && <Wallet className="h-5 w-5" />}
                                {item.type === 'falta' && <AlertCircle className="h-5 w-5" />}
                                {item.type === 'llegada_tarde' && <Clock className="h-5 w-5" />}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                    <p className="font-semibold text-sm text-slate-900 dark:text-white">
                                        {item.type === 'consumo' ? 'Mercadería'
                                            : item.type === 'adelanto' ? 'Adelanto'
                                            : item.type === 'llegada_tarde' ? 'Llegada tarde'
                                            : item.type === 'falta'
                                                ? (item.tipo === 'falta_con_cert' ? 'Falta con certificado' : item.tipo === 'falta_sin_aviso' ? 'Falta sin aviso' : 'Falta')
                                                : item.type}
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-slate-400 font-mono">{formatDateDisplay(item.fecha)}</span>
                                        {item.type !== 'llegada_tarde' && (
                                            <button onClick={() => handleEditItem(item)} className="p-1 text-slate-400 hover:text-primary transition-colors" title="Editar">
                                                <Pencil className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                        <button onClick={() => handleDeleteClick(item)} className="p-1 text-slate-400 hover:text-red-500 transition-colors" title="Eliminar">
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <div className="flex justify-between items-end mt-1">
                                    <p className="text-xs text-slate-500 truncate pr-2">
                                        {item.type === 'falta' && item.certificado_url
                                            ? <a href={item.certificado_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">Certificado</a>
                                            : (item.descripcion || item.observaciones || (item.type === 'falta' ? 'Sin observaciones' : '-'))
                                        }
                                    </p>
                                    {item.monto !== undefined && (
                                        <span className="font-bold text-sm text-slate-700 dark:text-slate-300">{formatCurrency(item.monto)}</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Modals */}
            <ConsumptionModal
                isOpen={showConsumption}
                onClose={() => handleCloseModal(setShowConsumption)}
                onSuccess={handleDataSuccess}
                empleadoId={empleado.id}
                initialData={editingItem?.type === 'consumo' ? editingItem : null}
            />
            <AdvanceModal
                isOpen={showAdvance}
                onClose={() => handleCloseModal(setShowAdvance)}
                onSuccess={handleDataSuccess}
                empleadoId={empleado.id}
                initialData={editingItem?.type === 'adelanto' ? editingItem : null}
            />
            <AbsenceModal
                isOpen={showAbsence}
                onClose={() => handleCloseModal(setShowAbsence)}
                onSuccess={handleDataSuccess}
                empleadoId={empleado.id}
                initialData={editingItem?.type === 'falta' ? editingItem : null}
            />
            <ConfirmationModal
                isOpen={showLateArrivalConfirm}
                onClose={() => setShowLateArrivalConfirm(false)}
                onConfirm={handleConfirmLateArrival}
                title="Registrar Llegada Tarde"
                message={`¿Registrar llegada tarde para ${formatNombreCompleto(empleado)} en el día de hoy?`}
                confirmText="Registrar"
                cancelText="Cancelar"
            />

            <ConfirmationModal
                isOpen={showDeleteConfirm}
                onClose={() => setShowDeleteConfirm(false)}
                onConfirm={handleConfirmDelete}
                title="¿Eliminar registro?"
                message="Esta acción no se puede deshacer."
                confirmText="Eliminar"
                cancelText="Cancelar"
                isDangerous={true}
            />
        </div>
    );
}
