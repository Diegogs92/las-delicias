'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Pizza, Wallet, X, Printer, Settings } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency } from '@/lib/format';
import { DashboardKpi } from '@/components/DashboardKpi';
import { formatDateDisplay } from '../utils';
import ModalPortal from '@/components/ModalPortal';
import {
  getPeriodoLiquidacionRange,
  getPeriodoRangeByMonthYearConfigured,
} from '@/lib/empleadosPeriodos';

interface DashboardStats {
  totalFaltas: number;
  faltasSinCert: number;
  faltasConCert: number;
  faltasArt: number;
  totalConsumos: number;
  consumosCount: number;
  totalAdelantos: number;
  adelantosCount: number;
  periodoLabel: string;
}

interface FaltaRow {
  id: string;
  tipo: string;
  fecha: string;
  empleado_nombre: string;
  empleado_apellido: string | null;
  observaciones?: string;
}

interface ConsumoRow {
  id: string;
  fecha: string;
  monto: number;
  descripcion: string;
  empleado_nombre: string;
  empleado_apellido: string | null;
}

interface AdelantoRow {
  id: string;
  fecha: string;
  monto: number;
  descripcion: string;
  empleado_nombre: string;
  empleado_apellido: string | null;
}

interface PeriodoConfigRow {
  id: string;
  anio: number;
  mes: number;
  fecha_inicio: string;
  fecha_fin: string;
}

type ModalType = 'faltas' | 'consumos' | 'adelantos' | null;
type ReportScope = 'all' | 'selected';

const supabaseAny = supabase as any;

const TIPO_LABELS: Record<string, string> = {
  llegada_tarde: 'Llegada tarde',
  falta_con_cert: 'Falta con certificado',
  falta_sin_cert: 'Falta sin certificado',
  falta_sin_aviso: 'Falta sin aviso',
  falta_art: 'Falta ART',
  vacaciones: 'Vacaciones',
  feriado: 'Feriado trabajado',
  inhabil: 'Dia inhabil trabajado',
};

function formatEmpleadoName(nombre: string, apellido: string | null) {
  return apellido ? `${apellido}, ${nombre}` : nombre;
}

function getAmountStats(rows: Array<{ monto: number }>) {
  if (!rows.length) return { total: 0, avg: 0, max: 0 };
  const total = rows.reduce((sum, row) => sum + Number(row.monto || 0), 0);
  const avg = total / rows.length;
  const max = Math.max(...rows.map((row) => Number(row.monto || 0)));
  return { total, avg, max };
}

