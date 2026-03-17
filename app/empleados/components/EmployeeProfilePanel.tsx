import { useEffect, useMemo, useState } from 'react';
import { X, Pizza, Wallet, AlertCircle, Clock, Pencil, Trash2, PartyPopper, Sun, CheckCircle2, Printer } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { getInitials, formatNombreCompleto, formatDateDisplay } from '../utils';
import { getOrCreateOpenPeriodo, getPeriodoLiquidacionRange, getPeriodoRangeByMonthYearConfigured } from '@/lib/empleadosPeriodos';
import ConsumptionModal from './ConsumptionModal';
import AdvanceModal from './AdvanceModal';
import AbsenceModal from './AbsenceModal';
import LateArrivalModal from './LateArrivalModal';
import ConfirmationModal from '@/components/ConfirmationModal';
import ModalPortal from '@/components/ModalPortal';

interface EmployeeProfilePanelProps {
    empleado: any;
    onClose: () => void;
    onEdit?: (empleado: any) => void;
    onDelete?: (id: string) => void;
    onDataChange?: () => void;
    onShowToast?: (message: string, type: 'success' | 'error' | 'info') => void;
    canLiquidarVacaciones?: boolean;
}

const MONTH_FORMATTER = new Intl.DateTimeFormat('es-AR', { month: 'long' });
const MONTH_NAMES = Array.from({ length: 12 }, (_, month) => {
    const name = MONTH_FORMATTER.format(new Date(2026, month, 1));
    return name.charAt(0).toUpperCase() + name.slice(1);
});

function parseYearMonth(isoDate: string) {
    const [yearRaw, monthRaw] = isoDate.split('-');
    const year = Number(yearRaw);
    const month = Number(monthRaw) - 1;
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 0 || month > 11) {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth() };
    }
    return { year, month };
}

