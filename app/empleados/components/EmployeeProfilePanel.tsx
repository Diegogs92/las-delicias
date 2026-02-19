import { useEffect, useMemo, useState } from 'react';
import { X, Pizza, Wallet, AlertCircle, Clock, Pencil, Trash2, PartyPopper, Sun, CheckCircle2, Printer } from 'lucide-react';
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
    const [showTimelineModal, setShowTimelineModal] = useState(false);
    const [showPrintPeriodModal, setShowPrintPeriodModal] = useState(false);
    const [printPeriodFrom, setPrintPeriodFrom] = useState('');
    const [printPeriodTo, setPrintPeriodTo] = useState('');
    const [printPeriodError, setPrintPeriodError] = useState('');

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
    const [showLiquidarConfirm, setShowLiquidarConfirm] = useState(false);
    const [descuentoFeedback, setDescuentoFeedback] = useState<null | {
        type: 'success' | 'error';
        title: string;
        message: string;
    }>(null);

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
                throw new Error('No hay un periodo de liquidacion abierto.');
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
                throw new Error('No hay un periodo de liquidacion abierto.');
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
                throw new Error('No hay un periodo de liquidacion abierto.');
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
        try {
            const montoDescuento = descontadoValue;
            if (montoDescuento <= 0) {
                const message = 'Ingresa un monto entero mayor a 0.';
                setDescuentoFeedback({ type: 'error', title: 'No se pudo liquidar', message });
                return;
            }

            if (liquidacionYaRealizada) {
                const message = 'La liquidacion de este periodo ya fue realizada.';
                setDescuentoFeedback({ type: 'error', title: 'No se pudo liquidar', message });
                return;
            }

            if (montoDescuento > pendienteDescontar) {
                const message = 'No es posible descontar un monto mayor al pendiente a descontar.';
                setDescuentoFeedback({ type: 'error', title: 'No se pudo liquidar', message });
                return;
            }
            setPlanillaSaving(true);

            const { data: periodData, error: periodError } = await (supabase as any)
                .from('empleados_periodos')
                .select('id')
                .eq('abierto', true)
                .single();

            if (periodError || !periodData) {
                throw new Error('No hay un periodo de liquidacion abierto.');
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
            if ((descuentosRegistrados || []).length > 0) {
                throw new Error('La liquidacion de este periodo ya fue realizada.');
            }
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
            const successMessage = 'Liquidacion realizada con exito.';
            setDescuentoFeedback({
                type: 'success',
                title: 'Liquidacion realizada',
                message: successMessage,
            });
        } catch (error: any) {
            console.error('Error applying descuento:', error);
            const message = error.message || 'Error al liquidar';
            setDescuentoFeedback({ type: 'error', title: 'No se pudo liquidar', message });
        } finally {
            setPlanillaSaving(false);
        }
    };

    const handleOpenLiquidarConfirm = () => {
        if (planillaSaving) return;
        if (descontadoValue <= 0) {
            setDescuentoFeedback({
                type: 'error',
                title: 'No se pudo liquidar',
                message: 'Ingresa un monto entero mayor a 0.',
            });
            return;
        }
        if (liquidacionYaRealizada) {
            setDescuentoFeedback({
                type: 'error',
                title: 'No se pudo liquidar',
                message: 'La liquidacion de este periodo ya fue realizada.',
            });
            return;
        }
        if (descontadoValue > pendienteDescontar) {
            setDescuentoFeedback({
                type: 'error',
                title: 'No se pudo liquidar',
                message: 'No es posible descontar un monto mayor al pendiente a descontar.',
            });
            return;
        }
        setShowLiquidarConfirm(true);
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
        const value = parseInt((descontadoInput || '0').replace(/[^\d]/g, ''), 10);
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
    const liquidacionYaRealizada = useMemo(() => {
        return periodHistory.some((i) => i.type === 'descuento');
    }, [periodHistory]);
    const descuentosDelPeriodo = useMemo(() => {
        return periodHistory
            .filter((i) => i.type === 'descuento')
            .sort((a, b) => new Date(b.fecha || b.created_at || 0).getTime() - new Date(a.fecha || a.created_at || 0).getTime());
    }, [periodHistory]);
    const ultimaLiquidacion = descuentosDelPeriodo[0] ?? null;
    const montoLiquidadoPeriodo = useMemo(() => {
        return descuentosDelPeriodo.reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [descuentosDelPeriodo]);
    const pendientePostLiquidacion = useMemo(() => {
        return Math.max(totalDescontar - (descuentoAplicadoTotal + descontadoValue), 0);
    }, [totalDescontar, descuentoAplicadoTotal, descontadoValue]);
    const previewHistory = useMemo(() => filteredHistory.slice(0, 6), [filteredHistory]);
    const getHistoryItemLabel = (item: any) => {
        if (item.type === 'consumo') return 'Consumo de mercaderia';
        if (item.type === 'adelanto') return 'Adelanto';
        if (item.type === 'descuento') return 'Descuento';
        if (item.type === 'llegada_tarde') return 'Llegada tarde';
        if (item.type === 'feriado') return 'Feriado trabajado';
        if (item.type === 'vacaciones') return 'Vacaciones';
        if (item.type === 'falta') {
            if (item.tipo === 'falta_con_cert') return 'Falta con certificado';
            if (item.tipo === 'falta_sin_aviso') return 'Falta sin aviso';
            if (item.tipo === 'falta_art') return 'Falta ART';
            return 'Falta';
        }
        return 'Movimiento';
    };

    const escapeHtml = (value: string) =>
        value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

    const getItemDateIso = (item: any) => {
        const raw = item?.fecha || item?.created_at;
        if (!raw) return '';
        const parsed = new Date(raw);
        if (Number.isNaN(parsed.getTime())) return '';
        return parsed.toISOString().split('T')[0];
    };

    const handleOpenPrintPeriodModal = () => {
        const today = new Date();
        const todayIso = today.toISOString().split('T')[0];
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
        setPrintPeriodFrom(dateFrom || firstDay);
        setPrintPeriodTo(dateTo || todayIso);
        setPrintPeriodError('');
        setShowPrintPeriodModal(true);
    };

    const handlePrintHistoryPdf = () => {
        if (typeof window === 'undefined') return;
        setPrintPeriodError('');
        if (!printPeriodFrom || !printPeriodTo) {
            setPrintPeriodError('Selecciona un periodo valido.');
            showToast('Selecciona un periodo valido.', 'error');
            return;
        }
        if (printPeriodFrom > printPeriodTo) {
            setPrintPeriodError('La fecha desde no puede ser mayor que hasta.');
            showToast('La fecha desde no puede ser mayor que hasta.', 'error');
            return;
        }

        const periodHistory = history.filter((item) => {
            const itemDate = getItemDateIso(item);
            if (!itemDate) return false;
            return itemDate >= printPeriodFrom && itemDate <= printPeriodTo;
        });
        if (periodHistory.length === 0) {
            setPrintPeriodError('No hay registros en el periodo seleccionado.');
            showToast('No hay registros en el periodo seleccionado.', 'info');
            return;
        }

        const totalConsumo = periodHistory
            .filter((item) => item.type === 'consumo')
            .reduce((acc, item) => acc + (Number(item.monto) || 0), 0);
        const totalAdelanto = periodHistory
            .filter((item) => item.type === 'adelanto')
            .reduce((acc, item) => acc + (Number(item.monto) || 0), 0);
        const totalDescuento = periodHistory
            .filter((item) => item.type === 'descuento')
            .reduce((acc, item) => acc + (Number(item.monto) || 0), 0);
        const totalGenerado = totalConsumo + totalAdelanto;
        const neto = totalGenerado - totalDescuento;
        const countFaltas = periodHistory.filter((item) => item.type === 'falta').length;
        const countLlegadasTarde = periodHistory.filter((item) => item.type === 'llegada_tarde').length;
        const countFeriados = periodHistory.filter((item) => item.type === 'feriado').length;
        const countVacaciones = periodHistory.filter((item) => item.type === 'vacaciones').length;

        const empleadoNombre = formatNombreCompleto(empleado);
        const generatedLabel = new Date().toLocaleString('es-AR');
        const periodLabel = `${formatDateDisplay(printPeriodFrom)} al ${formatDateDisplay(printPeriodTo)}`;

        const html = `
            <!doctype html>
            <html lang="es">
              <head>
                <meta charset="utf-8" />
                <title>Historial Empleado - ${escapeHtml(empleadoNombre)}</title>
                <style>
                  * { box-sizing: border-box; }
                  body {
                    margin: 0;
                    padding: 24px;
                    font-family: Arial, Helvetica, sans-serif;
                    color: #0f172a;
                    background: #fff;
                  }
                  h1 {
                    margin: 0;
                    font-size: 20px;
                  }
                  .meta {
                    margin-top: 6px;
                    color: #475569;
                    font-size: 12px;
                  }
                  .filters {
                    margin-top: 8px;
                    color: #334155;
                    font-size: 12px;
                  }
                  table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 16px;
                  }
                  th, td {
                    border: 1px solid #e2e8f0;
                    padding: 8px;
                    text-align: left;
                    font-size: 12px;
                    vertical-align: top;
                  }
                  th {
                    background: #f8fafc;
                    font-weight: 700;
                  }
                  .value {
                    text-align: right;
                    white-space: nowrap;
                    font-weight: 700;
                  }
                  .footer {
                    margin-top: 10px;
                    font-size: 11px;
                    color: #64748b;
                  }
                  @media print {
                    body { padding: 16px; }
                  }
                </style>
              </head>
              <body>
                <h1>Historial de ${escapeHtml(empleadoNombre)}</h1>
                <div class="meta">Generado: ${escapeHtml(generatedLabel)}</div>
                <div class="filters">Periodo analizado: ${escapeHtml(periodLabel)}</div>
                <table>
                  <thead>
                    <tr>
                      <th>Concepto</th>
                      <th>Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr><td>Registros considerados</td><td class="value">${periodHistory.length}</td></tr>
                    <tr><td>Total consumo de mercaderia</td><td class="value">${escapeHtml(formatCurrency(totalConsumo))}</td></tr>
                    <tr><td>Total adelantos</td><td class="value">${escapeHtml(formatCurrency(totalAdelanto))}</td></tr>
                    <tr><td>Total descuentos</td><td class="value">${escapeHtml(formatCurrency(totalDescuento))}</td></tr>
                    <tr><td>Total generado (consumo + adelantos)</td><td class="value">${escapeHtml(formatCurrency(totalGenerado))}</td></tr>
                    <tr><td>Neto del periodo (generado - descuentos)</td><td class="value">${escapeHtml(formatCurrency(neto))}</td></tr>
                    <tr><td>Cantidad de faltas</td><td class="value">${countFaltas}</td></tr>
                    <tr><td>Cantidad de llegadas tarde</td><td class="value">${countLlegadasTarde}</td></tr>
                    <tr><td>Cantidad de feriados trabajados</td><td class="value">${countFeriados}</td></tr>
                    <tr><td>Cantidad de vacaciones</td><td class="value">${countVacaciones}</td></tr>
                  </tbody>
                </table>
                <div class="footer">Resumen de totales para impresion/exportacion en PDF.</div>
              </body>
            </html>
        `;

        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            setPrintPeriodError('El navegador bloqueó la ventana de impresion. Habilita pop-ups e intentalo de nuevo.');
            showToast('El navegador bloqueó la ventana de impresion.', 'error');
            return;
        }

        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();

        let printed = false;
        const triggerPrint = () => {
            if (printed) return;
            printed = true;
            printWindow.focus();
            printWindow.print();
        };
        printWindow.addEventListener('load', triggerPrint);
        window.setTimeout(triggerPrint, 150);
        setShowPrintPeriodModal(false);
    };
    return (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex max-h-[88vh] flex-col overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-slate-800 dark:text-white">Perfil del Empleado</h2>
                    <div className="flex items-center gap-1">
                        {onEdit && (
                            <button aria-label="Editar empleado" onClick={() => onEdit(empleado)} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors" title="Editar">
                                <Pencil className="h-4 w-4" />
                            </button>
                        )}
                        {onDelete && (
                            <button aria-label="Eliminar empleado" onClick={() => onDelete(empleado.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Eliminar">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        )}
                        <button aria-label="Cerrar perfil de empleado" onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full dark:hover:bg-slate-800">
                            <X className="h-4 w-4 text-slate-500" />
                        </button>
                    </div>
                </div>
                <div className="mt-1 grid gap-3 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-stretch">
                    <div className="space-y-4">
                        <div className="flex items-center gap-4">
                            <div className="h-24 w-24 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden text-xl font-bold text-slate-500 border-2 border-white shadow-sm">
                                {empleado.foto_url ? (
                                    <img src={empleado.foto_url} alt="Avatar" className="h-full w-full object-cover" />
                                ) : (
                                    getInitials(formatNombreCompleto(empleado))
                                )}
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">{formatNombreCompleto(empleado)}</h3>
                                    <span className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-xs font-semibold ${presentismoStatus === 'sin' ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-200' : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-200'}`}>
                                        {presentismoStatus === 'sin' ? 'Sin presentismo' : 'Con presentismo'}
                                    </span>
                                </div>
                                <div className="flex flex-col text-sm text-slate-500 space-y-0.5">
                                    <span>Legajo: {empleado.legajo || '-'}</span>
                                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-600 dark:bg-white/10 w-fit mt-1">
                                        {empleado.lugar_trabajo || 'Sin Asignar'}
                                    </span>
                                    <div className="mt-3 w-full max-w-md rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900/70">
                                        <div className={`mb-2 flex items-start gap-2 rounded-lg border px-2.5 py-2 ${
                                            liquidacionYaRealizada
                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-200'
                                                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-200'
                                        }`}>
                                            {liquidacionYaRealizada ? (
                                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                            ) : (
                                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                            )}
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold">
                                                    {liquidacionYaRealizada ? 'Liquidacion del mes realizada' : 'Liquidacion del mes pendiente'}
                                                </p>
                                                <p className="mt-0.5 text-[11px] font-medium">
                                                    {liquidacionYaRealizada
                                                        ? `Ultima: ${formatDateDisplay(ultimaLiquidacion?.fecha)} · Total liquidado: ${formatCurrency(montoLiquidadoPeriodo)}`
                                                        : 'Aun no se registro una liquidacion para este mes.'}
                                                </p>
                                            </div>
                                        </div>
                                        <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Registrar liquidacion</p>
                                        <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
                                            <div className="relative w-full">
                                                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 dark:text-slate-400">$</span>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="1"
                                                    inputMode="numeric"
                                                    pattern="[0-9]*"
                                                    value={descontadoInput}
                                                    onChange={(e) => {
                                                        const raw = e.target.value;
                                                        if (!raw) {
                                                            setDescontadoInput('');
                                                            return;
                                                        }
                                                        const next = Math.max(0, Math.trunc(Number(raw)));
                                                        if (Number.isNaN(next)) return;
                                                        setDescontadoInput(String(next));
                                                    }}
                                                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-6 pr-2.5 text-sm font-semibold text-slate-900 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                                    placeholder="Monto a descontar"
                                                    aria-label="Monto a descontar"
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleOpenLiquidarConfirm}
                                                disabled={planillaSaving || pendienteDescontar <= 0 || liquidacionYaRealizada}
                                                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {planillaSaving ? 'Liquidando...' : liquidacionYaRealizada ? 'Liquidado' : 'Liquidar'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-slate-100 bg-slate-50/40 p-3 space-y-3 dark:border-slate-800 dark:bg-slate-800/20">
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Liquidacion actual</p>
                                    {carryoverPendiente > 0 && (
                                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Arrastre: {formatCurrency(carryoverPendiente)}</p>
                                    )}
                                </div>
                                <div className="grid gap-1.5 sm:grid-cols-3">
                                    <div className="rounded-lg bg-slate-900 px-2.5 py-2 dark:bg-slate-700">
                                        <p className="text-[10px] uppercase font-bold tracking-[0.08em] text-slate-300">Total a descontar</p>
                                        <p className="mt-1 text-base font-bold text-white">{formatCurrency(totalDescontar)}</p>
                                        <p className="mt-1 text-[10px] font-medium text-slate-300">
                                            {pendienteDescontar <= 0 ? 'Sin saldo pendiente' : 'Mercaderia + adelantos + arrastre'}
                                        </p>
                                    </div>
                                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 dark:border-emerald-800/40 dark:bg-emerald-900/20">
                                        <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-emerald-700 dark:text-emerald-300">Descontado acumulado</p>
                                        <p className="mt-1 text-base font-bold text-emerald-800 dark:text-emerald-200">{formatCurrency(descuentoAplicadoTotal)}</p>
                                    </div>
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 dark:border-amber-800/40 dark:bg-amber-900/20">
                                        <p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-amber-700 dark:text-amber-300">Pendiente de descontar</p>
                                        <p className="mt-1 text-base font-bold text-amber-800 dark:text-amber-200">{formatCurrency(pendienteDescontar)}</p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                                    <div className="relative rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 pr-9 dark:border-slate-700 dark:bg-slate-800/60"><p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Consumo de mercaderia</p><p className="text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(totalMercaderia)}</p><button type="button" onClick={() => setShowConsumption(true)} aria-label="Agregar consumo de mercaderia" className="group absolute right-2 bottom-1 rounded-md px-1 text-2xl leading-none text-slate-700 transition-colors hover:bg-slate-100 hover:text-primary dark:text-slate-200 dark:hover:bg-slate-700"><span aria-hidden>+</span><span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-md bg-slate-900/95 px-2 py-1 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm opacity-0 scale-95 translate-y-1 transition-all duration-200 ease-out group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0 dark:bg-slate-200 dark:text-slate-900">Agregar nuevo</span></button></div>
                                    <div className="relative rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 pr-9 dark:border-slate-700 dark:bg-slate-800/60"><p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Adelantos</p><p className="text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(totalAdelantos)}</p><button type="button" onClick={() => setShowAdvance(true)} aria-label="Agregar adelanto" className="group absolute right-2 bottom-1 rounded-md px-1 text-2xl leading-none text-slate-700 transition-colors hover:bg-slate-100 hover:text-primary dark:text-slate-200 dark:hover:bg-slate-700"><span aria-hidden>+</span><span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-md bg-slate-900/95 px-2 py-1 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm opacity-0 scale-95 translate-y-1 transition-all duration-200 ease-out group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0 dark:bg-slate-200 dark:text-slate-900">Agregar nuevo</span></button></div>
                                    <div className="relative rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 pr-9 dark:border-slate-700 dark:bg-slate-800/60"><p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Faltas</p><p className="text-sm font-semibold text-slate-900 dark:text-white">{totalFaltasPeriodo}</p><button type="button" onClick={() => setShowAbsence(true)} aria-label="Agregar falta" className="group absolute right-2 bottom-1 rounded-md px-1 text-2xl leading-none text-slate-700 transition-colors hover:bg-slate-100 hover:text-primary dark:text-slate-200 dark:hover:bg-slate-700"><span aria-hidden>+</span><span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-md bg-slate-900/95 px-2 py-1 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm opacity-0 scale-95 translate-y-1 transition-all duration-200 ease-out group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0 dark:bg-slate-200 dark:text-slate-900">Agregar nuevo</span></button></div>
                                    <div className="relative rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 pr-9 dark:border-slate-700 dark:bg-slate-800/60"><p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Llegadas tarde</p><p className="text-sm font-semibold text-slate-900 dark:text-white">{totalLlegadasTardePeriodo}</p><button type="button" onClick={() => setShowLateArrivalConfirm(true)} aria-label="Agregar llegada tarde" className="group absolute right-2 bottom-1 rounded-md px-1 text-2xl leading-none text-slate-700 transition-colors hover:bg-slate-100 hover:text-primary dark:text-slate-200 dark:hover:bg-slate-700"><span aria-hidden>+</span><span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-md bg-slate-900/95 px-2 py-1 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm opacity-0 scale-95 translate-y-1 transition-all duration-200 ease-out group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0 dark:bg-slate-200 dark:text-slate-900">Agregar nuevo</span></button></div>
                                    <div className="relative rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 pr-9 dark:border-slate-700 dark:bg-slate-800/60"><p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Feriados</p><p className="text-sm font-semibold text-slate-900 dark:text-white">{totalFeriadosPeriodo}</p><button type="button" onClick={() => setShowFeriadoModal(true)} aria-label="Agregar feriado" className="group absolute right-2 bottom-1 rounded-md px-1 text-2xl leading-none text-slate-700 transition-colors hover:bg-slate-100 hover:text-primary dark:text-slate-200 dark:hover:bg-slate-700"><span aria-hidden>+</span><span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-md bg-slate-900/95 px-2 py-1 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm opacity-0 scale-95 translate-y-1 transition-all duration-200 ease-out group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0 dark:bg-slate-200 dark:text-slate-900">Agregar nuevo</span></button></div>
                                    <div className="relative rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 pr-9 dark:border-slate-700 dark:bg-slate-800/60"><p className="text-[10px] uppercase font-semibold tracking-[0.08em] text-slate-500 dark:text-slate-400">Vacaciones</p><p className="text-sm font-semibold text-slate-900 dark:text-white">{totalVacacionesPeriodo}</p><button type="button" onClick={() => setShowVacacionesModal(true)} aria-label="Agregar vacaciones" className="group absolute right-2 bottom-1 rounded-md px-1 text-2xl leading-none text-slate-700 transition-colors hover:bg-slate-100 hover:text-primary dark:text-slate-200 dark:hover:bg-slate-700"><span aria-hidden>+</span><span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-md bg-slate-900/95 px-2 py-1 text-[10px] font-semibold text-white shadow-md backdrop-blur-sm opacity-0 scale-95 translate-y-1 transition-all duration-200 ease-out group-hover:opacity-100 group-hover:scale-100 group-hover:translate-y-0 dark:bg-slate-200 dark:text-slate-900">Agregar nuevo</span></button></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex h-full min-h-0 flex-col rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800">
                        <div className="mb-2 flex items-center justify-between">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Historial</p>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleOpenPrintPeriodModal}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                                >
                                    <Printer className="h-3.5 w-3.5" />
                                    Imprimir PDF
                                </button>
                                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">{filteredHistory.length}</span>
                            </div>
                        </div>
                        <div className="mb-2 grid gap-2 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 ml-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">Desde</label>
                                <input
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) => setDateFrom(e.target.value)}
                                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-primary focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                                />
                            </div>
                            <div>
                                <label className="mb-1 ml-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">Hasta</label>
                                <input
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-primary focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                                />
                            </div>
                        </div>
                        <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                            {loading ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">Cargando movimientos...</p>
                            ) : previewHistory.length === 0 ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">Sin movimientos registrados.</p>
                            ) : (
                                previewHistory.map((item) => (
                                    <div key={`header-preview-${item.type}-${item.id}`} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{getHistoryItemLabel(item)}</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateDisplay(item.fecha)}</p>
                                        </div>
                                        {item.monto !== undefined ? (
                                            <span className={`text-sm font-semibold ${item.type === 'descuento' ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-300'}`}>
                                                {item.type === 'descuento' ? `-${formatCurrency(item.monto)}` : formatCurrency(item.monto)}
                                            </span>
                                        ) : (
                                            <span className="text-xs font-medium text-slate-400">-</span>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                        <button type="button" onClick={() => setShowTimelineModal(true)} className="mt-auto pt-3 w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700">
                            {"Ver m\u00E1s"}
                        </button>
                    </div>
                </div>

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
                message={`Registrar llegada tarde para ${formatNombreCompleto(empleado)} en el dia de hoy?`}
                confirmText="Registrar"
                cancelText="Cancelar"
            />


            {showTimelineModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setShowTimelineModal(false)}>
                        <div className="flex max-h-[80vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-between border-b border-slate-100 p-6 dark:border-slate-800">
                                <div>
                                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">Historial</h2>
                                    <p className="mt-0.5 text-sm text-slate-500">{filteredHistory.length} registros segun filtros</p>
                                </div>
                                <button aria-label="Cerrar timeline" onClick={() => setShowTimelineModal(false)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
                                    <X className="h-5 w-5 text-slate-500" />
                                </button>
                            </div>
                            <div className="border-b border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Filtro de historial</p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTypeFilter('all');
                                            setDateFrom('');
                                            setDateTo('');
                                        }}
                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                    >
                                        Limpiar
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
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
                                <div className="grid gap-2 sm:grid-cols-2">
                                    <div>
                                        <label className="ml-1 mb-1 block text-xs font-medium text-slate-500">Desde</label>
                                        <input
                                            type="date"
                                            value={dateFrom}
                                            onChange={(e) => setDateFrom(e.target.value)}
                                            className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="ml-1 mb-1 block text-xs font-medium text-slate-500">Hasta</label>
                                        <input
                                            type="date"
                                            value={dateTo}
                                            onChange={(e) => setDateTo(e.target.value)}
                                            className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                        />
                                    </div>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Estos filtros solo afectan el listado, no los totales de liquidacion.
                                </p>
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-2">
                                {loading ? (
                                    <div className="text-center py-8 text-slate-500">Cargando historial...</div>
                                ) : filteredHistory.length === 0 ? (
                                    <div className="text-center py-8 text-slate-500 text-sm">No hay movimientos registrados en este periodo.</div>
                                ) : (
                                    filteredHistory.map((item) => (
                                        <div key={`${item.type}-${item.id}`} className="flex items-center gap-3 rounded-lg border border-slate-100 bg-white px-3 py-2.5 dark:bg-slate-800 dark:border-slate-700">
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
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="truncate font-semibold text-sm text-slate-900 dark:text-white">
                                                        {item.type === 'consumo' ? 'Mercaderia'
                                                            : item.type === 'adelanto' ? 'Adelanto'
                                                            : item.type === 'descuento' ? 'Descuento'
                                                            : item.type === 'llegada_tarde' ? 'Llegada tarde'
                                                                : item.type === 'feriado' ? 'Feriado trabajado'
                                                                : item.type === 'vacaciones' ? 'Vacaciones'
                                                            : item.type === 'falta'
                                                                ? (item.tipo === 'falta_con_cert' ? 'Falta con certificado' : item.tipo === 'falta_sin_aviso' ? 'Falta sin aviso' : item.tipo === 'falta_art' ? 'Falta ART' : 'Falta')
                                                                : item.type}
                                                        </p>
                                                        <p className="mt-0.5 truncate pr-2 text-xs text-slate-500">
                                                            {item.type === 'falta' && item.certificado_url
                                                                ? <a href={item.certificado_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">Certificado</a>
                                                                : (item.descripcion || item.observaciones || (item.type === 'falta' ? 'Sin observaciones' : '-'))
                                                            }
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs text-slate-400 font-mono">{formatDateDisplay(item.fecha)}</span>
                                                        {item.type !== 'llegada_tarde' && item.type !== 'feriado' && item.type !== 'vacaciones' && item.type !== 'descuento' && (
                                                            <button aria-label={`Editar ${item.type}`} onClick={() => handleEditItem(item)} className="p-1 text-slate-400 hover:text-primary transition-colors" title="Editar">
                                                                <Pencil className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        <button aria-label={`Eliminar ${item.type}`} onClick={() => handleDeleteClick(item)} className="p-1 text-slate-400 hover:text-red-500 transition-colors" title="Eliminar">
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                                {item.monto !== undefined && (
                                                    <div className="mt-1 text-right">
                                                        <span className={`font-bold text-sm ${item.type === 'descuento' ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-300'}`}>
                                                            {item.type === 'descuento' ? `-${formatCurrency(item.monto)}` : formatCurrency(item.monto)}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}

            {showFeriadoModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                        <div className="mb-6 flex items-center justify-between">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Trabaja en feriado</h2>
                            <button
                                aria-label="Cerrar modal de feriado"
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
                                aria-label="Cerrar modal de vacaciones"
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
                title="Eliminar registro?"
                message="Esta accion no se puede deshacer."
                confirmText="Eliminar"
                cancelText="Cancelar"
                isDangerous={true}
            />
            {showPrintPeriodModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setShowPrintPeriodModal(false)}>
                        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-800" onClick={(e) => e.stopPropagation()}>
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Imprimir PDF de totales</h3>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                Selecciona el periodo de tiempo que deseas analizar.
                            </p>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 ml-1 block text-xs font-medium text-slate-500">Desde</label>
                                    <input
                                        type="date"
                                        value={printPeriodFrom}
                                        onChange={(e) => setPrintPeriodFrom(e.target.value)}
                                        className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 ml-1 block text-xs font-medium text-slate-500">Hasta</label>
                                    <input
                                        type="date"
                                        value={printPeriodTo}
                                        onChange={(e) => setPrintPeriodTo(e.target.value)}
                                        className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                    />
                                </div>
                            </div>
                            {printPeriodError && (
                                <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-200">
                                    {printPeriodError}
                                </p>
                            )}
                            <div className="mt-5 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPrintPeriodError('');
                                        setShowPrintPeriodModal(false);
                                    }}
                                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handlePrintHistoryPdf}
                                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
                                >
                                    Generar PDF
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
            {showLiquidarConfirm && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-800">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Confirmar liquidacion</h3>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                Se aplicara una unica liquidacion para este periodo.
                            </p>
                            <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
                                <div className="flex items-center justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">Consumo de mercaderia</span><span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(totalMercaderia)}</span></div>
                                <div className="flex items-center justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">Adelantos</span><span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(totalAdelantos)}</span></div>
                                <div className="flex items-center justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">Arrastre</span><span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(carryoverPendiente)}</span></div>
                                <div className="my-1 h-px bg-slate-200 dark:bg-slate-700" />
                                <div className="flex items-center justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">Total generado</span><span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(totalDescontar)}</span></div>
                                <div className="flex items-center justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">Monto a liquidar</span><span className="font-semibold text-emerald-700 dark:text-emerald-300">{formatCurrency(descontadoValue)}</span></div>
                                <div className="flex items-center justify-between text-sm"><span className="text-slate-600 dark:text-slate-300">Pendiente luego de liquidar</span><span className="font-semibold text-amber-700 dark:text-amber-300">{formatCurrency(pendientePostLiquidacion)}</span></div>
                            </div>
                            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                                Si queda saldo pendiente, se arrastra automaticamente al proximo periodo.
                            </p>
                            <div className="mt-5 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setShowLiquidarConfirm(false)}
                                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        setShowLiquidarConfirm(false);
                                        await handleDescontar();
                                    }}
                                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark"
                                >
                                    Continuar liquidacion
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
            {descuentoFeedback && (
                <ModalPortal>
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-800">
                            <h3 className={`text-lg font-bold ${descuentoFeedback.type === 'success' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                                {descuentoFeedback.title}
                            </h3>
                            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{descuentoFeedback.message}</p>
                            <div className="mt-5 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setDescuentoFeedback(null)}
                                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
                                >
                                    Aceptar
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalPortal>
            )}
        </div>
    );
}