function formatVacacionesRange(dates: string[]) {
  if (!dates.length) return '-';
  const sorted = [...new Set(dates)].sort((a, b) => a.localeCompare(b));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return `Desde ${formatDateDisplay(first)} hasta ${formatDateDisplay(last)}`;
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

export default function EmpleadosDashboard({
  empleadosCount,
  refreshTrigger = 0,
  compact = false,
  autoOpenPrintReportToken = null,
  canConfigurePeriods = false,
}: {
  empleadosCount: number;
  refreshTrigger?: number;
  compact?: boolean;
  autoOpenPrintReportToken?: string | null;
  canConfigurePeriods?: boolean;
}) {
  const initialPeriodo = getPeriodoLiquidacionRange();
  const initialPeriodEnd = parseYearMonth(initialPeriodo.fecha_fin);
  const currentDate = new Date();
  const currentMonth = currentDate.getMonth();
  const currentYear = currentDate.getFullYear();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState(initialPeriodo.fecha_inicio);
  const [dateTo, setDateTo] = useState(initialPeriodo.fecha_fin);
  const [periodMonth, setPeriodMonth] = useState(initialPeriodEnd.month);
  const [periodYear, setPeriodYear] = useState(initialPeriodEnd.year);

  const [faltasData, setFaltasData] = useState<FaltaRow[]>([]);
  const [consumosData, setConsumosData] = useState<ConsumoRow[]>([]);
  const [adelantosData, setAdelantosData] = useState<AdelantoRow[]>([]);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [printingReport, setPrintingReport] = useState(false);
  const [showPrintReportModal, setShowPrintReportModal] = useState(false);
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportPeriodMonth, setReportPeriodMonth] = useState(currentMonth);
  const [reportPeriodYear, setReportPeriodYear] = useState(currentYear);
  const [reportError, setReportError] = useState('');
  const [reportScope, setReportScope] = useState<ReportScope>('all');
  const [reportEmployees, setReportEmployees] = useState<Array<{ id: string; nombre: string; apellido: string | null }>>([]);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [reportEmployeeQuery, setReportEmployeeQuery] = useState('');
  const [showTotalReportModal, setShowTotalReportModal] = useState(false);
  const [totalReportScope, setTotalReportScope] = useState<ReportScope>('all');
  const [totalSelectedEmployeeIds, setTotalSelectedEmployeeIds] = useState<string[]>([]);
  const [totalReportEmployeeQuery, setTotalReportEmployeeQuery] = useState('');
  const [totalReportError, setTotalReportError] = useState('');
  const [printingTotalReport, setPrintingTotalReport] = useState(false);
  const [periodoConfigSource, setPeriodoConfigSource] = useState<'manual' | 'missing'>('manual');
  const [showPeriodConfigModal, setShowPeriodConfigModal] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [periodOverrides, setPeriodOverrides] = useState<PeriodoConfigRow[]>([]);
  const [overrideYear, setOverrideYear] = useState(initialPeriodEnd.year);
  const [overrideMonth, setOverrideMonth] = useState(initialPeriodEnd.month + 1);
  const [overrideFrom, setOverrideFrom] = useState(initialPeriodo.fecha_inicio);
  const [overrideTo, setOverrideTo] = useState(initialPeriodo.fecha_fin);
  const autoOpenTokenRef = useRef<string | null>(null);

  useEffect(() => {
    fetchStats();
  }, [refreshTrigger, dateFrom, dateTo]);

  useEffect(() => {
    if (!dateTo) return;
    const parsed = parseYearMonth(dateTo);
    setPeriodMonth(parsed.month);
    setPeriodYear(parsed.year);
  }, [dateTo]);

  useEffect(() => {
    const parsed = parseYearMonth(reportTo);
    setReportPeriodMonth(parsed.month);
    setReportPeriodYear(parsed.year);
  }, [reportTo]);

  useEffect(() => {
    if (!showPrintReportModal) return;
    void applyReportPeriodoSelection(reportPeriodMonth + 1, reportPeriodYear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPrintReportModal, reportPeriodMonth, reportPeriodYear]);

  useEffect(() => {
    if (!autoOpenPrintReportToken) return;
    if (autoOpenTokenRef.current === autoOpenPrintReportToken) return;

    autoOpenTokenRef.current = autoOpenPrintReportToken;
    setReportFrom('');
    setReportTo('');
    setReportPeriodMonth(currentMonth);
    setReportPeriodYear(currentYear);
    setReportError('');
    setReportScope('all');
    setSelectedEmployeeIds([]);
    setReportEmployeeQuery('');
    setShowPrintReportModal(true);
    void loadReportEmployees();
  }, [autoOpenPrintReportToken, currentMonth, currentYear]);

  useEffect(() => {
    void (async () => {
      try {
        await loadPeriodConfigData();
      } catch (error) {
        console.error('Error cargando configuracion de periodos:', error);
      }
      try {
        await applyPeriodoSelection(periodMonth + 1, periodYear);
      } catch (error) {
        console.error('Error aplicando periodo configurado:', error);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const yearOptions = (() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 9 }, (_, i) => currentYear - 4 + i);
  })();

  const loadPeriodConfigData = async () => {
    const overridesRes = await supabaseAny
      .from('empleados_periodos_config')
      .select('id, anio, mes, fecha_inicio, fecha_fin')
      .order('anio', { ascending: false })
      .order('mes', { ascending: false });
    if (overridesRes.error) throw overridesRes.error;
    setPeriodOverrides((overridesRes.data || []) as PeriodoConfigRow[]);
  };

  const applyPeriodoSelection = async (month: number, year: number) => {
    const resolved = await getPeriodoRangeByMonthYearConfigured(year, month);
    if (!resolved) {
      setDateFrom('9999-12-31');
      setDateTo('0001-01-01');
      setPeriodoConfigSource('missing');
      return;
    }
    setDateFrom(resolved.from);
    setDateTo(resolved.to);
    setPeriodoConfigSource('manual');
  };

  const applyReportPeriodoSelection = async (month: number, year: number) => {
    const resolved = await getPeriodoRangeByMonthYearConfigured(year, month);
    if (!resolved) {
      setReportFrom('');
      setReportTo('');
      setReportError('No hay un periodo manual configurado para ese mes/año.');
      return;
    }
    setReportError('');
    setReportFrom(resolved.from);
    setReportTo(resolved.to);
  };

  const fetchStats = async () => {
    try {
      if (dateFrom && dateTo && dateFrom > dateTo) {
        setStats({
          totalFaltas: 0,
          faltasSinCert: 0,
          faltasConCert: 0,
          faltasArt: 0,
          totalConsumos: 0,
          consumosCount: 0,
          totalAdelantos: 0,
          adelantosCount: 0,
          periodoLabel: `${formatDateDisplay(dateFrom)} - ${formatDateDisplay(dateTo)}`,
        });
        setFaltasData([]);
        setConsumosData([]);
        setAdelantosData([]);
        return;
      }

      const [faltasRes, consumosRes, valesRes] = await Promise.all([
        supabaseAny
          .from('empleados_planilla_dias')
          .select('id, tipo, fecha, observaciones, empleado:empleados(nombre, apellido)')
          .eq('trabajado', false)
          .gte('fecha', dateFrom)
          .lte('fecha', dateTo)
          .order('fecha', { ascending: false }),
        supabaseAny
          .from('empleados_consumos')
          .select('id, fecha, monto, descripcion, empleado:empleados(nombre, apellido)')
          .gte('fecha', dateFrom)
          .lte('fecha', dateTo)
          .order('fecha', { ascending: false }),
        supabaseAny
          .from('empleados_vales')
          .select('id, fecha, monto, descripcion, empleado:empleados(nombre, apellido)')
          .gte('fecha', dateFrom)
          .lte('fecha', dateTo)
          .order('fecha', { ascending: false }),
      ]);

      const faltas = (faltasRes.data || []).map((f: any) => ({
        ...f,
        empleado_nombre: f.empleado?.nombre || '',
        empleado_apellido: f.empleado?.apellido || null,
      }));
      const consumos = (consumosRes.data || []).map((c: any) => ({
        ...c,
        empleado_nombre: c.empleado?.nombre || '',
        empleado_apellido: c.empleado?.apellido || null,
      }));
      const vales = (valesRes.data || []).map((v: any) => ({
        ...v,
        empleado_nombre: v.empleado?.nombre || '',
        empleado_apellido: v.empleado?.apellido || null,
      }));

      setFaltasData(faltas);
      setConsumosData(consumos);
      setAdelantosData(vales);

      setStats({
        totalFaltas: faltas.length,
        faltasSinCert: faltas.filter((f: any) => f.tipo === 'falta_sin_cert' || f.tipo === 'falta_sin_aviso').length,
        faltasConCert: faltas.filter((f: any) => f.tipo === 'falta_con_cert').length,
        faltasArt: faltas.filter((f: any) => f.tipo === 'falta_art').length,
        totalConsumos: consumos.reduce((sum: number, c: any) => sum + Number(c.monto ?? 0), 0),
        consumosCount: consumos.length,
        totalAdelantos: vales.reduce((sum: number, v: any) => sum + Number(v.monto ?? 0), 0),
        adelantosCount: vales.length,
        periodoLabel: `${formatDateDisplay(dateFrom)} - ${formatDateDisplay(dateTo)}`,
      });
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'grid gap-4 md:grid-cols-2 xl:grid-cols-4'}>
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className={`${compact ? 'rounded-xl p-3' : 'rounded-lg p-5'} animate-pulse border border-slate-200 bg-white dark:border-dark-border dark:bg-dark-card`}
          >
            <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="mt-3 h-8 w-16 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="mt-2 h-3 w-32 rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className={`${compact ? 'rounded-xl p-3 text-xs' : 'rounded-lg p-5 text-sm'} border border-slate-200 bg-white text-center text-slate-500 dark:border-dark-border dark:bg-dark-card`}>
        Sin datos para el rango seleccionado.
      </div>
    );
  }

  const consumosStats = getAmountStats(consumosData);
  const adelantosStats = getAmountStats(adelantosData);

  const dashboardCards = compact ? (
    <div className="grid grid-cols-2 gap-3 sm:max-w-[620px]">
      <button onClick={() => setActiveModal('faltas')} className="min-h-[116px] rounded-xl border border-slate-200 bg-white px-5 py-4 text-left transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Faltas</p>
        <p className="mt-1 text-[2rem] font-bold leading-none text-slate-900 dark:text-white">{stats.totalFaltas}</p>
        <p className="mt-2 text-xs text-slate-500">{stats.faltasSinCert} sin certificado / {stats.faltasConCert} con certificado / {stats.faltasArt} ART</p>
      </button>
      <button onClick={() => setActiveModal('consumos')} className="min-h-[116px] rounded-xl border border-slate-200 bg-white px-5 py-4 text-left transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Consumo de mercaderia</p>
        <p className="mt-1 text-[2rem] font-bold leading-none text-slate-900 dark:text-white">{formatCurrency(stats.totalConsumos)}</p>
        <p className="mt-2 text-xs text-slate-500">{stats.consumosCount} movimientos</p>
      </button>
      <button onClick={() => setActiveModal('adelantos')} className="min-h-[116px] rounded-xl border border-slate-200 bg-white px-5 py-4 text-left transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Adelantos</p>
        <p className="mt-1 text-[2rem] font-bold leading-none text-slate-900 dark:text-white">{formatCurrency(stats.totalAdelantos)}</p>
        <p className="mt-2 text-xs text-slate-500">{stats.adelantosCount} movimientos</p>
      </button>
    </div>
  ) : (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <DashboardKpi
        label="Faltas"
        value={String(stats.totalFaltas)}
        meta={`${stats.faltasSinCert} sin certificado, ${stats.faltasConCert} con certificado, ${stats.faltasArt} ART`}
        icon={AlertCircle}
        accent="rose"
        onClick={() => setActiveModal('faltas')}
      />
      <DashboardKpi
        label="Consumo de mercaderia"
        value={formatCurrency(stats.totalConsumos)}
        meta={`${stats.consumosCount} registros`}
        icon={Pizza}
        accent="amber"
        onClick={() => setActiveModal('consumos')}
      />
      <DashboardKpi
        label="Adelantos"
        value={formatCurrency(stats.totalAdelantos)}
        meta={`${stats.adelantosCount} registros`}
        icon={Wallet}
        accent="emerald"
        onClick={() => setActiveModal('adelantos')}
      />
    </div>
  );

  const escapeHtml = (v: string) =>
    String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const printViaIframe = (html: string) => {
    const iframe = document.createElement('iframe');
    Object.assign(iframe.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', opacity: '0' });
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const win = iframe.contentWindow;
    if (!win) { document.body.removeChild(iframe); return; }
    win.document.open(); win.document.write(html); win.document.close();
    let printed = false;
    const cleanup = () => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); };
    const doPrint = () => { if (printed) return; printed = true; win.focus(); win.print(); setTimeout(cleanup, 1000); };
    iframe.addEventListener('load', doPrint);
    setTimeout(doPrint, 0);
  };

  const baseStyle = `<style>
    *{box-sizing:border-box}body{margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0f172a;background:#fff}
    h1{margin:0;font-size:18px}.meta{margin-top:4px;color:#475569;font-size:12px}
    table{width:100%;border-collapse:collapse;margin-top:16px}
    th,td{border:1px solid #e2e8f0;padding:8px;text-align:left;font-size:12px;vertical-align:top}
    th{background:#f8fafc;font-weight:700}.amt{text-align:right;font-weight:700;white-space:nowrap}
    tfoot th,tfoot td{background:#f1f5f9}
    @page{size:landscape;margin:12mm}
    @media print{body{padding:0}}
  </style>`;

  const handlePrintModal = () => {
    if (!stats || !activeModal) return;
    const generado = new Date().toLocaleString('es-AR');
    const periodo = stats.periodoLabel;

    if (activeModal === 'faltas') {
      if (!faltasData.length) return;
      const rows = faltasData.map(f =>
        `<tr><td>${escapeHtml(formatEmpleadoName(f.empleado_nombre, f.empleado_apellido))}</td><td>${escapeHtml(formatDateDisplay(f.fecha))}</td><td>${escapeHtml(TIPO_LABELS[f.tipo] || f.tipo?.replace(/_/g, ' ') || 'Falta')}</td></tr>`
      ).join('');
      printViaIframe(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Faltas del periodo</title>${baseStyle}</head><body>
        <h1>Faltas del periodo</h1>
        <div class="meta">Periodo: ${escapeHtml(periodo)} | Generado: ${escapeHtml(generado)} | ${faltasData.length} registros</div>
        <table><thead><tr><th>Empleado</th><th>Fecha</th><th>Tipo</th></tr></thead><tbody>${rows}</tbody></table>
      </body></html>`);
    }

    if (activeModal === 'consumos') {
      if (!consumosData.length) return;
      const rows = consumosData.map(c =>
        `<tr><td>${escapeHtml(formatEmpleadoName(c.empleado_nombre, c.empleado_apellido))}</td><td>${escapeHtml(formatDateDisplay(c.fecha))}</td><td>${escapeHtml(c.descripcion || '-')}</td><td class="amt">${escapeHtml(formatCurrency(c.monto))}</td></tr>`
      ).join('');
      printViaIframe(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Consumo de mercadería</title>${baseStyle}</head><body>
        <h1>Consumo de mercadería del periodo</h1>
        <div class="meta">Periodo: ${escapeHtml(periodo)} | Generado: ${escapeHtml(generado)} | ${consumosData.length} registros | Total: ${escapeHtml(formatCurrency(stats.totalConsumos))}</div>
        <table><thead><tr><th>Empleado</th><th>Fecha</th><th>Descripción</th><th>Monto</th></tr></thead><tbody>${rows}</tbody></table>
      </body></html>`);
    }

    if (activeModal === 'adelantos') {
      if (!adelantosData.length) return;
      const rows = adelantosData.map(a =>
        `<tr><td>${escapeHtml(formatEmpleadoName(a.empleado_nombre, a.empleado_apellido))}</td><td>${escapeHtml(formatDateDisplay(a.fecha))}</td><td>${escapeHtml(a.descripcion || '-')}</td><td class="amt">${escapeHtml(formatCurrency(a.monto))}</td></tr>`
      ).join('');
      printViaIframe(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Adelantos del periodo</title>${baseStyle}</head><body>
        <h1>Adelantos del periodo</h1>
        <div class="meta">Periodo: ${escapeHtml(periodo)} | Generado: ${escapeHtml(generado)} | ${adelantosData.length} registros | Total: ${escapeHtml(formatCurrency(stats.totalAdelantos))}</div>
        <table><thead><tr><th>Empleado</th><th>Fecha</th><th>Descripción</th><th>Monto</th></tr></thead><tbody>${rows}</tbody></table>
      </body></html>`);
    }
  };

  const handlePrintReporteGeneral = async (from: string, to: string, scope: ReportScope, selectedIds: string[]) => {
    if (!stats || printingReport) return;
    if (!from || !to) {
      setReportError('Debes completar desde y hasta.');
      return;
    }
    if (from > to) {
      setReportError('La fecha desde no puede ser mayor que la fecha hasta.');
      return;
    }
    if (scope === 'selected' && selectedIds.length === 0) {
      setReportError('Selecciona al menos un empleado.');
      return;
    }

    setPrintingReport(true);
    setReportError('');
    try {
      const employeeIdsFilter = scope === 'selected' ? selectedIds : [];

      const [empleadosRes, consumosRes, valesRes, planillaRes] = await Promise.all([
        (scope === 'selected'
          ? supabaseAny
              .from('empleados')
              .select('id, nombre, apellido')
              .in('id', employeeIdsFilter)
              .order('apellido', { ascending: true })
              .order('nombre', { ascending: true })
          : supabaseAny
              .from('empleados')
              .select('id, nombre, apellido')
              .order('apellido', { ascending: true })
              .order('nombre', { ascending: true })),
        (scope === 'selected'
          ? supabaseAny
              .from('empleados_consumos')
              .select('empleado_id, monto')
              .gte('fecha', from)
              .lte('fecha', to)
              .in('empleado_id', employeeIdsFilter)
          : supabaseAny
              .from('empleados_consumos')
              .select('empleado_id, monto')
              .gte('fecha', from)
              .lte('fecha', to)),
        (scope === 'selected'
          ? supabaseAny
              .from('empleados_vales')
              .select('empleado_id, monto, tipo')
              .gte('fecha', from)
              .lte('fecha', to)
              .in('empleado_id', employeeIdsFilter)
          : supabaseAny
              .from('empleados_vales')
              .select('empleado_id, monto, tipo')
              .gte('fecha', from)
              .lte('fecha', to)),
        (scope === 'selected'
          ? supabaseAny
              .from('empleados_planilla_dias')
              .select('empleado_id, tipo, fecha')
              .gte('fecha', from)
              .lte('fecha', to)
              .in('empleado_id', employeeIdsFilter)
          : supabaseAny
              .from('empleados_planilla_dias')
              .select('empleado_id, tipo, fecha')
              .gte('fecha', from)
              .lte('fecha', to)),
      ]);

      if (empleadosRes.error) throw empleadosRes.error;
      if (consumosRes.error) throw consumosRes.error;
      if (valesRes.error) throw valesRes.error;
      if (planillaRes.error) throw planillaRes.error;

      const rowsMap = new Map<string, {
        empleado: string;
        totalGenerado: number;
        totalDescontado: number;
        faltasConCert: number;
        faltasSinCert: number;
        art: number;
        presentismo: 'SI' | 'NO';
        llegadasTarde: number;
        feriados: number;
        vacaciones: number;
        vacacionesDetalle: string;
        vacacionesFechas: string[];
      }>();

      (empleadosRes.data || []).forEach((emp: any) => {
        rowsMap.set(emp.id, {
          empleado: formatEmpleadoName(emp.nombre || '', emp.apellido || null),
          totalGenerado: 0,
          totalDescontado: 0,
          faltasConCert: 0,
          faltasSinCert: 0,
          art: 0,
          presentismo: 'SI',
          llegadasTarde: 0,
          feriados: 0,
          vacaciones: 0,
          vacacionesDetalle: '-',
          vacacionesFechas: [],
        });
      });

      (consumosRes.data || []).forEach((c: any) => {
        const row = rowsMap.get(c.empleado_id);
        if (!row) return;
        row.totalGenerado += Number(c.monto || 0);
      });

      (valesRes.data || []).forEach((v: any) => {
        const row = rowsMap.get(v.empleado_id);
        if (!row) return;
        const monto = Number(v.monto || 0);
        const tipo = String(v.tipo || '').toLowerCase();
        if (tipo.includes('descuento')) row.totalDescontado += monto;
        else row.totalGenerado += monto;
      });

      (planillaRes.data || []).forEach((d: any) => {
        const row = rowsMap.get(d.empleado_id);
        if (!row) return;
        const tipo = String(d.tipo || '');
        if (tipo === 'falta_con_cert') row.faltasConCert += 1;
        else if (tipo === 'falta_sin_cert' || tipo === 'falta_sin_aviso') row.faltasSinCert += 1;
        else if (tipo === 'falta_art') row.art += 1;
        else if (tipo === 'llegada_tarde') row.llegadasTarde += 1;
        else if (tipo === 'feriado') row.feriados += 1;
        else if (tipo === 'vacaciones') {
          row.vacaciones += 1;
          if (d.fecha) row.vacacionesFechas.push(String(d.fecha));
        }
      });

      const rows = Array.from(rowsMap.values()).map((row) => {
        const totalFaltas = row.faltasConCert + row.faltasSinCert + row.art;
        const hasPresentismo = totalFaltas < 1 && row.llegadasTarde < 3;
        return {
          ...row,
          presentismo: hasPresentismo ? 'SI' : 'NO',
          vacacionesDetalle: formatVacacionesRange(row.vacacionesFechas),
        };
      });
      const totals = rows.reduce((acc, row) => ({
        totalGenerado: acc.totalGenerado + row.totalGenerado,
        totalDescontado: acc.totalDescontado + row.totalDescontado,
        faltasConCert: acc.faltasConCert + row.faltasConCert,
        faltasSinCert: acc.faltasSinCert + row.faltasSinCert,
        art: acc.art + row.art,
        llegadasTarde: acc.llegadasTarde + row.llegadasTarde,
        feriados: acc.feriados + row.feriados,
        vacaciones: acc.vacaciones + row.vacaciones,
      }), {
        totalGenerado: 0,
        totalDescontado: 0,
        faltasConCert: 0,
        faltasSinCert: 0,
        art: 0,
        llegadasTarde: 0,
        feriados: 0,
        vacaciones: 0,
      });

      const generatedAt = new Date().toLocaleString('es-AR');
      const period = `${formatDateDisplay(from)} - ${formatDateDisplay(to)}`;
      const response = await fetch('/api/reportes/empleados/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          period,
          generatedAt,
          rows: rows.map((row) => ({
            empleado: row.empleado,
            totalGenerado: row.totalGenerado,
            totalDescontado: row.totalDescontado,
            faltasConCert: row.faltasConCert,
            faltasSinCert: row.faltasSinCert,
            art: row.art,
            presentismo: row.presentismo,
            llegadasTarde: row.llegadasTarde,
            feriados: row.feriados,
            vacaciones: row.vacaciones,
            vacacionesDetalle: row.vacacionesDetalle,
          })),
          totals,
        }),
      });

      if (!response.ok) {
        throw new Error('No se pudo generar el PDF del reporte.');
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
          console.error('No se pudo abrir el diálogo de impresión automáticamente:', error);
        } finally {
          setTimeout(cleanup, 4000);
        }
      };

      setTimeout(cleanup, 30000);
      setShowPrintReportModal(false);
    } catch (error) {
      console.error('Error printing reporte general:', error);
    } finally {
      setPrintingReport(false);
    }
  };

  const saveOverride = async () => {
    if (!overrideFrom || !overrideTo || overrideFrom > overrideTo) return;
    setSavingConfig(true);
    try {
      const { error } = await supabaseAny
        .from('empleados_periodos_config')
        .upsert(
          {
            anio: overrideYear,
            mes: overrideMonth,
            fecha_inicio: overrideFrom,
            fecha_fin: overrideTo,
          },
          { onConflict: 'anio,mes' }
        );
      if (error) throw error;
      await loadPeriodConfigData();
      if (periodYear === overrideYear && periodMonth + 1 === overrideMonth) {
        await applyPeriodoSelection(overrideMonth, overrideYear);
      }
    } catch (error) {
      console.error('Error guardando override de periodo:', error);
    } finally {
      setSavingConfig(false);
    }
  };

  async function loadReportEmployees() {
    try {
      const { data, error } = await supabaseAny
        .from('empleados')
        .select('id, nombre, apellido')
        .order('apellido', { ascending: true })
        .order('nombre', { ascending: true });
      if (error) throw error;
      setReportEmployees(data || []);
    } catch (error) {
      console.error('Error loading empleados for report:', error);
      setReportEmployees([]);
    }
  }

  const toggleEmployeeSelection = (employeeId: string) => {
    setSelectedEmployeeIds((prev) =>
      prev.includes(employeeId) ? prev.filter((id) => id !== employeeId) : [...prev, employeeId]
    );
  };

  const toggleTotalEmployeeSelection = (employeeId: string) => {
    setTotalSelectedEmployeeIds((prev) =>
      prev.includes(employeeId) ? prev.filter((id) => id !== employeeId) : [...prev, employeeId]
    );
  };

  const handlePrintReporteTotal = async (scope: ReportScope, selectedIds: string[]) => {
    if (!stats || printingTotalReport) return;
    if (scope === 'selected' && selectedIds.length === 0) {
      setTotalReportError('Selecciona al menos un empleado.');
      return;
    }

    setPrintingTotalReport(true);
    setTotalReportError('');
    try {
      const employeeIdsFilter = scope === 'selected' ? selectedIds : [];

      const [empleadosRes, consumosRes, valesRes, periodoAbiertoRes] = await Promise.all([
        (scope === 'selected'
          ? supabaseAny
              .from('empleados')
              .select('id, nombre, apellido')
              .in('id', employeeIdsFilter)
              .order('apellido', { ascending: true })
              .order('nombre', { ascending: true })
          : supabaseAny
              .from('empleados')
              .select('id, nombre, apellido')
              .order('apellido', { ascending: true })
              .order('nombre', { ascending: true })),
        (scope === 'selected'
          ? supabaseAny
              .from('empleados_consumos')
              .select('empleado_id, monto')
              .in('empleado_id', employeeIdsFilter)
          : supabaseAny
              .from('empleados_consumos')
              .select('empleado_id, monto')),
        (scope === 'selected'
          ? supabaseAny
              .from('empleados_vales')
              .select('empleado_id, monto, tipo')
              .in('empleado_id', employeeIdsFilter)
          : supabaseAny
              .from('empleados_vales')
              .select('empleado_id, monto, tipo')),
        supabaseAny
          .from('empleados_periodos')
          .select('id, fecha_inicio')
          .eq('abierto', true)
          .maybeSingle(),
      ]);

      if (empleadosRes.error) throw empleadosRes.error;
      if (consumosRes.error) throw consumosRes.error;
      if (valesRes.error) throw valesRes.error;
      if (periodoAbiertoRes.error) throw periodoAbiertoRes.error;

      const rowsMap = new Map<string, {
        empleado: string;
        totalADescontar: number;
        arrastre: number;
        descontadoAcumulado: number;
        pendienteDescontar: number;
      }>();

      (empleadosRes.data || []).forEach((emp: any) => {
        rowsMap.set(emp.id, {
          empleado: formatEmpleadoName(emp.nombre || '', emp.apellido || null),
          totalADescontar: 0,
          arrastre: 0,
          descontadoAcumulado: 0,
          pendienteDescontar: 0,
        });
      });

      (consumosRes.data || []).forEach((c: any) => {
        const row = rowsMap.get(c.empleado_id);
        if (!row) return;
        row.totalADescontar += Number(c.monto || 0);
      });

      (valesRes.data || []).forEach((v: any) => {
        const row = rowsMap.get(v.empleado_id);
        if (!row) return;
        const monto = Number(v.monto || 0);
        const tipo = String(v.tipo || '').toLowerCase();
        if (tipo.includes('descuento')) {
          row.descontadoAcumulado += monto;
          return;
        }
        if (tipo.includes('vacaciones')) return;
        row.totalADescontar += monto;
      });

      const periodoAbierto = periodoAbiertoRes.data;
      let previousPeriodId: string | null = null;
      if (periodoAbierto?.fecha_inicio) {
        const periodoAnteriorRes = await supabaseAny
          .from('empleados_periodos')
          .select('id')
          .lt('fecha_fin', periodoAbierto.fecha_inicio)
          .order('fecha_fin', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (periodoAnteriorRes.error) throw periodoAnteriorRes.error;
        previousPeriodId = periodoAnteriorRes.data?.id || null;
      }

      if (previousPeriodId) {
        const planillasAnterioresRes = scope === 'selected'
          ? await supabaseAny
              .from('empleados_planillas')
              .select('empleado_id, deuda_final')
              .eq('periodo_id', previousPeriodId)
              .in('empleado_id', employeeIdsFilter)
          : await supabaseAny
              .from('empleados_planillas')
              .select('empleado_id, deuda_final')
              .eq('periodo_id', previousPeriodId);
        if (planillasAnterioresRes.error) throw planillasAnterioresRes.error;
        (planillasAnterioresRes.data || []).forEach((p: any) => {
          const row = rowsMap.get(p.empleado_id);
          if (!row) return;
          row.arrastre = Math.max(Number(p.deuda_final || 0), 0);
        });
      }

      const rows = Array.from(rowsMap.values()).map((row) => {
        const pendiente = Math.max(row.totalADescontar + row.arrastre - row.descontadoAcumulado, 0);
        return { ...row, pendienteDescontar: pendiente };
      });

      const totals = rows.reduce((acc, row) => ({
        totalGenerado: acc.totalGenerado + row.totalADescontar,
        arrastreOtrosPeriodos: acc.arrastreOtrosPeriodos + row.arrastre,
        totalDescontado: acc.totalDescontado + row.descontadoAcumulado,
        pendienteDescontar: acc.pendienteDescontar + row.pendienteDescontar,
        faltasConCert: 0,
        faltasSinCert: 0,
        art: 0,
        llegadasTarde: 0,
        feriados: 0,
        vacaciones: 0,
      }), {
        totalGenerado: 0,
        arrastreOtrosPeriodos: 0,
        totalDescontado: 0,
        faltasConCert: 0,
        faltasSinCert: 0,
        art: 0,
        llegadasTarde: 0,
        feriados: 0,
        vacaciones: 0,
        pendienteDescontar: 0,
      });

      const generatedAt = new Date().toLocaleString('es-AR');
      const period = 'Historico total';
      const response = await fetch('/api/reportes/empleados/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportKind: 'total_liquidacion',
          period,
          generatedAt,
          rows: rows.map((row) => ({
            empleado: row.empleado,
            totalGenerado: row.totalADescontar,
            arrastreOtrosPeriodos: row.arrastre,
            totalDescontado: row.descontadoAcumulado,
            pendienteDescontar: row.pendienteDescontar,
            faltasConCert: 0,
            faltasSinCert: 0,
            art: 0,
            presentismo: 'NO',
            llegadasTarde: 0,
            feriados: 0,
            vacaciones: 0,
            vacacionesDetalle: '',
          })),
          totals,
        }),
      });

      if (!response.ok) {
        throw new Error('No se pudo generar el PDF del reporte.');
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
      setShowTotalReportModal(false);
    } catch (error) {
      console.error('Error printing reporte total:', error);
    } finally {
      setPrintingTotalReport(false);
    }
  };

  const deleteOverride = async (id: string) => {
    setSavingConfig(true);
    try {
      const { error } = await supabaseAny.from('empleados_periodos_config').delete().eq('id', id);
      if (error) throw error;
      await loadPeriodConfigData();
      await applyPeriodoSelection(periodMonth + 1, periodYear);
    } catch (error) {
      console.error('Error eliminando override de periodo:', error);
    } finally {
      setSavingConfig(false);
    }
  };

  const isPeriodoFilterActive = periodoConfigSource === 'manual' && Boolean(dateFrom && dateTo);
  const periodoSeleccionadoLabel = `${MONTH_NAMES[periodMonth]} ${periodYear}`;

  return (
    <>
      <div className="mb-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-2 lg:grid-cols-[minmax(0,0.85fr)_auto]">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Periodo (mes/año)</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={periodMonth}
                onChange={(e) => {
                  const nextMonth = Number(e.target.value);
                  setPeriodMonth(nextMonth);
                  void applyPeriodoSelection(nextMonth + 1, periodYear);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={periodYear}
                onChange={(e) => {
                  const nextYear = Number(e.target.value);
                  setPeriodYear(nextYear);
                  void applyPeriodoSelection(periodMonth + 1, nextYear);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              disabled={!isPeriodoFilterActive}
              className={`rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                isPeriodoFilterActive
                  ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-300 dark:hover:bg-amber-900/30'
                  : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
              }`}
            >
              Quitar filtro por periodo
            </button>
            {canConfigurePeriods && (
              <button
                type="button"
                onClick={() => {
                  setShowPeriodConfigModal(true);
                  void loadPeriodConfigData();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Settings className="h-4 w-4" />
                Configurar periodos
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setReportFrom('');
                setReportTo('');
                setReportPeriodMonth(currentMonth);
                setReportPeriodYear(currentYear);
                setReportError('');
                setReportScope('all');
                setSelectedEmployeeIds([]);
                setReportEmployeeQuery('');
                setShowPrintReportModal(true);
                loadReportEmployees();
              }}
              disabled={printingReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              Imprimir reportes mensuales
            </button>
            <button
              type="button"
              onClick={() => {
                setTotalReportScope('all');
                setTotalSelectedEmployeeIds([]);
                setTotalReportEmployeeQuery('');
                setTotalReportError('');
                setShowTotalReportModal(true);
                loadReportEmployees();
              }}
              disabled={printingTotalReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              Imprimir reporte total
            </button>
          </div>
        </div>
        <div className={`mt-2 rounded-lg border px-3 py-2 text-xs font-medium ${
          isPeriodoFilterActive
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-900/20 dark:text-emerald-300'
            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
        }`}>
          <span className="mr-2 inline-flex items-center rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] dark:bg-slate-900/60">
            {isPeriodoFilterActive ? 'FILTRO ACTIVO' : 'SIN FILTRO'}
          </span>
          {isPeriodoFilterActive
            ? `Periodo seleccionado: ${periodoSeleccionadoLabel} (${formatDateDisplay(dateFrom)} - ${formatDateDisplay(dateTo)}).`
            : 'Mostrando todos los periodos.'}
          <span className="ml-2">
            {periodoConfigSource === 'manual'
              ? 'Periodo manual configurado.'
              : 'No hay periodo manual configurado para el mes/año seleccionado.'}
          </span>
        </div>
      </div>

      {showPeriodConfigModal && canConfigurePeriods && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setShowPeriodConfigModal(false)}
          >
            <div
              className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Configuracion de periodos</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Configura manualmente cada periodo por mes y año.
              </p>

              <div className="mt-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Periodo manual por mes</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-4">
                  <select
                    value={overrideMonth}
                    onChange={(e) => setOverrideMonth(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={`ov-month-${name}`} value={idx + 1}>{name}</option>
                    ))}
                  </select>
                  <select
                    value={overrideYear}
                    onChange={(e) => setOverrideYear(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {yearOptions.map((year) => (
                      <option key={`ov-year-${year}`} value={year}>{year}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={overrideFrom}
                    onChange={(e) => setOverrideFrom(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="date"
                    value={overrideTo}
                    onChange={(e) => setOverrideTo(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void saveOverride()}
                    disabled={savingConfig || !overrideFrom || !overrideTo || overrideFrom > overrideTo}
                    className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
                  >
                    Guardar ajuste
                  </button>
                </div>

                <div className="mt-3 max-h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
                  {periodOverrides.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-slate-500">No hay ajustes configurados.</p>
                  ) : (
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60">
                          <th className="px-3 py-2 text-xs font-semibold text-slate-500">Periodo</th>
                          <th className="px-3 py-2 text-xs font-semibold text-slate-500">Desde</th>
                          <th className="px-3 py-2 text-xs font-semibold text-slate-500">Hasta</th>
                          <th className="px-3 py-2 text-xs font-semibold text-slate-500">Accion</th>
                        </tr>
                      </thead>
                      <tbody>
                        {periodOverrides.map((row) => (
                          <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800">
                            <td className="px-3 py-2 text-sm text-slate-700 dark:text-slate-200">
                              {MONTH_NAMES[row.mes - 1]} {row.anio}
                            </td>
                            <td className="px-3 py-2 text-sm text-slate-600 dark:text-slate-300">{formatDateDisplay(row.fecha_inicio)}</td>
                            <td className="px-3 py-2 text-sm text-slate-600 dark:text-slate-300">{formatDateDisplay(row.fecha_fin)}</td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() => void deleteOverride(row.id)}
                                disabled={savingConfig}
                                className="rounded-lg border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-900/20"
                              >
                                Eliminar
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowPeriodConfigModal(false)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {showPrintReportModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setShowPrintReportModal(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Imprimir reportes mensuales</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Selecciona el período de tiempo.
              </p>
              <div className="mt-4">
                <label className="mb-1 ml-1 block text-xs font-medium text-slate-500">Periodo (mes/año)</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={reportPeriodMonth}
                    onChange={(e) => setReportPeriodMonth(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={`report-${name}`} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={reportPeriodYear}
                    onChange={(e) => setReportPeriodYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {yearOptions.map((year) => (
                      <option key={`report-year-${year}`} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-slate-500">Empleados</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
                    <input
                      type="radio"
                      name="report-scope"
                      checked={reportScope === 'all'}
                      onChange={() => setReportScope('all')}
                    />
                    Todos los empleados
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
                    <input
                      type="radio"
                      name="report-scope"
                      checked={reportScope === 'selected'}
                      onChange={() => setReportScope('selected')}
                    />
                    Seleccionar empleados
                  </label>
                </div>
              </div>
              {reportScope === 'selected' && (
                <div className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-500">Seleccionados: {selectedEmployeeIds.length}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedEmployeeIds(reportEmployees.map((e) => e.id))}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Todos
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedEmployeeIds([])}
                        className="text-xs font-semibold text-slate-500 hover:underline"
                      >
                        Ninguno
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={reportEmployeeQuery}
                    onChange={(e) => setReportEmployeeQuery(e.target.value)}
                    placeholder="Buscar empleado..."
                    className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                    {reportEmployees
                      .filter((emp) => {
                        const fullName = formatEmpleadoName(emp.nombre || '', emp.apellido || null).toLowerCase();
                        return fullName.includes(reportEmployeeQuery.trim().toLowerCase());
                      })
                      .map((emp) => {
                        const fullName = formatEmpleadoName(emp.nombre || '', emp.apellido || null);
                        const checked = selectedEmployeeIds.includes(emp.id);
                        return (
                          <label key={emp.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/40">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleEmployeeSelection(emp.id)}
                            />
                            <span className="truncate">{fullName}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
              {reportError && (
                <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-200">
                  {reportError}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setReportError('');
                    setShowPrintReportModal(false);
                  }}
                  className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReporteGeneral(reportFrom, reportTo, reportScope, selectedEmployeeIds)}
                  disabled={printingReport}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Printer className="h-4 w-4" />
                  {printingReport ? 'Generando...' : 'Generar PDF'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {showTotalReportModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setShowTotalReportModal(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Imprimir reporte total</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Genera el reporte historico completo.
              </p>
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-slate-500">Empleados</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
                    <input
                      type="radio"
                      name="total-report-scope"
                      checked={totalReportScope === 'all'}
                      onChange={() => setTotalReportScope('all')}
                    />
                    Todos los empleados
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
                    <input
                      type="radio"
                      name="total-report-scope"
                      checked={totalReportScope === 'selected'}
                      onChange={() => setTotalReportScope('selected')}
                    />
                    Seleccionar empleados
                  </label>
                </div>
              </div>
              {totalReportScope === 'selected' && (
                <div className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-500">Seleccionados: {totalSelectedEmployeeIds.length}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTotalSelectedEmployeeIds(reportEmployees.map((e) => e.id))}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Todos
                      </button>
                      <button
                        type="button"
                        onClick={() => setTotalSelectedEmployeeIds([])}
                        className="text-xs font-semibold text-slate-500 hover:underline"
                      >
                        Ninguno
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={totalReportEmployeeQuery}
                    onChange={(e) => setTotalReportEmployeeQuery(e.target.value)}
                    placeholder="Buscar empleado..."
                    className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                    {reportEmployees
                      .filter((emp) => {
                        const fullName = formatEmpleadoName(emp.nombre || '', emp.apellido || null).toLowerCase();
                        return fullName.includes(totalReportEmployeeQuery.trim().toLowerCase());
                      })
                      .map((emp) => {
                        const fullName = formatEmpleadoName(emp.nombre || '', emp.apellido || null);
                        const checked = totalSelectedEmployeeIds.includes(emp.id);
                        return (
                          <label key={emp.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700/40">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTotalEmployeeSelection(emp.id)}
                            />
                            <span className="truncate">{fullName}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
              {totalReportError && (
                <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-200">
                  {totalReportError}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTotalReportError('');
                    setShowTotalReportModal(false);
                  }}
                  className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReporteTotal(totalReportScope, totalSelectedEmployeeIds)}
                  disabled={printingTotalReport}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Printer className="h-4 w-4" />
                  {printingTotalReport ? 'Generando...' : 'Generar PDF'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {activeModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setActiveModal(null)}>
            <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-slate-100 p-6 dark:border-slate-800">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {activeModal === 'faltas' && 'Faltas del periodo'}
                    {activeModal === 'consumos' && 'Consumo de mercaderia del periodo'}
                    {activeModal === 'adelantos' && 'Adelantos del periodo'}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">{stats.periodoLabel}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintModal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir PDF
                  </button>
                  <button onClick={() => setActiveModal(null)} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <X className="h-5 w-5 text-slate-500" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {activeModal === 'faltas' && (
                  faltasData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">No hay faltas registradas en este periodo.</p>
                  ) : (
                    <>
                      <div className="mb-4 grid gap-2 sm:grid-cols-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Total</p>
                          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{stats.totalFaltas}</p>
                        </div>
                        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-900/50 dark:bg-rose-900/20">
                          <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Sin certificado</p>
                          <p className="mt-1 text-xl font-bold text-rose-800 dark:text-rose-200">{stats.faltasSinCert}</p>
                        </div>
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-900/20">
                          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Con certificado</p>
                          <p className="mt-1 text-xl font-bold text-amber-800 dark:text-amber-200">{stats.faltasConCert}</p>
                        </div>
                        <div className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 dark:border-cyan-900/50 dark:bg-cyan-900/20">
                          <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">ART</p>
                          <p className="mt-1 text-xl font-bold text-cyan-800 dark:text-cyan-200">{stats.faltasArt}</p>
                        </div>
                      </div>
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Empleado</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Fecha</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Tipo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                          {faltasData.map((f) => (
                            <tr key={f.id}>
                              <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">{formatEmpleadoName(f.empleado_nombre, f.empleado_apellido)}</td>
                              <td className="py-3 font-mono text-sm text-slate-500">{formatDateDisplay(f.fecha)}</td>
                              <td className="py-3">
                                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                                  f.tipo === 'falta_sin_cert' || f.tipo === 'falta_sin_aviso' ? 'bg-red-100 text-red-700' :
                                  f.tipo === 'falta_con_cert' ? 'bg-amber-100 text-amber-700' :
                                  f.tipo === 'falta_art' ? 'bg-cyan-100 text-cyan-700' :
                                  'bg-slate-100 text-slate-600'
                                }`}>
                                  {TIPO_LABELS[f.tipo] || f.tipo?.replace(/_/g, ' ') || 'Falta'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </>
                  )
                )}

                {activeModal === 'consumos' && (
                  consumosData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">No hay consumo de mercaderia registrado en este periodo.</p>
                  ) : (
                    <>
                      <div className="mb-4 grid gap-2 sm:grid-cols-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Total</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(consumosStats.total)}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Registros</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{consumosData.length}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Promedio</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(consumosStats.avg)}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Maximo</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(consumosStats.max)}</p>
                        </div>
                      </div>
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Empleado</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Fecha</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Descripcion</th>
                            <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                          {consumosData.map((c) => (
                            <tr key={c.id}>
                              <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">{formatEmpleadoName(c.empleado_nombre, c.empleado_apellido)}</td>
                              <td className="py-3 font-mono text-sm text-slate-500">{formatDateDisplay(c.fecha)}</td>
                              <td className="py-3 text-sm text-slate-600 dark:text-slate-400">{c.descripcion || '-'}</td>
                              <td className="py-3 text-right text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(c.monto)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                        <span className="text-sm text-slate-500">{consumosData.length} registros</span>
                        <span className="text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(stats.totalConsumos)}</span>
                      </div>
                    </>
                  )
                )}

                {activeModal === 'adelantos' && (
                  adelantosData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">No hay adelantos registrados en este periodo.</p>
                  ) : (
                    <>
                      <div className="mb-4 grid gap-2 sm:grid-cols-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Total</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(adelantosStats.total)}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Registros</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{adelantosData.length}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Promedio</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(adelantosStats.avg)}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                          <p className="text-[11px] font-semibold text-slate-500">Maximo</p>
                          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(adelantosStats.max)}</p>
                        </div>
                      </div>
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Empleado</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Fecha</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Descripcion</th>
                            <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                          {adelantosData.map((a) => (
                            <tr key={a.id}>
                              <td className="py-3 text-sm font-medium text-slate-900 dark:text-white">{formatEmpleadoName(a.empleado_nombre, a.empleado_apellido)}</td>
                              <td className="py-3 font-mono text-sm text-slate-500">{formatDateDisplay(a.fecha)}</td>
                              <td className="py-3 text-sm text-slate-600 dark:text-slate-400">{a.descripcion || '-'}</td>
                              <td className="py-3 text-right text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(a.monto)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                        <span className="text-sm text-slate-500">{adelantosData.length} registros</span>
                        <span className="text-lg font-bold text-slate-900 dark:text-white">{formatCurrency(stats.totalAdelantos)}</span>
                      </div>
                    </>
                  )
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
