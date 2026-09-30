'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Pizza, ShieldCheck, Wallet, X, Printer } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { tienePresentismo } from '@/lib/empleados/presentismo';
import { clasificarLicenciaComoFalta, type TipoLicencia } from '@/lib/empleados/asistencias';
import { formatCurrency } from '@/lib/format';
import { DashboardKpi } from '@/components/DashboardKpi';
import { formatDateDisplay } from '../utils';
import ModalPortal from '@/components/ModalPortal';
import {
  getPeriodoLiquidacionRange,
  getPeriodoRangeForMonth,
} from '@/lib/empleadosPeriodos';
import { formatearInstanteAR } from '@/lib/fechas';

interface DashboardStats {
  totalFaltas: number;
  faltasSinCert: number;
  faltasConCert: number;
  faltasArt: number;
  totalConsumos: number;
  consumosCount: number;
  totalAdelantos: number;
  adelantosCount: number;
  presentismoPierden: number;
  presentismoMantienen: number;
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
  hideFilter = false,
  externalDateFrom,
  externalDateTo,
}: {
  empleadosCount: number;
  refreshTrigger?: number;
  compact?: boolean;
  autoOpenPrintReportToken?: string | null;
  canConfigurePeriods?: boolean;
  hideFilter?: boolean;
  externalDateFrom?: string;
  externalDateTo?: string;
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
    applyReportPeriodoSelection(reportPeriodMonth + 1, reportPeriodYear);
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
    if (hideFilter) return;
    applyPeriodoSelection(periodMonth + 1, periodYear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hideFilter) return;
    if (externalDateFrom === undefined || externalDateTo === undefined) return;
    setDateFrom(externalDateFrom);
    setDateTo(externalDateTo);
  }, [hideFilter, externalDateFrom, externalDateTo]);

  const yearOptions = (() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 9 }, (_, i) => currentYear - 4 + i);
  })();

  const applyPeriodoSelection = (month: number, year: number) => {
    const resolved = getPeriodoRangeForMonth(year, month);
    setDateFrom(resolved.from);
    setDateTo(resolved.to);
  };

  const applyReportPeriodoSelection = (month: number, year: number) => {
    const resolved = getPeriodoRangeForMonth(year, month);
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
          presentismoPierden: 0,
          presentismoMantienen: empleadosCount,
          periodoLabel: `${formatDateDisplay(dateFrom)} - ${formatDateDisplay(dateTo)}`,
        });
        setFaltasData([]);
        setConsumosData([]);
        setAdelantosData([]);
        return;
      }

      const [faltasRes, consumosRes, valesRes, tardesRes, ausenciasRes, vacacionesRes, licenciasRes] = await Promise.all([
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
        // Presentismo (sistema de fichajes QR): llegadas tarde reales.
        supabaseAny
          .from('empleados_fichajes')
          .select('empleado_id, estado')
          .eq('estado', 'tarde')
          .gte('fecha', dateFrom)
          .lte('fecha', dateTo),
        // Presentismo (sistema de asistencias): cualquier ausencia lo rompe,
        // sin importar la justificación (con certificado, sin certificado o ART).
        supabaseAny
          .from('empleados_ausencias')
          .select('empleado_id, justificacion')
          .gte('fecha', dateFrom)
          .lte('fecha', dateTo),
        // En vacaciones no se cobra presentismo: rangos que solapan el período.
        supabaseAny
          .from('empleados_vacaciones')
          .select('empleado_id')
          .lte('fecha_inicio', dateTo)
          .gte('fecha_fin', dateFrom),
        // Licencias: son faltas y rompen el presentismo, con o sin certificado.
        supabaseAny
          .from('empleados_licencias')
          .select('empleado_id')
          .lte('fecha_inicio', dateTo)
          .gte('fecha_fin', dateFrom),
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

      // Presentismo por empleado: pierde si tiene >= 1 falta (ausencia o licencia,
      // cualquier justificación), >= 3 llegadas tarde, o cualquier día de vacaciones.
      const presentismoMap = new Map<string, { faltas: number; tarde: number; vac: number }>();
      const getPresentismo = (id: string) =>
        presentismoMap.get(id) || { faltas: 0, tarde: 0, vac: 0 };
      (tardesRes.data || []).forEach((f: any) => {
        if (!f.empleado_id) return;
        const cur = getPresentismo(f.empleado_id);
        cur.tarde += 1;
        presentismoMap.set(f.empleado_id, cur);
      });
      (ausenciasRes.data || []).forEach((a: any) => {
        if (!a.empleado_id) return;
        const cur = getPresentismo(a.empleado_id);
        cur.faltas += 1;
        presentismoMap.set(a.empleado_id, cur);
      });
      (vacacionesRes.data || []).forEach((v: any) => {
        if (!v.empleado_id) return;
        const cur = getPresentismo(v.empleado_id);
        cur.vac += 1;
        presentismoMap.set(v.empleado_id, cur);
      });
      (licenciasRes.data || []).forEach((l: any) => {
        if (!l.empleado_id) return;
        const cur = getPresentismo(l.empleado_id);
        cur.faltas += 1;
        presentismoMap.set(l.empleado_id, cur);
      });
      // Criterio único: lib/empleados/presentismo.ts
      let presentismoPierden = 0;
      presentismoMap.forEach((v) => {
        const mantiene = tienePresentismo({
          faltas: v.faltas,
          llegadasTarde: v.tarde,
          vacaciones: v.vac,
        });
        if (!mantiene) presentismoPierden += 1;
      });
      const presentismoMantienen = Math.max(0, empleadosCount - presentismoPierden);

      setStats({
        totalFaltas: faltas.length,
        faltasSinCert: faltas.filter((f: any) => f.tipo === 'falta_sin_cert' || f.tipo === 'falta_sin_aviso').length,
        faltasConCert: faltas.filter((f: any) => f.tipo === 'falta_con_cert').length,
        faltasArt: faltas.filter((f: any) => f.tipo === 'falta_art').length,
        totalConsumos: consumos.reduce((sum: number, c: any) => sum + Number(c.monto ?? 0), 0),
        consumosCount: consumos.length,
        totalAdelantos: vales.reduce((sum: number, v: any) => sum + Number(v.monto ?? 0), 0),
        adelantosCount: vales.length,
        presentismoPierden,
        presentismoMantienen,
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
            className={`${compact ? 'rounded-xl p-3' : 'rounded-lg p-5'} animate-pulse border border-zinc-200 bg-white dark:border-dark-border dark:bg-dark-card`}
          >
            <div className="h-4 w-24 rounded bg-zinc-200 dark:bg-zinc-700" />
            <div className="mt-3 h-8 w-16 rounded bg-zinc-200 dark:bg-zinc-700" />
            <div className="mt-2 h-3 w-32 rounded bg-zinc-100 dark:bg-zinc-800" />
          </div>
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className={`${compact ? 'rounded-xl p-3 text-xs' : 'rounded-lg p-5 text-sm'} border border-zinc-200 bg-white text-center text-zinc-500 dark:border-dark-border dark:bg-dark-card`}>
        Sin datos para el rango seleccionado.
      </div>
    );
  }

  const consumosStats = getAmountStats(consumosData);
  const adelantosStats = getAmountStats(adelantosData);

  const dashboardCards = compact ? (
    <div className="grid grid-cols-2 gap-3 sm:max-w-[620px]">
      <button onClick={() => setActiveModal('faltas')} className="min-h-[116px] rounded-xl border border-zinc-200 bg-white px-5 py-4 text-left transition-shadow hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500">Faltas</p>
        <p className="mt-1 text-[2rem] font-bold leading-none text-zinc-900 dark:text-white">{stats.totalFaltas}</p>
        <p className="mt-2 text-xs text-zinc-500">{stats.faltasSinCert} sin certificado / {stats.faltasConCert} con certificado / {stats.faltasArt} ART</p>
      </button>
      <button onClick={() => setActiveModal('consumos')} className="min-h-[116px] rounded-xl border border-zinc-200 bg-white px-5 py-4 text-left transition-shadow hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500">Consumo de mercaderia</p>
        <p className="mt-1 text-[2rem] font-bold leading-none text-zinc-900 dark:text-white">{formatCurrency(stats.totalConsumos)}</p>
        <p className="mt-2 text-xs text-zinc-500">{stats.consumosCount} movimientos</p>
      </button>
      <button onClick={() => setActiveModal('adelantos')} className="min-h-[116px] rounded-xl border border-zinc-200 bg-white px-5 py-4 text-left transition-shadow hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500">Adelantos</p>
        <p className="mt-1 text-[2rem] font-bold leading-none text-zinc-900 dark:text-white">{formatCurrency(stats.totalAdelantos)}</p>
        <p className="mt-2 text-xs text-zinc-500">{stats.adelantosCount} movimientos</p>
      </button>
      <div className="min-h-[116px] rounded-xl border border-zinc-200 bg-white px-5 py-4 text-left dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold tracking-[0.08em] text-zinc-500">Presentismo</p>
        <p className="mt-1 text-[2rem] font-bold leading-none text-emerald-600 dark:text-emerald-400">{stats.presentismoMantienen}</p>
        <p className="mt-2 text-xs text-zinc-500">{stats.presentismoPierden} lo pierden</p>
      </div>
    </div>
  ) : (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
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
      <DashboardKpi
        label="Presentismo"
        value={String(stats.presentismoMantienen)}
        meta={`${stats.presentismoPierden} lo pierden (1 falta de cualquier tipo, 3 tardes, vacaciones o licencia sin certificado)`}
        icon={ShieldCheck}
        accent="emerald"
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
    const generado = formatearInstanteAR(new Date());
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
      // Acota cualquier query por empleado al alcance seleccionado.
      const scoped = (q: any) => (scope === 'selected' ? q.in('empleado_id', employeeIdsFilter) : q);

      // Para feriados cruzados por medianoche: un turno puede entrar la víspera
      // (fecha = día anterior) y salir en el feriado. Ampliamos el rango de
      // fichajes un día hacia atrás y decidimos por intersección de timestamps.
      const fromPrevDate = new Date(`${from}T12:00:00Z`);
      fromPrevDate.setUTCDate(fromPrevDate.getUTCDate() - 1);
      const fromPrev = fromPrevDate.toISOString().slice(0, 10);

      const [empleadosRes, consumosRes, valesRes, tardesRes, ausenciasRes, vacacionesRes, licenciasRes, feriadosRes, fichajesFeriadoRes] = await Promise.all([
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
        scoped(supabaseAny.from('empleados_consumos').select('empleado_id, monto').gte('fecha', from).lte('fecha', to)),
        scoped(supabaseAny.from('empleados_vales').select('empleado_id, monto, tipo').gte('fecha', from).lte('fecha', to)),
        // Sistema QR: llegadas tarde reales.
        scoped(supabaseAny.from('empleados_fichajes').select('empleado_id, estado').eq('estado', 'tarde').gte('fecha', from).lte('fecha', to)),
        // Sistema de asistencias: ausencias por justificación (sin/con cert, ART).
        scoped(supabaseAny.from('empleados_ausencias').select('empleado_id, fecha, justificacion').gte('fecha', from).lte('fecha', to)),
        // Vacaciones: rangos que se solapan con el período.
        scoped(supabaseAny.from('empleados_vacaciones').select('empleado_id, fecha_inicio, fecha_fin').lte('fecha_inicio', to).gte('fecha_fin', from)),
        // Licencias: cuentan como faltas, con o sin certificado.
        scoped(supabaseAny.from('empleados_licencias').select('empleado_id, fecha_inicio, fecha_fin, tipo, con_certificado').lte('fecha_inicio', to).gte('fecha_fin', from)),
        // Feriados del período (sus fechas) para detectar trabajo real.
        supabaseAny.from('feriados').select('fecha').gte('fecha', from).lte('fecha', to),
        // Fichajes con horario real (incluye la víspera) para intersectar feriados.
        scoped(supabaseAny.from('empleados_fichajes').select('empleado_id, hora_entrada, hora_salida').not('hora_entrada', 'is', null).gte('fecha', fromPrev).lte('fecha', to)),
      ]);

      if (empleadosRes.error) throw empleadosRes.error;
      if (consumosRes.error) throw consumosRes.error;
      if (valesRes.error) throw valesRes.error;
      if (tardesRes.error) throw tardesRes.error;
      if (ausenciasRes.error) throw ausenciasRes.error;
      if (vacacionesRes.error) throw vacacionesRes.error;
      if (licenciasRes.error) throw licenciasRes.error;
      if (feriadosRes.error) throw feriadosRes.error;
      if (fichajesFeriadoRes.error) throw fichajesFeriadoRes.error;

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
        licenciasSinCert: number;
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
          licenciasSinCert: 0,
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

      (tardesRes.data || []).forEach((f: any) => {
        const row = rowsMap.get(f.empleado_id);
        if (!row) return;
        row.llegadasTarde += 1;
      });

      // Fechas ya contadas como ausencia: una licencia sobre el mismo día no suma otra falta.
      const ausenciaFechasPorEmpleado = new Map<string, Set<string>>();
      (ausenciasRes.data || []).forEach((a: any) => {
        const row = rowsMap.get(a.empleado_id);
        if (!row) return;
        const fecha = String(a.fecha || '').slice(0, 10);
        let set = ausenciaFechasPorEmpleado.get(a.empleado_id);
        if (!set) { set = new Set(); ausenciaFechasPorEmpleado.set(a.empleado_id, set); }
        set.add(fecha);
        const j = String(a.justificacion || '');
        if (j === 'con_certificado') row.faltasConCert += 1;
        else if (j === 'con_art') row.art += 1;
        else row.faltasSinCert += 1; // sin_certificado (injustificada)
      });

      // Feriado trabajado = el intervalo [entrada, salida] del fichaje se cruza
      // con el día calendario del feriado (00:00–24:00, hora Argentina UTC-3).
      // Resuelve el cruce de medianoche sin depender del campo `fecha`.
      const feriadoDias = (feriadosRes.data || []).map((f: any) => {
        const fecha = String(f.fecha).slice(0, 10);
        const start = Date.parse(`${fecha}T00:00:00-03:00`);
        return { fecha, start, end: start + 86400000 };
      });
      const feriadoPorEmpleado = new Map<string, Set<string>>();
      (fichajesFeriadoRes.data || []).forEach((fi: any) => {
        if (!fi.empleado_id || !fi.hora_entrada) return;
        const entrada = Date.parse(fi.hora_entrada);
        const salida = fi.hora_salida ? Date.parse(fi.hora_salida) : entrada;
        for (const fd of feriadoDias) {
          if (entrada < fd.end && salida > fd.start) {
            let set = feriadoPorEmpleado.get(fi.empleado_id);
            if (!set) { set = new Set(); feriadoPorEmpleado.set(fi.empleado_id, set); }
            set.add(fd.fecha);
          }
        }
      });
      feriadoPorEmpleado.forEach((set, empId) => {
        const row = rowsMap.get(empId);
        if (row) row.feriados = set.size;
      });

      // Vacaciones: cuenta los días del rango que caen dentro del período.
      const clampFecha = (d: string) => (d < from ? from : d > to ? to : d);
      (vacacionesRes.data || []).forEach((v: any) => {
        const row = rowsMap.get(v.empleado_id);
        if (!row) return;
        const ini = clampFecha(String(v.fecha_inicio));
        const fin = clampFecha(String(v.fecha_fin));
        const dias = Math.floor((Date.parse(fin) - Date.parse(ini)) / 86400000) + 1;
        if (dias > 0) row.vacaciones += dias;
        row.vacacionesFechas.push(ini, fin);
      });

      // Licencias: cada día del rango dentro del período cuenta como falta, y el
      // tipo/certificado decide la columna (ver lib/empleados/asistencias.ts).
      (licenciasRes.data || []).forEach((l: any) => {
        const row = rowsMap.get(l.empleado_id);
        if (!row) return;
        const ini = clampFecha(String(l.fecha_inicio).slice(0, 10));
        const fin = clampFecha(String(l.fecha_fin).slice(0, 10));
        if (Date.parse(fin) < Date.parse(ini)) return;
        const yaContadas = ausenciaFechasPorEmpleado.get(l.empleado_id);
        const justificacion = clasificarLicenciaComoFalta(
          (l.tipo ?? null) as TipoLicencia | null,
          l.con_certificado ?? null,
        );
        for (let t = Date.parse(ini); t <= Date.parse(fin); t += 86400000) {
          const iso = new Date(t).toISOString().slice(0, 10);
          if (yaContadas?.has(iso)) continue;
          if (l.con_certificado === false) row.licenciasSinCert += 1;
          if (justificacion === 'con_certificado') row.faltasConCert += 1;
          else if (justificacion === 'con_art') row.art += 1;
          else row.faltasSinCert += 1;
        }
      });

      const rows = Array.from(rowsMap.values()).map((row) => {
        // Criterio único: lib/empleados/presentismo.ts
        const hasPresentismo = tienePresentismo({
          faltas: row.faltasConCert + row.faltasSinCert + row.art,
          llegadasTarde: row.llegadasTarde,
          vacaciones: row.vacaciones,
        });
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

      const generatedAt = formatearInstanteAR(new Date());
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

  const isPeriodoFilterActive = Boolean(dateFrom && dateTo);
  const periodoSeleccionadoLabel = `${MONTH_NAMES[periodMonth]} ${periodYear}`;

  return (
    <>
      {!hideFilter && (
      <div className="mb-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="grid gap-2 lg:grid-cols-[minmax(0,0.85fr)_auto]">
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-500">Periodo (mes/año)</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={periodMonth}
                onChange={(e) => {
                  const nextMonth = Number(e.target.value);
                  setPeriodMonth(nextMonth);
                  applyPeriodoSelection(nextMonth + 1, periodYear);
                }}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                  applyPeriodoSelection(periodMonth + 1, nextYear);
                }}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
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
                  : 'border-zinc-200 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400'
              }`}
            >
              Quitar filtro por periodo
            </button>
          </div>
        </div>
        <div className={`mt-2 rounded-lg border px-3 py-2 text-xs font-medium ${
          isPeriodoFilterActive
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-900/20 dark:text-emerald-300'
            : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300'
        }`}>
          <span className="mr-2 inline-flex items-center rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] dark:bg-zinc-900/60">
            {isPeriodoFilterActive ? 'FILTRO ACTIVO' : 'SIN FILTRO'}
          </span>
          {isPeriodoFilterActive
            ? `Periodo seleccionado: ${periodoSeleccionadoLabel} (${formatDateDisplay(dateFrom)} - ${formatDateDisplay(dateTo)}).`
            : 'Mostrando todos los periodos.'}
        </div>
      </div>
      )}

      {activeModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setActiveModal(null)}>
            <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-zinc-100 p-6 dark:border-zinc-800">
                <div>
                  <h2 className="text-xl font-bold text-zinc-900 dark:text-white">
                    {activeModal === 'faltas' && 'Faltas del periodo'}
                    {activeModal === 'consumos' && 'Consumo de mercaderia del periodo'}
                    {activeModal === 'adelantos' && 'Adelantos del periodo'}
                  </h2>
                  <p className="mt-0.5 text-sm text-zinc-500">{stats.periodoLabel}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintModal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir PDF
                  </button>
                  <button onClick={() => setActiveModal(null)} className="rounded-full p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                    <X className="h-5 w-5 text-zinc-500" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {activeModal === 'faltas' && (
                  faltasData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-zinc-500">No hay faltas registradas en este periodo.</p>
                  ) : (
                    <>
                      <div className="mb-4 grid gap-2 sm:grid-cols-4">
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Total</p>
                          <p className="mt-1 text-xl font-bold text-zinc-900 dark:text-white">{stats.totalFaltas}</p>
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
                          <tr className="border-b border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Empleado</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Fecha</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Tipo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-50 dark:divide-zinc-800">
                          {faltasData.map((f) => (
                            <tr key={f.id}>
                              <td className="py-3 text-sm font-medium text-zinc-900 dark:text-white">{formatEmpleadoName(f.empleado_nombre, f.empleado_apellido)}</td>
                              <td className="py-3 font-mono text-sm text-zinc-500">{formatDateDisplay(f.fecha)}</td>
                              <td className="py-3">
                                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                                  f.tipo === 'falta_sin_cert' || f.tipo === 'falta_sin_aviso' ? 'bg-red-100 text-red-700' :
                                  f.tipo === 'falta_con_cert' ? 'bg-amber-100 text-amber-700' :
                                  f.tipo === 'falta_art' ? 'bg-cyan-100 text-cyan-700' :
                                  'bg-zinc-100 text-zinc-600'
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
                    <p className="py-8 text-center text-sm text-zinc-500">No hay consumo de mercaderia registrado en este periodo.</p>
                  ) : (
                    <>
                      <div className="mb-4 grid gap-2 sm:grid-cols-4">
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Total</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(consumosStats.total)}</p>
                        </div>
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Registros</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{consumosData.length}</p>
                        </div>
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Promedio</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(consumosStats.avg)}</p>
                        </div>
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Maximo</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(consumosStats.max)}</p>
                        </div>
                      </div>
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Empleado</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Fecha</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Descripcion</th>
                            <th className="px-3 py-2 text-right text-xs font-semibold text-zinc-500">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-50 dark:divide-zinc-800">
                          {consumosData.map((c) => (
                            <tr key={c.id}>
                              <td className="py-3 text-sm font-medium text-zinc-900 dark:text-white">{formatEmpleadoName(c.empleado_nombre, c.empleado_apellido)}</td>
                              <td className="py-3 font-mono text-sm text-zinc-500">{formatDateDisplay(c.fecha)}</td>
                              <td className="py-3 text-sm text-zinc-600 dark:text-zinc-400">{c.descripcion || '-'}</td>
                              <td className="py-3 text-right text-sm font-semibold text-zinc-900 dark:text-white">{formatCurrency(c.monto)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4 dark:border-zinc-800">
                        <span className="text-sm text-zinc-500">{consumosData.length} registros</span>
                        <span className="text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(stats.totalConsumos)}</span>
                      </div>
                    </>
                  )
                )}

                {activeModal === 'adelantos' && (
                  adelantosData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-zinc-500">No hay adelantos registrados en este periodo.</p>
                  ) : (
                    <>
                      <div className="mb-4 grid gap-2 sm:grid-cols-4">
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Total</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(adelantosStats.total)}</p>
                        </div>
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Registros</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{adelantosData.length}</p>
                        </div>
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Promedio</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(adelantosStats.avg)}</p>
                        </div>
                        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-800/50">
                          <p className="text-[11px] font-semibold text-zinc-500">Maximo</p>
                          <p className="mt-1 text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(adelantosStats.max)}</p>
                        </div>
                      </div>
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-zinc-100 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Empleado</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Fecha</th>
                            <th className="px-3 py-2 text-left text-xs font-semibold text-zinc-500">Descripcion</th>
                            <th className="px-3 py-2 text-right text-xs font-semibold text-zinc-500">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-50 dark:divide-zinc-800">
                          {adelantosData.map((a) => (
                            <tr key={a.id}>
                              <td className="py-3 text-sm font-medium text-zinc-900 dark:text-white">{formatEmpleadoName(a.empleado_nombre, a.empleado_apellido)}</td>
                              <td className="py-3 font-mono text-sm text-zinc-500">{formatDateDisplay(a.fecha)}</td>
                              <td className="py-3 text-sm text-zinc-600 dark:text-zinc-400">{a.descripcion || '-'}</td>
                              <td className="py-3 text-right text-sm font-semibold text-zinc-900 dark:text-white">{formatCurrency(a.monto)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4 dark:border-zinc-800">
                        <span className="text-sm text-zinc-500">{adelantosData.length} registros</span>
                        <span className="text-lg font-bold text-zinc-900 dark:text-white">{formatCurrency(stats.totalAdelantos)}</span>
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
