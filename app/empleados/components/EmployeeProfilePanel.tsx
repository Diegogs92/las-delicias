import { useEffect, useMemo, useState } from 'react';
import { X, Pizza, Wallet, AlertCircle, Clock, Pencil, Trash2, PartyPopper, Sun } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { getInitials, formatNombreCompleto, formatDateDisplay } from '../utils';
import ConsumptionModal from './ConsumptionModal';
import AdvanceModal from './AdvanceModal';
import AbsenceModal from './AbsenceModal';
import ConfirmationModal from '@/components/ConfirmationModal';
import ModalPortal from '@/components/ModalPortal';

interface EmployeeProfilePanelProps {
    empleado: any;
    onClose: () => void;
    onEdit?: (empleado: any) => void;
    onDelete?: (id: string) => void;
    onDataChange?: () => void;
    onShowToast?: (message: string, type: 'success' | 'error' | 'info') => void;
}

export default function EmployeeProfilePanel({ empleado, onClose, onEdit, onDelete, onDataChange, onShowToast }: EmployeeProfilePanelProps) {
    const showToast = onShowToast ?? (() => undefined);
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [typeFilter, setTypeFilter] = useState<'all' | 'consumo' | 'adelanto' | 'descuento' | 'falta' | 'llegada_tarde' | 'feriado' | 'vacaciones'>('all');

    // Modals state
    const [showConsumption, setShowConsumption] = useState(false);
    const [showAdvance, setShowAdvance] = useState(false);


    const [showAbsence, setShowAbsence] = useState(false);
    const [showLateArrivalConfirm, setShowLateArrivalConfirm] = useState(false);
    const [showFeriadoModal, setShowFeriadoModal] = useState(false);
    const [feriadoFecha, setFeriadoFecha] = useState('');
    const [feriadoSaving, setFeriadoSaving] = useState(false);
    const [showVacacionesModal, setShowVacacionesModal] = useState(false);
    const [vacacionesDesde, setVacacionesDesde] = useState('');
    const [vacacionesHasta, setVacacionesHasta] = useState('');
    const [vacacionesSaving, setVacacionesSaving] = useState(false);

    // Confirmation Modal state
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<any>(null);

    const [editingItem, setEditingItem] = useState<any>(null);
    const [presentismoStatus, setPresentismoStatus] = useState<'con' | 'sin'>('con');
    const [planillaId, setPlanillaId] = useState<string | null>(null);
    const [descuentoAplicadoGuardado, setDescuentoAplicadoGuardado] = useState(0);
    const [descontadoInput, setDescontadoInput] = useState('');
    const [carryoverPendiente, setCarryoverPendiente] = useState(0);
    const [periodoAbiertoId, setPeriodoAbiertoId] = useState<string | null>(null);
    const [planillaSaving, setPlanillaSaving] = useState(false);

    const handleDataSuccess = async () => {
        await fetchHistory();
        onDataChange?.();
    };

    const fetchHistory = async () => {
        setLoading(true);
        try {
            const { data: consumos } = await (supabase as any)
                .from('empleados_consumos')
                .select('*')
                .eq('empleado_id', empleado.id)
                .order('created_at', { ascending: false });

            const { data: vales } = await (supabase as any)
                .from('empleados_vales')
                .select('*')
                .eq('empleado_id', empleado.id)
                .order('created_at', { ascending: false });

            const { data: planillaDias } = await (supabase as any)
                .from('empleados_planilla_dias')
                .select('*')
                .eq('empleado_id', empleado.id)
                .order('fecha', { ascending: false });

            const { data: periodoAbierto } = await (supabase as any)
                .from('empleados_periodos')
                .select('id, fecha_inicio')
                .eq('abierto', true)
                .single();

            if (periodoAbierto?.id) {
                setPeriodoAbiertoId(periodoAbierto.id);
                const { data: planillaData } = await (supabase as any)
                    .from('empleados_planillas')
                    .select('id, descuento_aplicado')
                    .eq('empleado_id', empleado.id)
                    .eq('periodo_id', periodoAbierto.id)
                    .maybeSingle();
                setPlanillaId(planillaData?.id ?? null);
                const descuentoAplicado = Number(planillaData?.descuento_aplicado || 0);
                setDescuentoAplicadoGuardado(descuentoAplicado);
                setDescontadoInput('');

                const { data: periodoAnterior } = await (supabase as any)
                    .from('empleados_periodos')
                    .select('id')
                    .lt('fecha_fin', periodoAbierto.fecha_inicio)
                    .order('fecha_fin', { ascending: false })
                    .limit(1)
                    .maybeSingle();

                if (periodoAnterior?.id) {
                    const { data: planillaAnterior } = await (supabase as any)
                        .from('empleados_planillas')
                        .select('deuda_final')
                        .eq('empleado_id', empleado.id)
                        .eq('periodo_id', periodoAnterior.id)
                        .maybeSingle();
                    setCarryoverPendiente(Math.max(Number(planillaAnterior?.deuda_final || 0), 0));
                } else {
                    setCarryoverPendiente(0);
                }
            } else {
                setPeriodoAbiertoId(null);
                setPlanillaId(null);
                setDescuentoAplicadoGuardado(0);
                setDescontadoInput('');
                setCarryoverPendiente(0);
            }

            const faltas = (planillaDias || []).filter((d: any) => d.trabajado === false);
            const llegadasTarde = (planillaDias || []).filter((d: any) => d.tipo === 'llegada_tarde');
            const feriados = (planillaDias || []).filter((d: any) => d.tipo === 'feriado');
            const vacaciones = (planillaDias || []).filter((d: any) => d.tipo === 'vacaciones');

            const planillaPeriodo = (planillaDias || []).filter((d: any) => {
                if (periodoAbierto?.id) {
                    return d.periodo_id === periodoAbierto.id;
                }
                if (!d?.fecha) return false;
                const fecha = new Date(d.fecha);
                const ahora = new Date();
                return fecha.getFullYear() === ahora.getFullYear() && fecha.getMonth() === ahora.getMonth();
            });

            const faltasPeriodo = planillaPeriodo.filter((d: any) =>
                d.trabajado === false || String(d.tipo || '').startsWith('falta')
            );
            const llegadasTardePeriodo = planillaPeriodo.filter((d: any) => d.tipo === 'llegada_tarde');
            const sinPresentismo = faltasPeriodo.length >= 1 || llegadasTardePeriodo.length >= 3;
            setPresentismoStatus(sinPresentismo ? 'sin' : 'con');
            const sortTimestamp = (item: any) => {
                if (item?.created_at) return new Date(item.created_at).getTime();
                if (item?.fecha) return new Date(item.fecha).getTime();
                return 0;
            };

            const combined = [
                ...(consumos || []).map((c: any) => ({ ...c, type: 'consumo' })),
                ...(vales || []).map((v: any) => ({
                    ...v,
                    type: String(v.tipo || '').toLowerCase().includes('descuento') ? 'descuento' : 'adelanto'
                })),
                ...faltas.map((f: any) => ({ ...f, type: 'falta' })),
                ...llegadasTarde.map((lt: any) => ({ ...lt, type: 'llegada_tarde' })),
                ...feriados.map((f: any) => ({ ...f, type: 'feriado' })),
                ...vacaciones.map((v: any) => ({ ...v, type: 'vacaciones' })),
            ].sort((a, b) => sortTimestamp(b) - sortTimestamp(a));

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

    useEffect(() => {
        if (showFeriadoModal) {
            setFeriadoFecha(new Date().toISOString().split('T')[0]);
        }
    }, [showFeriadoModal]);

    useEffect(() => {
        if (showVacacionesModal) {
            const today = new Date().toISOString().split('T')[0];
            setVacacionesDesde(today);
            setVacacionesHasta(today);
        }
    }, [showVacacionesModal]);

    const handleDeleteClick = (item: any) => {
        setItemToDelete(item);
        setShowDeleteConfirm(true);
    };

    const handleConfirmDelete = async () => {
        if (!itemToDelete) return;

        let table = '';
        if (itemToDelete.type === 'consumo') table = 'empleados_consumos';
        else if (itemToDelete.type === 'adelanto' || itemToDelete.type === 'descuento') table = 'empleados_vales';
        else if (itemToDelete.type === 'falta' || itemToDelete.type === 'llegada_tarde' || itemToDelete.type === 'feriado' || itemToDelete.type === 'vacaciones') {
            table = 'empleados_planilla_dias';
        }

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

    const handleRegistrarFeriado = async () => {
        if (!feriadoFecha) {
            showToast('Selecciona una fecha.', 'error');
            return;
        }

        setFeriadoSaving(true);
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
                    fecha: feriadoFecha,
                    tipo: 'feriado',
                    trabajado: true,
                    periodo_id: periodData.id,
                }]);

            if (error) throw error;
            showToast('Feriado registrado', 'success');
            setShowFeriadoModal(false);
            handleDataSuccess();
        } catch (error: any) {
            console.error('Error registering feriado:', error);
            showToast(error.message || 'Error al registrar feriado', 'error');
        } finally {
            setFeriadoSaving(false);
        }
    };

    const handleRegistrarVacaciones = async () => {
        if (!vacacionesDesde || !vacacionesHasta) {
            showToast('Selecciona el rango de fechas', 'error');
            return;
        }

        if (vacacionesDesde > vacacionesHasta) {
            showToast('La fecha desde no puede ser mayor que la fecha hasta', 'error');
            return;
        }

        setVacacionesSaving(true);
        try {
            const { data: periodData, error: periodError } = await (supabase as any)
                .from('empleados_periodos')
                .select('id')
                .eq('abierto', true)
                .single();

            if (periodError || !periodData) {
                throw new Error('No hay un periodo de liquidación abierto.');
            }

            const start = new Date(`${vacacionesDesde}T00:00:00`);
            const end = new Date(`${vacacionesHasta}T00:00:00`);
            const fechas: string[] = [];
            const cursor = new Date(start);

            while (cursor <= end) {
                fechas.push(cursor.toISOString().split('T')[0]);
                cursor.setDate(cursor.getDate() + 1);
            }

            const payload = fechas.map((fecha) => ({
                empleado_id: empleado.id,
                fecha,
                tipo: 'vacaciones',
                trabajado: true,
                periodo_id: periodData.id,
            }));

            const { error } = await (supabase as any)
                .from('empleados_planilla_dias')
                .insert(payload);

            if (error) throw error;

            showToast('Vacaciones registradas', 'success');
            setShowVacacionesModal(false);
            handleDataSuccess();
        } catch (error: any) {
            console.error('Error registering vacaciones:', error);
            showToast(error.message || 'Error al registrar vacaciones', 'error');
        } finally {
            setVacacionesSaving(false);
        }
    };

    const handleDescontar = async () => {
        setPlanillaSaving(true);
        try {
            const montoDescuento = descontadoValue;
            if (montoDescuento <= 0) {
                throw new Error('Ingresa un monto de descuento mayor a 0.');
            }

            const { data: periodData, error: periodError } = await (supabase as any)
                .from('empleados_periodos')
                .select('id')
                .eq('abierto', true)
                .single();

            if (periodError || !periodData) {
                throw new Error('No hay un periodo de liquidación abierto.');
            }

            const { data: descuentosRegistrados, error: descuentosRegistradosError } = await (supabase as any)
                .from('empleados_vales')
                .select('monto')
                .eq('empleado_id', empleado.id)
                .eq('periodo_id', periodData.id)
                .ilike('tipo', '%descuento%');
            if (descuentosRegistradosError) throw descuentosRegistradosError;

            const totalDescuentosRegistrados = (descuentosRegistrados || [])
                .reduce((acc: number, row: any) => acc + (Number(row?.monto) || 0), 0);
            const descuentoAplicadoActual = Math.max(descuentoAplicadoGuardado, totalDescuentosRegistrados);
            const pendienteActual = Math.max(totalDescontar - descuentoAplicadoActual, 0);

            if (montoDescuento > pendienteActual) {
                throw new Error('El descuento no puede superar el pendiente de descontar.');
            }

            const nuevoDescuentoAplicado = descuentoAplicadoActual + montoDescuento;
            const nuevoPendiente = Math.max(totalDescontar - nuevoDescuentoAplicado, 0);
            const payload = {
                empleado_id: empleado.id,
                periodo_id: periodData.id,
                descuento_aplicado: nuevoDescuentoAplicado,
                deuda_final: nuevoPendiente,
            };

            if (planillaId) {
                const { error } = await (supabase as any)
                    .from('empleados_planillas')
                    .update({
                        descuento_aplicado: payload.descuento_aplicado,
                        deuda_final: payload.deuda_final,
                    })
                    .eq('id', planillaId);
                if (error) throw error;
            } else {
                const { data, error } = await (supabase as any)
                    .from('empleados_planillas')
                    .insert([payload])
                    .select('id')
                    .single();
                if (error) throw error;
                setPlanillaId(data?.id ?? null);
            }

            let descuentoInsertado: any = null;
            const { data: descuentoData, error: descuentoError } = await (supabase as any)
                .from('empleados_vales')
                .insert([{
                    empleado_id: empleado.id,
                    periodo_id: periodData.id,
                    fecha: new Date().toISOString().split('T')[0],
                    monto: montoDescuento,
                    tipo: 'Descuento',
                    descripcion: `Descuento aplicado ${new Date().toLocaleDateString('es-AR')}`,
                }])
                .select('*')
                .single();
            if (descuentoError) throw descuentoError;
            descuentoInsertado = descuentoData;

            setDescuentoAplicadoGuardado(nuevoDescuentoAplicado);
            setDescontadoInput('');
            if (descuentoInsertado?.id) {
                setHistory((prev) => {
                    const exists = prev.some((item) => item.id === descuentoInsertado.id && item.type === 'descuento');
                    if (exists) return prev;
                    return [{ ...descuentoInsertado, type: 'descuento' }, ...prev];
                });
            }
            setTypeFilter('all');
            setDateFrom('');
            setDateTo('');
            await fetchHistory();
            onDataChange?.();
            showToast('descontado con éxito', 'success');
        } catch (error: any) {
            console.error('Error applying descuento:', error);
            showToast(error.message || 'Error al descontar', 'error');
        } finally {
            setPlanillaSaving(false);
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

    const periodHistory = useMemo(() => {
        if (!periodoAbiertoId) return history;
        return history.filter((item) => item.periodo_id === periodoAbiertoId);
    }, [history, periodoAbiertoId]);

    const totalMercaderia = useMemo(() => {
        return periodHistory.filter(i => i.type === 'consumo').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [periodHistory]);

    const totalAdelantos = useMemo(() => {
        return periodHistory.filter(i => i.type === 'adelanto').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [periodHistory]);
    const totalDescuentosPeriodo = useMemo(() => {
        return periodHistory.filter(i => i.type === 'descuento').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [periodHistory]);

    const totalDescontar = totalMercaderia + totalAdelantos + carryoverPendiente;
    const descuentoAplicadoTotal = Math.max(descuentoAplicadoGuardado, totalDescuentosPeriodo);
    const descontadoValue = useMemo(() => {
        const value = Number((descontadoInput || '0').replace(',', '.'));
        if (!Number.isFinite(value) || value < 0) return 0;
        return value;
    }, [descontadoInput]);
    const pendienteDescontar = useMemo(
        () => Math.max(totalDescontar - descuentoAplicadoTotal, 0),
        [totalDescontar, descuentoAplicadoTotal]
    );
    const totalFaltasPeriodo = useMemo(() => {
        return periodHistory.filter((i) => i.type === 'falta').length;
    }, [periodHistory]);
    const totalLlegadasTardePeriodo = useMemo(() => {
        return periodHistory.filter((i) => i.type === 'llegada_tarde').length;
    }, [periodHistory]);
    const totalFeriadosPeriodo = useMemo(() => {
        return periodHistory.filter((i) => i.type === 'feriado').length;
    }, [periodHistory]);
    const totalVacacionesPeriodo = useMemo(() => {
        return periodHistory.filter((i) => i.type === 'vacaciones').length;
    }, [periodHistory]);
    const mostrarResumenPeriodo =
        totalMercaderia > 0 ||
        totalAdelantos > 0 ||
        totalFaltasPeriodo > 0 ||
        totalLlegadasTardePeriodo > 0 ||
        totalFeriadosPeriodo > 0 ||
        totalVacacionesPeriodo > 0 ||
        carryoverPendiente > 0;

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

                <div className={`mt-4 flex items-center justify-center rounded-xl border px-3 py-2 text-sm ${
                    presentismoStatus === 'sin'
                        ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-200'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-200'
                }`}>
                    <span className="font-semibold">
                        {presentismoStatus === 'sin' ? 'Sin presentismo' : 'Con presentismo'}
                    </span></div>

                <div className="mt-6 grid grid-cols-3 gap-2 lg:grid-cols-6">
                    <button
                        onClick={() => setShowConsumption(true)}
                        className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-3 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/80"
                    >
                        <Pizza className="h-5 w-5 text-slate-500 transition-colors group-hover:text-orange-600 dark:text-slate-400 dark:group-hover:text-orange-300" />
                        <span className="text-xs font-semibold">Mercaderia</span>
                    </button>
                    <button
                        onClick={() => setShowAdvance(true)}
                        className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-3 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/80"
                    >
                        <Wallet className="h-5 w-5 text-slate-500 transition-colors group-hover:text-emerald-600 dark:text-slate-400 dark:group-hover:text-emerald-300" />
                        <span className="text-xs font-semibold">Adelanto</span>
                    </button>
                    <button
                        onClick={() => setShowAbsence(true)}
                        className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-3 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/80"
                    >
                        <AlertCircle className="h-5 w-5 text-slate-500 transition-colors group-hover:text-red-600 dark:text-slate-400 dark:group-hover:text-red-300" />
                        <span className="text-xs font-semibold">Falta</span>
                    </button>
                    <button
                        onClick={() => setShowLateArrivalConfirm(true)}
                        className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-3 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/80"
                    >
                        <Clock className="h-5 w-5 text-slate-500 transition-colors group-hover:text-blue-600 dark:text-slate-400 dark:group-hover:text-blue-300" />
                        <span className="text-xs font-semibold">Llegada tarde</span>
                    </button>
                    <button
                        onClick={() => setShowFeriadoModal(true)}
                        className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-3 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/80"
                    >
                        <PartyPopper className="h-5 w-5 text-slate-500 transition-colors group-hover:text-purple-600 dark:text-slate-400 dark:group-hover:text-purple-300" />
                        <span className="text-xs font-semibold">Trabaja en feriado</span>
                    </button>
                    <button
                        onClick={() => setShowVacacionesModal(true)}
                        className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white p-3 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/80"
                    >
                        <Sun className="h-5 w-5 text-slate-500 transition-colors group-hover:text-amber-600 dark:text-slate-400 dark:group-hover:text-amber-300" />
                        <span className="text-xs font-semibold">Vacaciones</span>
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="p-4 bg-slate-50 border-b border-slate-100 dark:bg-slate-800/50 dark:border-slate-800 space-y-3">
                <div className="flex gap-1.5">
                        {([
                            { key: 'all', label: 'Todos', color: 'slate' },
                            { key: 'consumo', label: 'Mercaderia', color: 'orange' },
                            { key: 'adelanto', label: 'Adelanto', color: 'emerald' },
                            { key: 'descuento', label: 'Descuento', color: 'indigo' },
                            { key: 'falta', label: 'Falta', color: 'red' },
                            { key: 'llegada_tarde', label: 'Llegada tarde', color: 'blue' },
                            { key: 'feriado', label: 'Feriado', color: 'purple' },
                            { key: 'vacaciones', label: 'Vacaciones', color: 'amber' },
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
                                                : color === 'purple'
                                                    ? 'bg-purple-500 text-white'
                                                    : color === 'indigo'
                                                        ? 'bg-indigo-500 text-white'
                                                    : color === 'amber'
                                                        ? 'bg-amber-500 text-white'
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
            {mostrarResumenPeriodo && (
                <div className="px-4 pt-3 space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                        {totalMercaderia > 0 && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                                <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Mercaderia</p>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(totalMercaderia)}</p>
                            </div>
                        )}
                        {totalAdelantos > 0 && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                                <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Adelantos</p>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(totalAdelantos)}</p>
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                            <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Faltas</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {totalFaltasPeriodo} {totalFaltasPeriodo === 1 ? 'falta' : 'faltas'}
                            </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                            <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Llegadas tarde</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {totalLlegadasTardePeriodo} {totalLlegadasTardePeriodo === 1 ? 'llegada' : 'llegadas'}
                            </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                            <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Feriados trabajados</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {totalFeriadosPeriodo} {totalFeriadosPeriodo === 1 ? 'dia' : 'dias'}
                            </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                            <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Vacaciones tomadas</p>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {totalVacacionesPeriodo} {totalVacacionesPeriodo === 1 ? 'dia' : 'dias'}
                            </p>
                        </div>
                    </div>
                    <div className="grid gap-3 md:grid-cols-3">
                        <div className="rounded-lg bg-slate-800 p-2.5 dark:bg-slate-700">
                            <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-300">Total a descontar</p>
                            <p className="text-sm font-bold text-white">{formatCurrency(totalDescontar)}</p>
                            {carryoverPendiente > 0 && (
                                <p className="mt-1 text-[10px] font-semibold text-slate-300">
                                    Incluye arrastre: {formatCurrency(carryoverPendiente)}
                                </p>
                            )}
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                            <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Descontado</p>
                            <div className="relative mt-1">
                                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 dark:text-slate-400">$</span>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={descontadoInput}
                                    onChange={(e) => setDescontadoInput(e.target.value)}
                                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-6 pr-2.5 text-sm font-semibold text-slate-900 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={handleDescontar}
                                disabled={planillaSaving}
                                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                {planillaSaving ? 'Guardando...' : 'Descontar'}
                            </button>
                        </div>
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-800/40 dark:bg-amber-900/20">
                            <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-amber-700 dark:text-amber-300">Pendiente de descontar</p>
                            <p className="text-sm font-bold text-amber-800 dark:text-amber-200">{formatCurrency(pendienteDescontar)}</p>
                        </div>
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
                ${item.type === 'descuento' ? 'bg-indigo-100 text-indigo-600' : ''}
                ${item.type === 'falta' ? 'bg-red-100 text-red-600' : ''}
                ${item.type === 'llegada_tarde' ? 'bg-blue-100 text-blue-600' : ''}
                ${item.type === 'feriado' ? 'bg-purple-100 text-purple-600' : ''}
                ${item.type === 'vacaciones' ? 'bg-amber-100 text-amber-600' : ''}
              `}>
                                {item.type === 'consumo' && <Pizza className="h-5 w-5" />}
                                {item.type === 'adelanto' && <Wallet className="h-5 w-5" />}
                                {item.type === 'descuento' && <Wallet className="h-5 w-5" />}
                                {item.type === 'falta' && <AlertCircle className="h-5 w-5" />}
                                {item.type === 'llegada_tarde' && <Clock className="h-5 w-5" />}
                                {item.type === 'feriado' && <PartyPopper className="h-5 w-5" />}
                                {item.type === 'vacaciones' && <Sun className="h-5 w-5" />}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                    <p className="font-semibold text-sm text-slate-900 dark:text-white">
                                        {item.type === 'consumo' ? 'Mercaderia'
                                            : item.type === 'adelanto' ? 'Adelanto'
                                            : item.type === 'descuento' ? 'Descuento'
                                            : item.type === 'llegada_tarde' ? 'Llegada tarde'
                                                : item.type === 'feriado' ? 'Feriado trabajado'
                                                : item.type === 'vacaciones' ? 'Vacaciones'
                                            : item.type === 'falta'
                                                ? (item.tipo === 'falta_con_cert' ? 'Falta con certificado' : item.tipo === 'falta_sin_aviso' ? 'Falta sin aviso' : 'Falta')
                                                : item.type}
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-slate-400 font-mono">{formatDateDisplay(item.fecha)}</span>
                                        {item.type !== 'llegada_tarde' && item.type !== 'feriado' && item.type !== 'vacaciones' && item.type !== 'descuento' && (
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
                                        <span className={`font-bold text-sm ${item.type === 'descuento' ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-300'}`}>
                                            {item.type === 'descuento' ? `-${formatCurrency(item.monto)}` : formatCurrency(item.monto)}
                                        </span>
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

            {showFeriadoModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                        <div className="mb-6 flex items-center justify-between">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Trabaja en feriado</h2>
                            <button
                                onClick={() => setShowFeriadoModal(false)}
                                className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                            >
                                <X className="h-5 w-5 text-slate-500" />
                            </button>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Fecha
                                </label>
                                <input
                                    type="date"
                                    value={feriadoFecha}
                                    onChange={(e) => setFeriadoFecha(e.target.value)}
                                    className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                            </div>
                        </div>
                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setShowFeriadoModal(false)}
                                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleRegistrarFeriado}
                                disabled={feriadoSaving}
                                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
                            >
                                {feriadoSaving ? 'Guardando...' : 'Registrar'}
                            </button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {showVacacionesModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                        <div className="mb-6 flex items-center justify-between">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Registrar vacaciones</h2>
                            <button
                                onClick={() => setShowVacacionesModal(false)}
                                className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                            >
                                <X className="h-5 w-5 text-slate-500" />
                            </button>
                        </div>
                        <div className="space-y-4">
                            <div className="grid gap-3 md:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Desde
                                    </label>
                                    <input
                                        type="date"
                                        value={vacacionesDesde}
                                        onChange={(e) => setVacacionesDesde(e.target.value)}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                                        Hasta
                                    </label>
                                    <input
                                        type="date"
                                        value={vacacionesHasta}
                                        onChange={(e) => setVacacionesHasta(e.target.value)}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="mt-6 flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setShowVacacionesModal(false)}
                                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleRegistrarVacaciones}
                                disabled={vacacionesSaving}
                                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
                            >
                                {vacacionesSaving ? 'Guardando...' : 'Registrar'}
                            </button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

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