function toIsoDate(year: number, monthZeroBased: number, day: number) {
    return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getCalendarMonthRange(year: number, monthZeroBased: number) {
    const lastDay = new Date(year, monthZeroBased + 1, 0).getDate();
    return {
        from: toIsoDate(year, monthZeroBased, 1),
        to: toIsoDate(year, monthZeroBased, lastDay),
    };
}

function normalizeDateOnly(value: string | null | undefined) {
    if (!value) return '';
    return String(value).split('T')[0];
}

function getInclusiveDays(start: string, end: string) {
    const startDate = new Date(`${start}T00:00:00`);
    const endDate = new Date(`${end}T00:00:00`);
    const diff = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
    return Math.max(1, Math.floor(diff) + 1);
}

function resolveItemRange(item: any) {
    const start = normalizeDateOnly(item?.fecha);
    if (!start) return null;
    const endRaw = normalizeDateOnly(item?.fecha_hasta);
    const end = endRaw && endRaw >= start ? endRaw : start;
    return { start, end };
}

function overlapsDateRange(item: any, from?: string, to?: string) {
    const itemRange = resolveItemRange(item);
    if (!itemRange) return false;
    if (from && itemRange.end < from) return false;
    if (to && itemRange.start > to) return false;
    return true;
}

export default function EmployeeProfilePanel({
    empleado,
    onClose,
    onEdit,
    onDelete,
    onDataChange,
    onShowToast,
    canLiquidarVacaciones = false,
}: EmployeeProfilePanelProps) {
    const showToast = onShowToast ?? (() => undefined);
    const initialPeriodo = getPeriodoLiquidacionRange();
    const initialPeriodEnd = parseYearMonth(initialPeriodo.fecha_fin);
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [dateFrom, setDateFrom] = useState(initialPeriodo.fecha_inicio);
    const [dateTo, setDateTo] = useState(initialPeriodo.fecha_fin);
    const [periodMonth, setPeriodMonth] = useState(initialPeriodEnd.month);
    const [periodYear, setPeriodYear] = useState(initialPeriodEnd.year);
    const [typeFilter, setTypeFilter] = useState<'all' | 'consumo' | 'adelanto' | 'descuento' | 'falta' | 'llegada_tarde' | 'feriado' | 'vacaciones' | 'liquidacion_vacaciones'>('all');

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
    const [showLiquidarVacacionesModal, setShowLiquidarVacacionesModal] = useState(false);
    const [liquidarVacacionesSeleccionKey, setLiquidarVacacionesSeleccionKey] = useState('');
    const [liquidarVacacionesMonto, setLiquidarVacacionesMonto] = useState('');
    const [liquidarVacacionesObs, setLiquidarVacacionesObs] = useState('');
    const [liquidarVacacionesSaving, setLiquidarVacacionesSaving] = useState(false);
    const [showTimelineModal, setShowTimelineModal] = useState(false);
    const [showPrintPeriodModal, setShowPrintPeriodModal] = useState(false);
    const [printPeriodFrom, setPrintPeriodFrom] = useState(initialPeriodo.fecha_inicio);
    const [printPeriodTo, setPrintPeriodTo] = useState(initialPeriodo.fecha_fin);
    const [printPeriodMonth, setPrintPeriodMonth] = useState(initialPeriodEnd.month);
    const [printPeriodYear, setPrintPeriodYear] = useState(initialPeriodEnd.year);
    const [printPeriodError, setPrintPeriodError] = useState('');

    // Confirmation Modal state
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<any>(null);

    const [editingItem, setEditingItem] = useState<any>(null);
    const [presentismoStatus, setPresentismoStatus] = useState<'con' | 'sin'>('con');
    const [planillaId, setPlanillaId] = useState<string | null>(null);
    const [descontadoInput, setDescontadoInput] = useState('');
    const [carryoverPendiente, setCarryoverPendiente] = useState(0);
    const [periodoAbiertoRange, setPeriodoAbiertoRange] = useState<{ fecha_inicio: string; fecha_fin: string } | null>(null);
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

            const periodoAbierto = await getOrCreateOpenPeriodo();

            if (periodoAbierto?.id) {
                setPeriodoAbiertoRange({
                    fecha_inicio: String(periodoAbierto.fecha_inicio),
                    fecha_fin: String(periodoAbierto.fecha_fin),
                });
                const { data: planillaData } = await (supabase as any)
                    .from('empleados_planillas')
                    .select('id')
                    .eq('empleado_id', empleado.id)
                    .eq('periodo_id', periodoAbierto.id)
                    .maybeSingle();
                setPlanillaId(planillaData?.id ?? null);
                setDescontadoInput('');
            } else {
                setPeriodoAbiertoRange(null);
                setPlanillaId(null);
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
                    type: String(v.tipo || '').toLowerCase().includes('descuento')
                        ? 'descuento'
                        : String(v.tipo || '').toLowerCase().includes('vacaciones')
                            ? 'liquidacion_vacaciones'
                            : 'adelanto'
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
            const today = new Date().toISOString().split('T')[0];
            if (editingItem?.type === 'feriado') {
                setFeriadoFecha(editingItem.fecha || today);
            } else {
                setFeriadoFecha(today);
            }
        }
    }, [showFeriadoModal, editingItem]);

    useEffect(() => {
        if (showVacacionesModal) {
            const today = new Date().toISOString().split('T')[0];
            if (editingItem?.type === 'vacaciones') {
                setVacacionesDesde(editingItem.fecha || today);
                setVacacionesHasta(editingItem.fecha_hasta || editingItem.fecha || today);
            } else {
                setVacacionesDesde(today);
                setVacacionesHasta(today);
            }
        }
    }, [showVacacionesModal, editingItem]);

    useEffect(() => {
        void (async () => {
            try {
                const range = await getPeriodoRangeByMonthYearConfigured(periodYear, periodMonth + 1);
                if (range) {
                    setDateFrom(range.from);
                    setDateTo(range.to);
                    return;
                }
                const fallback = getCalendarMonthRange(periodYear, periodMonth);
                setDateFrom(fallback.from);
                setDateTo(fallback.to);
            } catch (error) {
                console.error('Error resolviendo periodo configurable:', error);
            }
        })();
    }, [periodMonth, periodYear]);

    useEffect(() => {
        void (async () => {
            try {
                const range = await getPeriodoRangeByMonthYearConfigured(printPeriodYear, printPeriodMonth + 1);
                if (range) {
                    setPrintPeriodFrom(range.from);
                    setPrintPeriodTo(range.to);
                    return;
                }
                const fallback = getCalendarMonthRange(printPeriodYear, printPeriodMonth);
                setPrintPeriodFrom(fallback.from);
                setPrintPeriodTo(fallback.to);
            } catch (error) {
                console.error('Error resolviendo periodo configurable de impresion:', error);
            }
        })();
    }, [printPeriodMonth, printPeriodYear]);

    useEffect(() => {
        let active = true;
        void (async () => {
            try {
                const { data: periodosPreviosRaw, error: previousPeriodsError } = await (supabase as any)
                    .from('empleados_periodos')
                    .select('id, fecha_inicio, fecha_fin')
                    .lte('fecha_fin', dateFrom)
                    .order('fecha_fin', { ascending: false })
                    .limit(24);
                if (previousPeriodsError) throw previousPeriodsError;
                if (!active) return;

                const periodosPrevios = (periodosPreviosRaw || []).filter((periodo: any) => {
                    const fechaInicio = String(periodo?.fecha_inicio || '');
                    const fechaFin = String(periodo?.fecha_fin || '');
                    if (!fechaInicio || !fechaFin) return false;
                    return fechaFin < dateFrom || (fechaFin === dateFrom && fechaInicio < dateFrom);
                });

                const periodosPreviosIds = periodosPrevios
                    .map((periodo: any) => String(periodo?.id || ''))
                    .filter(Boolean);

                let planillasPreviasRaw: any[] = [];
                if (periodosPreviosIds.length > 0) {
                    const { data, error: previousPlanillasError } = await (supabase as any)
                        .from('empleados_planillas')
                        .select('periodo_id, deuda_final, descuento_aplicado, created_at')
                        .eq('empleado_id', empleado.id)
                        .in('periodo_id', periodosPreviosIds)
                        .order('created_at', { ascending: false });
                    if (previousPlanillasError) throw previousPlanillasError;
                    if (!active) return;
                    planillasPreviasRaw = data || [];
                }

                const planillaPorPeriodo = new Map<string, any>();
                for (const planilla of planillasPreviasRaw || []) {
                    const periodoId = String(planilla?.periodo_id || '');
                    if (!periodoId || planillaPorPeriodo.has(periodoId)) continue;
                    planillaPorPeriodo.set(periodoId, planilla);
                }

                let deudaArrastrePlanilla = 0;
                for (const periodo of periodosPrevios) {
                    const periodoId = String(periodo?.id || '');
                    if (!periodoId) continue;
                    const planilla = planillaPorPeriodo.get(periodoId);
                    if (!planilla) continue;
                    deudaArrastrePlanilla = Math.max(Number(planilla?.deuda_final || 0), 0);
                    break;
                }

                let previousRange: { from: string; to: string } | null = null;
                const ultimoPeriodoPrevio = periodosPrevios[0];
                const ultimoInicio = normalizeDateOnly(String(ultimoPeriodoPrevio?.fecha_inicio || ''));
                const ultimoFin = normalizeDateOnly(String(ultimoPeriodoPrevio?.fecha_fin || ''));

                if (ultimoInicio && ultimoFin && ultimoInicio <= ultimoFin) {
                    previousRange = { from: ultimoInicio, to: ultimoFin };
                } else {
                    const selectedPeriodStart = new Date(`${dateFrom}T00:00:00`);
                    if (!Number.isNaN(selectedPeriodStart.getTime())) {
                        const previousAnchor = new Date(selectedPeriodStart);
                        previousAnchor.setDate(previousAnchor.getDate() - 1);
                        const prevYear = previousAnchor.getFullYear();
                        const prevMonth = previousAnchor.getMonth();

                        const configuredPreviousRange = await getPeriodoRangeByMonthYearConfigured(prevYear, prevMonth + 1);
                        const fallbackPreviousRange = getCalendarMonthRange(prevYear, prevMonth);
                        previousRange = configuredPreviousRange
                            ? { from: configuredPreviousRange.from, to: configuredPreviousRange.to }
                            : fallbackPreviousRange;
                    }
                }

                let deudaArrastreMovimientos = 0;
                if (previousRange) {
                    let totalMercaderiaPrevio = 0;
                    let totalAdelantosPrevio = 0;
                    let totalDescuentosPrevio = 0;

                    for (const item of history) {
                        if (!overlapsDateRange(item, previousRange.from, previousRange.to)) continue;
                        const monto = Number(item?.monto) || 0;
                        if (item?.type === 'consumo') {
                            totalMercaderiaPrevio += monto;
                            continue;
                        }
                        if (item?.type === 'descuento') {
                            totalDescuentosPrevio += monto;
                            continue;
                        }
                        if (item?.type === 'adelanto') {
                            totalAdelantosPrevio += monto;
                        }
                    }

                    // Si el periodo previo tiene planilla, usar descuento_aplicado (autoritativo)
                    // en vez de descuentos por fecha (que falla si se liquida fuera del rango).
                    const ultimoPeriodoPrevioId = String(periodosPrevios[0]?.id || '');
                    const planillaUltimoPeriodo = ultimoPeriodoPrevioId
                        ? planillaPorPeriodo.get(ultimoPeriodoPrevioId)
                        : null;
                    const descuentosReales = planillaUltimoPeriodo
                        ? Number(planillaUltimoPeriodo.descuento_aplicado || 0)
                        : totalDescuentosPrevio;

                    deudaArrastreMovimientos = Math.max(
                        totalMercaderiaPrevio + totalAdelantosPrevio - descuentosReales,
                        0
                    );
                }

                setCarryoverPendiente(Math.max(deudaArrastrePlanilla, deudaArrastreMovimientos));
            } catch (error) {
                console.error('Error fetching carryover for selected period:', error);
                if (active) setCarryoverPendiente(0);
            }
        })();
        return () => {
            active = false;
        };
    }, [empleado.id, dateFrom, dateTo, history]);

    const handleDeleteClick = (item: any) => {
        setItemToDelete(item);
        setShowDeleteConfirm(true);
    };

    const handleConfirmDelete = async () => {
        if (!itemToDelete) return;

        let table = '';
        if (itemToDelete.type === 'consumo') table = 'empleados_consumos';
        else if (itemToDelete.type === 'adelanto' || itemToDelete.type === 'descuento' || itemToDelete.type === 'liquidacion_vacaciones') table = 'empleados_vales';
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
        else if (item.type === 'adelanto' || item.type === 'descuento') setShowAdvance(true);
        else if (item.type === 'liquidacion_vacaciones') setShowLiquidarVacacionesModal(true);
        else if (item.type === 'falta') setShowAbsence(true);
        else if (item.type === 'llegada_tarde') setShowLateArrivalConfirm(true);
        else if (item.type === 'feriado') setShowFeriadoModal(true);
        else if (item.type === 'vacaciones') setShowVacacionesModal(true);
    };

    const handleCloseModal = (setter: any) => {
        setter(false);
        setEditingItem(null);
    };

    const handleRegistrarFeriado = async () => {
        if (!feriadoFecha) {
            showToast('Selecciona una fecha.', 'error');
            return;
        }

        setFeriadoSaving(true);
        try {
            const periodData = await getOrCreateOpenPeriodo();

            let error;
            if (editingItem?.id && editingItem?.type === 'feriado') {
                const { error: updateError } = await (supabase as any)
                    .from('empleados_planilla_dias')
                    .update({ fecha: feriadoFecha })
                    .eq('id', editingItem.id);
                error = updateError;
            } else {
                const { error: insertError } = await (supabase as any)
                    .from('empleados_planilla_dias')
                    .insert([{
                        empleado_id: empleado.id,
                        fecha: feriadoFecha,
                        tipo: 'feriado',
                        trabajado: true,
                        periodo_id: periodData.id,
                    }]);
                error = insertError;
            }

            if (error) throw error;
            showToast(editingItem?.type === 'feriado' ? 'Feriado actualizado' : 'Feriado registrado', 'success');
            setShowFeriadoModal(false);
            setEditingItem(null);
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
            const periodData = await getOrCreateOpenPeriodo();

            let error;
            if (editingItem?.id && editingItem?.type === 'vacaciones') {
                const { error: updateError } = await (supabase as any)
                    .from('empleados_planilla_dias')
                    .update({
                        fecha: vacacionesDesde,
                        fecha_hasta: vacacionesHasta,
                    })
                    .eq('id', editingItem.id);
                error = updateError;
            } else {
                const { data: existingVacaciones, error: existingVacacionesError } = await (supabase as any)
                    .from('empleados_planilla_dias')
                    .select('id, fecha, fecha_hasta')
                    .eq('empleado_id', empleado.id)
                    .eq('tipo', 'vacaciones')
                    .lte('fecha', vacacionesHasta);

                if (existingVacacionesError) throw existingVacacionesError;

                const overlaps = (existingVacaciones || []).filter((row: any) => {
                    const start = normalizeDateOnly(row?.fecha);
                    const end = normalizeDateOnly(row?.fecha_hasta) || start;
                    if (!start || !end) return false;
                    return start <= vacacionesHasta && end >= vacacionesDesde;
                });

                if (overlaps.length > 0) {
                    const mergedStart = [vacacionesDesde, ...overlaps.map((row: any) => normalizeDateOnly(row?.fecha))]
                        .filter(Boolean)
                        .sort((a, b) => a.localeCompare(b))[0];
                    const mergedEnd = [vacacionesHasta, ...overlaps.map((row: any) => normalizeDateOnly(row?.fecha_hasta) || normalizeDateOnly(row?.fecha))]
                        .filter(Boolean)
                        .sort((a, b) => b.localeCompare(a))[0];

                    const ordered = [...overlaps].sort((a: any, b: any) =>
                        String(a?.fecha || '').localeCompare(String(b?.fecha || ''))
                    );
                    const target = ordered[0];
                    const restIds = ordered.slice(1).map((row: any) => row.id).filter(Boolean);

                    const { error: mergeError } = await (supabase as any)
                        .from('empleados_planilla_dias')
                        .update({
                            fecha: mergedStart,
                            fecha_hasta: mergedEnd,
                            tipo: 'vacaciones',
                            trabajado: true,
                            periodo_id: periodData.id,
                        })
                        .eq('id', target.id);
                    if (mergeError) throw mergeError;

                    if (restIds.length > 0) {
                        const { error: deleteError } = await (supabase as any)
                            .from('empleados_planilla_dias')
                            .delete()
                            .in('id', restIds);
                        if (deleteError) throw deleteError;
                    }

                    await handleDataSuccess();
                    showToast('Vacaciones registradas', 'success');
                    setShowVacacionesModal(false);
                    setEditingItem(null);
                    return;
                }

                const payload = [{
                    empleado_id: empleado.id,
                    fecha: vacacionesDesde,
                    fecha_hasta: vacacionesHasta,
                    tipo: 'vacaciones',
                    trabajado: true,
                    periodo_id: periodData.id,
                }];

                const { error: insertError } = await (supabase as any)
                    .from('empleados_planilla_dias')
                    .insert(payload);
                error = insertError;
            }

            if (error) throw error;

            showToast(editingItem?.type === 'vacaciones' ? 'Vacaciones actualizadas' : 'Vacaciones registradas', 'success');
            setShowVacacionesModal(false);
            setEditingItem(null);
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

            const periodData = await getOrCreateOpenPeriodo();

            const { data: descuentosRegistrados, error: descuentosRegistradosError } = await (supabase as any)
                .from('empleados_vales')
                .select('monto')
                .eq('empleado_id', empleado.id)
                .ilike('tipo', '%descuento%')
                .gte('fecha', periodData.fecha_inicio)
                .lte('fecha', periodData.fecha_fin);
            if (descuentosRegistradosError) throw descuentosRegistradosError;

            const totalDescuentosRegistrados = (descuentosRegistrados || [])
                .reduce((acc: number, row: any) => acc + (Number(row?.monto) || 0), 0);
            if ((descuentosRegistrados || []).length > 0) {
                throw new Error('La liquidacion de este periodo ya fue realizada.');
            }
            const descuentoAplicadoActual = totalDescuentosRegistrados;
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

            setDescontadoInput('');
            if (descuentoInsertado?.id) {
                setHistory((prev) => {
                    const exists = prev.some((item) => item.id === descuentoInsertado.id && item.type === 'descuento');
                    if (exists) return prev;
                    return [{ ...descuentoInsertado, type: 'descuento' }, ...prev];
                });
            }
            setTypeFilter('all');
            const parsed = parseYearMonth(periodData.fecha_fin);
            setPeriodMonth(parsed.month);
            setPeriodYear(parsed.year);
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
        if (!selectedPeriodIsOpenPeriod) {
            setDescuentoFeedback({
                type: 'error',
                title: 'Periodo solo lectura',
                message: 'Para registrar una liquidacion, vuelve al periodo en curso.',
            });
            return;
        }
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
            if (!overlapsDateRange(item, dateFrom, dateTo)) return false;
            return true;
        });
    }, [history, dateFrom, dateTo, typeFilter]);

    const periodHistory = useMemo(() => {
        return history.filter((item) => overlapsDateRange(item, dateFrom, dateTo));
    }, [history, dateFrom, dateTo]);

    const totalMercaderia = useMemo(() => {
        return periodHistory.filter(i => i.type === 'consumo').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [periodHistory]);

    const totalAdelantos = useMemo(() => {
        return periodHistory.filter(i => i.type === 'adelanto').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [periodHistory]);
    const totalDescuentosPeriodo = useMemo(() => {
        return periodHistory.filter(i => i.type === 'descuento').reduce((acc, i) => acc + (Number(i.monto) || 0), 0);
    }, [periodHistory]);

    const totalGeneradoMes = totalMercaderia + totalAdelantos;
    const totalDescontar = totalGeneradoMes + carryoverPendiente;
    const descuentoAplicadoTotal = totalDescuentosPeriodo;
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
    const selectedPeriodIsOpenPeriod = useMemo(() => {
        if (!periodoAbiertoRange) return true;
        return dateFrom === periodoAbiertoRange.fecha_inicio && dateTo === periodoAbiertoRange.fecha_fin;
    }, [periodoAbiertoRange, dateFrom, dateTo]);
    const getHistoryItemLabel = (item: any) => {
        if (item.type === 'consumo') return 'Consumo de mercaderia';
        if (item.type === 'adelanto') return 'Adelanto';
        if (item.type === 'descuento') return 'Descuento';
        if (item.type === 'liquidacion_vacaciones') return 'Liquidacion vacaciones';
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

    const getItemDateIso = (item: any) => {
        const raw = item?.fecha || item?.created_at;
        if (!raw) return '';
        const dateOnly = normalizeDateOnly(raw);
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return dateOnly;
        const parsed = new Date(raw);
        if (Number.isNaN(parsed.getTime())) return '';
        return parsed.toISOString().split('T')[0];
    };

    const getHistoryDateLabel = (item: any) => {
        const desde = getItemDateIso(item);
        if (!desde) return '-';
        const hastaRaw = normalizeDateOnly(item?.fecha_hasta);
        const hasta = hastaRaw && hastaRaw >= desde ? hastaRaw : '';
        if (hasta && hasta !== desde) {
            return `${formatDateDisplay(desde)} → ${formatDateDisplay(hasta)}`;
        }
        return formatDateDisplay(desde);
    };

    const parseVacationRangeFromDescription = (descripcion: string) => {
        const match = String(descripcion || '').match(/\[desde=(\d{4}-\d{2}-\d{2})\].*\[hasta=(\d{4}-\d{2}-\d{2})\]/i);
        if (!match) return null;
        return { desde: match[1], hasta: match[2], key: `${match[1]}|${match[2]}` };
    };

    const vacacionesLiquidadasKeys = useMemo(() => {
        const keys = new Set<string>();
        history.forEach((item) => {
            const tipoRaw = String(item?.tipo || '').toLowerCase();
            if (!tipoRaw.includes('vacaciones')) return;
            const descripcion = String(item?.descripcion || '');
            const match = descripcion.match(/\[desde=(\d{4}-\d{2}-\d{2})\].*\[hasta=(\d{4}-\d{2}-\d{2})\]/i);
            if (!match) return;
            keys.add(`${match[1]}|${match[2]}`);
        });
        return keys;
    }, [history]);

    const vacacionesCreadasOpciones = useMemo(() => {
        const rangesMap = new Map<string, { desde: string; hasta: string; dias: number }>();
        history
            .filter((item) => item.type === 'vacaciones')
            .forEach((item) => {
                const desde = getItemDateIso(item);
                if (!desde) return;
                const hastaRaw = normalizeDateOnly(item?.fecha_hasta);
                const hasta = hastaRaw && hastaRaw >= desde ? hastaRaw : desde;
                const key = `${desde}|${hasta}`;
                if (rangesMap.has(key)) return;
                rangesMap.set(key, {
                    desde,
                    hasta,
                    dias: getInclusiveDays(desde, hasta),
                });
            });

        if (!rangesMap.size) return [] as Array<{
            key: string;
            desde: string;
            hasta: string;
            dias: number;
            liquidada: boolean;
            label: string;
        }>;

        return Array.from(rangesMap.values())
            .sort((a, b) => a.desde.localeCompare(b.desde))
            .map((range) => {
            const key = `${range.desde}|${range.hasta}`;
            const liquidada = vacacionesLiquidadasKeys.has(key);
            return {
                key,
                desde: range.desde,
                hasta: range.hasta,
                dias: range.dias,
                liquidada,
                label: `${formatDateDisplay(range.desde)} - ${formatDateDisplay(range.hasta)} (${range.dias} dia${range.dias === 1 ? '' : 's'})`,
            };
        });
    }, [history, vacacionesLiquidadasKeys]);

    const vacacionesPendientesLiquidar = useMemo(
        () => vacacionesCreadasOpciones.filter((item) => !item.liquidada),
        [vacacionesCreadasOpciones]
    );

    const vacacionSeleccionada = useMemo(() => {
        const source = editingItem?.type === 'liquidacion_vacaciones' ? vacacionesCreadasOpciones : vacacionesPendientesLiquidar;
        return source.find((item) => item.key === liquidarVacacionesSeleccionKey) ?? null;
    }, [vacacionesPendientesLiquidar, vacacionesCreadasOpciones, liquidarVacacionesSeleccionKey, editingItem]);

    useEffect(() => {
        if (!showLiquidarVacacionesModal) return;
        if (editingItem?.type === 'liquidacion_vacaciones') {
            const parsed = parseVacationRangeFromDescription(String(editingItem.descripcion || ''));
            setLiquidarVacacionesSeleccionKey(parsed?.key ?? '');
            setLiquidarVacacionesMonto(String(Number(editingItem.monto || 0)));
            setLiquidarVacacionesObs('');
            return;
        }
        const firstPending = vacacionesPendientesLiquidar[0];
        setLiquidarVacacionesSeleccionKey(firstPending?.key ?? '');
        setLiquidarVacacionesMonto('');
        setLiquidarVacacionesObs('');
    }, [showLiquidarVacacionesModal, vacacionesPendientesLiquidar, editingItem]);

    const handleOpenPrintPeriodModal = () => {
        setPrintPeriodMonth(periodMonth);
        setPrintPeriodYear(periodYear);
        setPrintPeriodFrom(dateFrom);
        setPrintPeriodTo(dateTo);
        setPrintPeriodError('');
        setShowPrintPeriodModal(true);
    };

    const handleLiquidarVacaciones = async () => {
        if (!canLiquidarVacaciones) {
            showToast('Solo admin o desarrollador puede liquidar vacaciones.', 'error');
            return;
        }
        if (!vacacionesCreadasOpciones.length) {
            showToast('Primero debes crear vacaciones.', 'error');
            return;
        }
        if (!vacacionesPendientesLiquidar.length && editingItem?.type !== 'liquidacion_vacaciones') {
            showToast('No hay vacaciones pendientes para liquidar.', 'info');
            return;
        }
        if (!vacacionSeleccionada) {
            showToast('Selecciona una vacacion para liquidar.', 'error');
            return;
        }
        const monto = Number(liquidarVacacionesMonto);
        if (!Number.isFinite(monto) || monto <= 0) {
            showToast('Ingresa un monto en pesos mayor a 0.', 'error');
            return;
        }

        setLiquidarVacacionesSaving(true);
        try {
            const periodData = await getOrCreateOpenPeriodo();

            const detalle = `Liquidacion vacaciones (${formatDateDisplay(vacacionSeleccionada.desde)} - ${formatDateDisplay(vacacionSeleccionada.hasta)}) [desde=${vacacionSeleccionada.desde}] [hasta=${vacacionSeleccionada.hasta}]`;
            const descripcion = liquidarVacacionesObs.trim()
                ? `${detalle} - ${liquidarVacacionesObs.trim()}`
                : detalle;

            if (editingItem?.type === 'liquidacion_vacaciones' && editingItem?.id) {
                const { error: updateError } = await (supabase as any)
                    .from('empleados_vales')
                    .update({
                        monto,
                        descripcion,
                        tipo: 'vacaciones',
                    })
                    .eq('id', editingItem.id);
                if (updateError) throw updateError;
                showToast('Liquidacion de vacaciones actualizada.', 'success');
            } else {
                const { data: existing, error: existingError } = await (supabase as any)
                    .from('empleados_vales')
                    .select('id')
                    .eq('empleado_id', empleado.id)
                    .ilike('tipo', '%vacaciones%')
                    .ilike('descripcion', `%desde=${vacacionSeleccionada.desde}%`)
                    .ilike('descripcion', `%hasta=${vacacionSeleccionada.hasta}%`)
                    .limit(1);
                if (existingError) throw existingError;
                if (Array.isArray(existing) && existing.length > 0) {
                    throw new Error('Ya existe una liquidacion de vacaciones para ese rango.');
                }

                const { error: insertError } = await (supabase as any)
                    .from('empleados_vales')
                    .insert([{
                        empleado_id: empleado.id,
                        periodo_id: periodData.id,
                        fecha: new Date().toISOString().split('T')[0],
                        monto,
                        tipo: 'vacaciones',
                        descripcion,
                    }]);
                if (insertError) throw insertError;
                showToast('Vacaciones liquidadas.', 'success');
            }

            setShowLiquidarVacacionesModal(false);
            setEditingItem(null);
            await handleDataSuccess();
        } catch (error: any) {
            console.error('Error liquidando vacaciones:', error);
            showToast(error?.message || 'No se pudo liquidar vacaciones.', 'error');
        } finally {
            setLiquidarVacacionesSaving(false);
        }
    };

    const handlePrintHistoryPdf = async () => {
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
        const faltasConCert = periodHistory.filter((item) => item.type === 'falta' && item.tipo === 'falta_con_cert').length;
        const faltasSinCert = periodHistory.filter((item) =>
            item.type === 'falta' && (item.tipo === 'falta_sin_cert' || item.tipo === 'falta_sin_aviso')
        ).length;
        const art = periodHistory.filter((item) => item.type === 'falta' && item.tipo === 'falta_art').length;
        const llegadasTarde = periodHistory.filter((item) => item.type === 'llegada_tarde').length;
        const feriados = periodHistory.filter((item) => item.type === 'feriado').length;
        const vacaciones = periodHistory.filter((item) => item.type === 'vacaciones').length;
        const vacacionesFechas = periodHistory
            .filter((item) => item.type === 'vacaciones')
            .map((item) => getItemDateIso(item))
            .filter(Boolean) as string[];
        const vacacionesOrdenadas = [...new Set(vacacionesFechas)].sort((a, b) => a.localeCompare(b));
        const vacacionesDetalle = vacacionesOrdenadas.length
            ? `Desde ${formatDateDisplay(vacacionesOrdenadas[0])} hasta ${formatDateDisplay(vacacionesOrdenadas[vacacionesOrdenadas.length - 1])}`
            : '-';
        const totalFaltas = faltasConCert + faltasSinCert + art;
        const presentismo: 'SI' | 'NO' = totalFaltas < 1 && llegadasTarde < 3 ? 'SI' : 'NO';

        const row = {
            empleado: formatNombreCompleto(empleado),
            totalGenerado: totalConsumo + totalAdelanto,
            totalDescontado: totalDescuento,
            faltasConCert,
            faltasSinCert,
            art,
            presentismo,
            llegadasTarde,
            feriados,
            vacaciones,
            vacacionesDetalle,
        };
        const records = periodHistory
            .slice()
            .sort((a, b) => new Date(a.fecha || a.created_at || 0).getTime() - new Date(b.fecha || b.created_at || 0).getTime())
            .map((item) => ({
                empleado: row.empleado,
                fecha: formatDateDisplay(getItemDateIso(item) || (item.fecha || item.created_at || '')),
                tipo: getHistoryItemLabel(item),
                detalle: item.descripcion || item.observaciones || (item.type === 'falta' && item.certificado_url ? 'Con certificado adjunto' : '-'),
                monto: item.monto !== undefined && item.monto !== null ? Number(item.monto) : null,
            }));

        try {
            const response = await fetch('/api/reportes/empleados/pdf', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    period: `${formatDateDisplay(printPeriodFrom)} - ${formatDateDisplay(printPeriodTo)}`,
                    generatedAt: new Date().toLocaleString('es-AR'),
                    rows: [row],
                    totals: {
                        totalGenerado: row.totalGenerado,
                        totalDescontado: row.totalDescontado,
                        faltasConCert: row.faltasConCert,
                        faltasSinCert: row.faltasSinCert,
                        art: row.art,
                        llegadasTarde: row.llegadasTarde,
                        feriados: row.feriados,
                        vacaciones: row.vacaciones,
                    },
                    records,
                }),
            });

            if (!response.ok) {
                throw new Error('No se pudo generar el reporte PDF.');
            }

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const iframe = document.createElement('iframe');
            iframe.style.position = 'fixed';
            iframe.style.right = '0';
            iframe.style.bottom = '0';
            iframe.style.width = '0';
            iframe.style.height = '0';
            iframe.style.border = '0';
            iframe.style.opacity = '0';
            iframe.setAttribute('aria-hidden', 'true');
            iframe.src = url;
            document.body.appendChild(iframe);

            const cleanup = () => {
                if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
                URL.revokeObjectURL(url);
            };

            iframe.onload = () => {
                try {
                    iframe.contentWindow?.focus();
                    iframe.contentWindow?.print();
                } catch (error) {
                    console.error('No se pudo abrir el dialogo de impresion automaticamente:', error);
                } finally {
                    setTimeout(cleanup, 4000);
                }
            };

            setTimeout(cleanup, 30000);
            setShowPrintPeriodModal(false);
        } catch (error: any) {
            console.error('Error printing employee report:', error);
            setPrintPeriodError(error?.message || 'No se pudo generar el reporte.');
            showToast(error?.message || 'No se pudo generar el reporte.', 'error');
        }
    };

    const quickActionCards = [
        {
            key: 'consumo',
            title: 'Mercaderia',
            value: formatCurrency(totalMercaderia),
            helper: 'Consumo del mes',
            onAdd: () => setShowConsumption(true),
            ariaLabel: 'Agregar consumo de mercaderia',
        },
        {
            key: 'adelanto',
            title: 'Adelantos',
            value: formatCurrency(totalAdelantos),
            helper: 'Adelantos del mes',
            onAdd: () => setShowAdvance(true),
            ariaLabel: 'Agregar adelanto',
        },
        {
            key: 'faltas',
            title: 'Faltas',
            value: String(totalFaltasPeriodo),
            helper: 'Total del mes',
            onAdd: () => setShowAbsence(true),
            ariaLabel: 'Agregar falta',
        },
        {
            key: 'tardes',
            title: 'Llegadas tarde',
            value: String(totalLlegadasTardePeriodo),
            helper: 'Total del mes',
            onAdd: () => setShowLateArrivalConfirm(true),
            ariaLabel: 'Agregar llegada tarde',
        },
        {
            key: 'feriados',
            title: 'Feriados',
            value: String(totalFeriadosPeriodo),
            helper: 'Total del mes',
            onAdd: () => setShowFeriadoModal(true),
            ariaLabel: 'Agregar feriado',
        },
        {
            key: 'vacaciones',
            title: 'Vacaciones',
            value: String(totalVacacionesPeriodo),
            helper: 'Total del periodo',
            onAdd: () => setShowVacacionesModal(true),
            ariaLabel: 'Agregar vacaciones',
        },
    ] as const;

    const legajoDisplay = empleado.legajo || '-';
    const puestoDisplay = empleado.lugar_trabajo || 'Sin asignar';
    const presentismoDisplay = presentismoStatus === 'sin' ? 'Sin presentismo' : 'Con presentismo';
    const periodoSeleccionadoLabel = `${MONTH_NAMES[periodMonth]} ${periodYear}`;

    return (
        <div className="flex h-full max-h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3 pt-1.5 xl:overflow-hidden">
                <div className="mb-1 flex flex-wrap items-center justify-end gap-1">
                    <button
                        aria-label="Editar empleado"
                        onClick={() => onEdit?.(empleado)}
                        disabled={!onEdit}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 transition-colors hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        title={onEdit ? 'Editar' : 'Sin permiso para editar'}
                    >
                        <Pencil className="h-4 w-4" />
                    </button>
                    <button
                        aria-label="Eliminar empleado"
                        onClick={() => onDelete?.(empleado.id)}
                        disabled={!onDelete}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        title={onDelete ? 'Eliminar' : 'Sin permiso para eliminar'}
                    >
                        <Trash2 className="h-4 w-4" />
                    </button>
                    <button
                        aria-label="Cerrar perfil de empleado"
                        onClick={onClose}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="flex flex-col gap-2 xl:flex-1 xl:min-h-0 xl:flex-row">
                    <section className="flex min-w-0 flex-col gap-1.5 xl:h-full xl:w-[54%] xl:min-h-0">
                        <article className="rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800/30">
                            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
                                <div className="flex min-w-0 items-start gap-2.5">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white bg-slate-100 text-xs font-bold text-slate-500 shadow-sm">
                                        {empleado.foto_url ? (
                                            <img src={empleado.foto_url} alt="Avatar" className="h-full w-full object-cover" />
                                        ) : (
                                            getInitials(formatNombreCompleto(empleado))
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <h2 className="truncate text-[1.5rem] font-bold leading-tight text-slate-900 dark:text-white">{formatNombreCompleto(empleado)}</h2>
                                        <div className="mt-1 flex flex-wrap items-center gap-1">
                                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                                {legajoDisplay}
                                            </span>
                                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                                {puestoDisplay}
                                            </span>
                                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                                presentismoStatus === 'sin'
                                                    ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-200'
                                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-200'
                                            }`}>
                                                {presentismoDisplay}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 self-end sm:self-start">
                                    <select
                                        value={periodMonth}
                                        onChange={(e) => setPeriodMonth(Number(e.target.value))}
                                        className="h-9 min-w-[8.75rem] rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm font-semibold text-slate-700 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                                        aria-label="Mes del periodo"
                                    >
                                        {MONTH_NAMES.map((name, idx) => (
                                            <option key={`period-month-${name}`} value={idx}>
                                                {name}
                                            </option>
                                        ))}
                                    </select>
                                    <select
                                        value={periodYear}
                                        onChange={(e) => setPeriodYear(Number(e.target.value))}
                                        className="h-9 min-w-[6.25rem] rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm font-semibold text-slate-700 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                                        aria-label="Anio del periodo"
                                    >
                                        {Array.from({ length: 9 }, (_, i) => new Date().getFullYear() - 4 + i).map((year) => (
                                            <option key={`period-year-${year}`} value={year}>
                                                {year}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </article>

                        <article className="rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800/30">
                            <div className="mb-1 flex items-center gap-2">
                                <h3 className="text-[13px] font-bold uppercase tracking-[0.11em] text-slate-600 dark:text-slate-300">Resumen de liquidacion</h3>
                            </div>
                            <div className="grid gap-1.5 md:grid-cols-2">
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-900/60">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">1. Total a descontar este mes</p>
                                    <p className="mt-0.5 text-[1.65rem] font-bold leading-none text-slate-900 dark:text-white">{formatCurrency(totalGeneradoMes)}</p>
                                    <div className="mt-1 space-y-0.5 text-xs">
                                        <div className="flex items-center justify-between rounded-md bg-white/70 px-1.5 py-0.5 dark:bg-slate-800/60">
                                            <span className="font-medium text-slate-600 dark:text-slate-300">Mercaderia</span>
                                            <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(totalMercaderia)}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-md bg-white/70 px-1.5 py-0.5 dark:bg-slate-800/60">
                                            <span className="font-medium text-slate-600 dark:text-slate-300">Adelantos</span>
                                            <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(totalAdelantos)}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="rounded-xl border border-sky-200 bg-sky-50 p-1.5 dark:border-sky-800/40 dark:bg-sky-900/20">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-sky-700 dark:text-sky-300">2. Saldo anterior</p>
                                    <p className="mt-0.5 text-[1.65rem] font-bold leading-none text-sky-800 dark:text-sky-100">{formatCurrency(carryoverPendiente)}</p>
                                    <p className="mt-1 text-xs text-sky-700/90 dark:text-sky-200/90">
                                        Pendiente de periodos previos.
                                    </p>
                                </div>
                            </div>
                            <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-1.5 dark:border-emerald-800/40 dark:bg-emerald-900/20">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-300">3. Ya descontado</p>
                                    <p className="mt-0.5 text-[1.65rem] font-bold leading-none text-emerald-800 dark:text-emerald-100">{formatCurrency(descuentoAplicadoTotal)}</p>
                                </div>
                                <div className="rounded-xl border border-amber-200 bg-amber-50 p-1.5 dark:border-amber-800/40 dark:bg-amber-900/20">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-700 dark:text-amber-300">4. Pendiente</p>
                                    <p className="mt-0.5 text-[1.65rem] font-bold leading-none text-amber-800 dark:text-amber-100">{formatCurrency(pendienteDescontar)}</p>
                                </div>
                            </div>
                        </article>

                        <article className="rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800/30">
                            <div className="mb-1 flex items-start justify-between gap-2">
                                <div>
                                    <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">Liquidacion</h3>
                                    <p className="mt-0 text-xs text-slate-500 dark:text-slate-400">Periodo: {periodoSeleccionadoLabel}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowTimelineModal(true)}
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                                >
                                    Ver historial
                                </button>
                            </div>

                            <div className={`mb-1 flex items-start gap-2 rounded-xl border px-1.5 py-1 ${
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
                                    <p className="text-[11px] font-bold uppercase tracking-[0.08em]">
                                        {liquidacionYaRealizada ? 'Liquidacion registrada' : 'Sin liquidacion registrada'}
                                    </p>
                                    <p className="mt-0.5 text-xs font-medium">
                                        {liquidacionYaRealizada
                                            ? `${formatDateDisplay(ultimaLiquidacion?.fecha)} · ${formatCurrency(montoLiquidadoPeriodo)}`
                                            : 'Ingresa un monto para descontar.'}
                                    </p>
                                </div>
                            </div>

                            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">Registrar descuento</p>
                            <div className="mt-0.5 flex flex-col gap-1 sm:flex-row sm:items-center">
                                <div className="relative w-full">
                                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 dark:text-slate-400">$</span>
                                    <input
                                        type="number"
                                        min={0}
                                        step="1"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        disabled={!selectedPeriodIsOpenPeriod}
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
                                        className="w-full rounded-lg border border-slate-200 bg-white py-1 pl-6 pr-2.5 text-sm font-semibold text-slate-900 focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        placeholder="Monto a descontar"
                                        aria-label="Monto a descontar"
                                    />
                                </div>
                                <button
                                        type="button"
                                        onClick={handleOpenLiquidarConfirm}
                                    disabled={planillaSaving || pendienteDescontar <= 0 || liquidacionYaRealizada || !selectedPeriodIsOpenPeriod}
                                    className="rounded-lg bg-primary px-2.5 py-1 text-sm font-semibold text-white transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {planillaSaving ? 'Liquidando...' : liquidacionYaRealizada ? 'Liquidado' : 'Registrar'}
                                </button>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Pendiente: {formatCurrency(pendientePostLiquidacion)}
                                </p>
                                {canLiquidarVacaciones && (
                                    <button
                                        type="button"
                                        onClick={() => setShowLiquidarVacacionesModal(true)}
                                        disabled={!selectedPeriodIsOpenPeriod}
                                        className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                                    >
                                        Liquidar vacaciones
                                    </button>
                                )}
                            </div>
                            {!selectedPeriodIsOpenPeriod && (
                                <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                    Periodo historico en solo lectura.
                                </p>
                            )}
                        </article>

                        <article className="rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800/30">
                            <div className="mb-1 flex items-center justify-between gap-3">
                                <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">Movimientos del periodo</h3>
                                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Usa + para cargar</span>
                            </div>
                            <div className="grid grid-cols-2 gap-0.5 md:grid-cols-3">
                                {quickActionCards.map((card) => (
                                    <button
                                        key={card.key}
                                        type="button"
                                        onClick={card.onAdd}
                                        disabled={!selectedPeriodIsOpenPeriod}
                                        aria-label={card.ariaLabel}
                                        className="group rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-55 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-primary/40 dark:hover:bg-primary/10"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">{card.title}</p>
                                                <p className="mt-0.5 text-sm font-bold leading-tight text-slate-900 dark:text-white">{card.value}</p>
                                            </div>
                                            <span className="rounded-md border border-slate-200 bg-white px-1 py-0 text-sm font-semibold text-slate-700 transition-colors group-hover:border-primary/30 group-hover:text-primary dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                                                +
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </article>
                    </section>

                    <section className="flex min-w-0 flex-col xl:h-full xl:w-[46%] xl:min-h-0 xl:overflow-hidden">
                        <article className="flex h-[62vh] min-h-[20rem] max-h-[78vh] flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800 sm:h-[66vh] lg:h-[70vh] xl:h-full xl:max-h-full">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">Historial</h3>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleOpenPrintPeriodModal}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                                >
                                    <Printer className="h-3.5 w-3.5" />
                                    Imprimir reporte
                                </button>
                                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                    {filteredHistory.length}
                                </span>
                            </div>
                        </div>

                        <div className="mb-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">Periodo</label>
                            </div>
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                {periodoSeleccionadoLabel}
                            </p>
                        </div>

                        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1 pb-3 [scrollbar-gutter:stable]">
                            {loading ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">Cargando movimientos...</p>
                            ) : filteredHistory.length === 0 ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">Sin movimientos registrados.</p>
                            ) : (
                                filteredHistory.map((item) => (
                                    <div
                                        key={`header-preview-${item.type}-${item.id}`}
                                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{getHistoryItemLabel(item)}</p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{getHistoryDateLabel(item)}</p>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    aria-label={`Editar ${item.type}`}
                                                    onClick={() => handleEditItem(item)}
                                                    className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 transition-colors hover:bg-slate-50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                                    title="Editar"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                                <button
                                                    aria-label={`Eliminar ${item.type}`}
                                                    onClick={() => handleDeleteClick(item)}
                                                    className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                                    title="Eliminar"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="mt-2 flex items-center justify-end">
                                            {item.monto !== undefined ? (
                                                <span className={`text-sm font-semibold ${
                                                    item.type === 'descuento'
                                                        ? 'text-indigo-700 dark:text-indigo-300'
                                                        : item.type === 'liquidacion_vacaciones'
                                                            ? 'text-teal-700 dark:text-teal-300'
                                                            : 'text-slate-700 dark:text-slate-300'
                                                }`}>
                                                    {item.type === 'descuento' ? `-${formatCurrency(item.monto)}` : formatCurrency(item.monto)}
                                                </span>
                                            ) : (
                                                <span className="text-xs font-medium text-slate-400">-</span>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </article>
                    </section>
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
                initialData={editingItem?.type === 'adelanto' || editingItem?.type === 'descuento' ? editingItem : null}
            />
            <AbsenceModal
                isOpen={showAbsence}
                onClose={() => handleCloseModal(setShowAbsence)}
                onSuccess={handleDataSuccess}
                empleadoId={empleado.id}
                initialData={editingItem?.type === 'falta' ? editingItem : null}
            />
            <LateArrivalModal
                isOpen={showLateArrivalConfirm}
                onClose={() => handleCloseModal(setShowLateArrivalConfirm)}
                onSuccess={handleDataSuccess}
                empleadoId={empleado.id}
                initialData={editingItem?.type === 'llegada_tarde' ? editingItem : null}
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
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handlePrintHistoryPdf}
                                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                                    >
                                        <Printer className="h-3.5 w-3.5" />
                                        Imprimir PDF
                                    </button>
                                    <button aria-label="Cerrar timeline" onClick={() => setShowTimelineModal(false)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
                                        <X className="h-5 w-5 text-slate-500" />
                                    </button>
                                </div>
                            </div>
                            <div className="border-b border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Filtro de historial</p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTypeFilter('all');
                                            const currentEnd = periodoAbiertoRange?.fecha_fin || getPeriodoLiquidacionRange().fecha_fin;
                                            const parsed = parseYearMonth(currentEnd);
                                            setPeriodMonth(parsed.month);
                                            setPeriodYear(parsed.year);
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
                                        { key: 'liquidacion_vacaciones', label: 'Liquidacion vacaciones', color: 'teal' },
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
                                                                                : color === 'teal'
                                                                                    ? 'bg-teal-500 text-white'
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
                                        <label className="ml-1 mb-1 block text-xs font-medium text-slate-500">Mes</label>
                                        <select
                                            value={periodMonth}
                                            onChange={(e) => setPeriodMonth(Number(e.target.value))}
                                            className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                        >
                                            {MONTH_NAMES.map((name, idx) => (
                                                <option key={`timeline-${name}`} value={idx}>
                                                    {name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="ml-1 mb-1 block text-xs font-medium text-slate-500">Año</label>
                                        <select
                                            value={periodYear}
                                            onChange={(e) => setPeriodYear(Number(e.target.value))}
                                            className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                        >
                                            {Array.from({ length: 9 }, (_, i) => new Date().getFullYear() - 4 + i).map((year) => (
                                                <option key={`timeline-year-${year}`} value={year}>
                                                    {year}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Este filtro por período solo afecta el listado, no los totales de liquidacion.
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
                ${item.type === 'liquidacion_vacaciones' ? 'bg-teal-100 text-teal-600' : ''}
                ${item.type === 'falta' ? 'bg-red-100 text-red-600' : ''}
                ${item.type === 'llegada_tarde' ? 'bg-blue-100 text-blue-600' : ''}
                ${item.type === 'feriado' ? 'bg-purple-100 text-purple-600' : ''}
                ${item.type === 'vacaciones' ? 'bg-amber-100 text-amber-600' : ''}
              `}>
                                                {item.type === 'consumo' && <Pizza className="h-5 w-5" />}
                                                {item.type === 'adelanto' && <Wallet className="h-5 w-5" />}
                                                {item.type === 'descuento' && <Wallet className="h-5 w-5" />}
                                                {item.type === 'liquidacion_vacaciones' && <Wallet className="h-5 w-5" />}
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
                                                            : item.type === 'liquidacion_vacaciones' ? 'Liquidacion vacaciones'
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
                                                        <span className="text-xs text-slate-400 font-mono">{getHistoryDateLabel(item)}</span>
                                                        <button aria-label={`Editar ${item.type}`} onClick={() => handleEditItem(item)} className="p-1 text-slate-400 hover:text-primary transition-colors" title="Editar">
                                                            <Pencil className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button aria-label={`Eliminar ${item.type}`} onClick={() => handleDeleteClick(item)} className="p-1 text-slate-400 hover:text-red-500 transition-colors" title="Eliminar">
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                                {item.monto !== undefined && (
                                                    <div className="mt-1 text-right">
                                                        <span className={`font-bold text-sm ${item.type === 'descuento' ? 'text-indigo-700 dark:text-indigo-300' : item.type === 'liquidacion_vacaciones' ? 'text-teal-700 dark:text-teal-300' : 'text-slate-700 dark:text-slate-300'}`}>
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
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                {editingItem?.type === 'feriado' ? 'Editar feriado' : 'Trabaja en feriado'}
                            </h2>
                            <button
                                aria-label="Cerrar modal de feriado"
                                onClick={() => handleCloseModal(setShowFeriadoModal)}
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
                                onClick={() => handleCloseModal(setShowFeriadoModal)}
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
                                {feriadoSaving ? 'Guardando...' : editingItem?.type === 'feriado' ? 'Guardar' : 'Registrar'}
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
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                {editingItem?.type === 'vacaciones' ? 'Editar vacaciones' : 'Registrar vacaciones'}
                            </h2>
                            <button
                                aria-label="Cerrar modal de vacaciones"
                                onClick={() => handleCloseModal(setShowVacacionesModal)}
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
                                onClick={() => handleCloseModal(setShowVacacionesModal)}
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
                                {vacacionesSaving ? 'Guardando...' : editingItem?.type === 'vacaciones' ? 'Guardar' : 'Registrar'}
                            </button>
                        </div>
                    </div>
                </div>
                </ModalPortal>
            )}

            {showLiquidarVacacionesModal && (
                <ModalPortal>
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
                            <div className="mb-6 flex items-center justify-between">
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Liquidar vacaciones</h2>
                                <button
                                    aria-label="Cerrar modal de liquidar vacaciones"
                                    onClick={() => {
                                        setShowLiquidarVacacionesModal(false);
                                        setEditingItem(null);
                                    }}
                                    className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                                >
                                    <X className="h-5 w-5 text-slate-500" />
                                </button>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Vacaciones a liquidar</label>
                                    <select
                                        value={liquidarVacacionesSeleccionKey}
                                        onChange={(e) => setLiquidarVacacionesSeleccionKey(e.target.value)}
                                        disabled={editingItem?.type === 'liquidacion_vacaciones' || vacacionesPendientesLiquidar.length === 0}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                    >
                                        {(editingItem?.type === 'liquidacion_vacaciones' ? vacacionesCreadasOpciones : vacacionesPendientesLiquidar).length === 0 ? (
                                            <option value="">No hay vacaciones pendientes</option>
                                        ) : (
                                            (editingItem?.type === 'liquidacion_vacaciones' ? vacacionesCreadasOpciones : vacacionesPendientesLiquidar).map((item) => (
                                                <option key={item.key} value={item.key}>
                                                    {item.label}
                                                </option>
                                            ))
                                        )}
                                    </select>
                                    {!vacacionesCreadasOpciones.length && (
                                        <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">
                                            Primero debes crear vacaciones.
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Monto a liquidar</label>
                                    <div className="relative">
                                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 dark:text-slate-400">$</span>
                                        <input
                                            type="number"
                                            min={0}
                                            step="1"
                                            value={liquidarVacacionesMonto}
                                            onChange={(e) => setLiquidarVacacionesMonto(e.target.value)}
                                            className="w-full rounded-lg border border-slate-200 py-2.5 pl-8 pr-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                            placeholder="0"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Observacion (opcional)</label>
                                    <textarea
                                        value={liquidarVacacionesObs}
                                        onChange={(e) => setLiquidarVacacionesObs(e.target.value)}
                                        rows={3}
                                        className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                        placeholder="Detalle adicional"
                                    />
                                </div>
                            </div>
                            <div className="mt-6 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowLiquidarVacacionesModal(false);
                                        setEditingItem(null);
                                    }}
                                    className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleLiquidarVacaciones()}
                                    disabled={liquidarVacacionesSaving}
                                    className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
                                >
                                    {liquidarVacacionesSaving ? 'Guardando...' : editingItem?.type === 'liquidacion_vacaciones' ? 'Guardar cambios' : 'Liquidar vacaciones'}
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
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Imprimir reporte</h3>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                Selecciona el periodo de tiempo que deseas analizar.
                            </p>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 ml-1 block text-xs font-medium text-slate-500">Mes</label>
                                    <select
                                        value={printPeriodMonth}
                                        onChange={(e) => setPrintPeriodMonth(Number(e.target.value))}
                                        className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                    >
                                        {MONTH_NAMES.map((name, idx) => (
                                            <option key={`print-${name}`} value={idx}>
                                                {name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="mb-1 ml-1 block text-xs font-medium text-slate-500">Año</label>
                                    <select
                                        value={printPeriodYear}
                                        onChange={(e) => setPrintPeriodYear(Number(e.target.value))}
                                        className="w-full rounded-lg border-slate-200 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                                    >
                                        {Array.from({ length: 9 }, (_, i) => new Date().getFullYear() - 4 + i).map((year) => (
                                            <option key={`print-year-${year}`} value={year}>
                                                {year}
                                            </option>
                                        ))}
                                    </select>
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
                                    Imprimir reporte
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






