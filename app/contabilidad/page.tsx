'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DollarSign, FileDown, Pencil, Plus, Save, Search, Settings, Trash2, X } from 'lucide-react';
import { descargarResumenPdf } from '@/lib/contabilidad/descargarResumenPdf';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import ModalPortal from '@/components/ModalPortal';
import { ProductCombobox } from '@/components/inputs/ProductCombobox';
import ConfirmationModal from '@/components/ConfirmationModal';
import { PeriodoSelector } from './components/ResumenUI';
import ReventaResumenView from './components/ReventaResumenView';
import SanguchitosResumenView from './components/SanguchitosResumenView';
import FanzolatoResumenView from './components/FanzolatoResumenView';
import EmpleadosResumenView from './components/EmpleadosResumenView';
import ResumenGlobalView from './components/ResumenGlobalView';

type SucursalMovimiento = 'don_bosco' | 'fanzolato';

const SUCURSALES: Array<{ value: SucursalMovimiento; label: string }> = [
  { value: 'don_bosco', label: 'Don Bosco' },
  { value: 'fanzolato', label: 'Fanzolato' },
];

const sucursalLabel = (valor: string | null | undefined) =>
  SUCURSALES.find((s) => s.value === valor)?.label ?? 'Don Bosco';

type SubTab = 'movimientos' | 'resumen' | 'reventa' | 'sanguchitos' | 'fanzolato' | 'empleados';

type Gasto = {
  id: string;
  fecha: string;
  anio: number;
  mes: number;
  concepto: string;
  detalle: string | null;
  forma_pago: string;
  monto: number;
  observaciones: string | null;
  sucursal: SucursalMovimiento;
  created_at: string;
};

type ParamItem = {
  id: string;
  nombre: string;
};

type GastoForm = {
  tipo: 'gasto' | 'cierre_z';
  fecha: string;
  concepto: string;
  detalle: string;
  forma_pago: string;
  monto: string;
  observaciones: string;
  sucursal: SucursalMovimiento;
};

const MESES = [
  { value: 1, label: 'Enero' },
  { value: 2, label: 'Febrero' },
  { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Mayo' },
  { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' },
  { value: 11, label: 'Noviembre' },
  { value: 12, label: 'Diciembre' },
];

const CONCEPTOS_DEFAULT = [
  'Casa',
  'Cuenta Marcela',
  'Gastos generales',
  'Gastos sucursal',
  'Mantenimiento',
  'Otros gastos Panaderia',
  'Semanal',
  'Gastos personales',
  'Proveedores',
  'Servicios Panaderia',
];

const FORMAS_PAGO_DEFAULT = [
  'Cheque BBVA',
  'Deposito Macro',
  'Efectivo',
  'Transferencia Macro',
  'Transferencia SAS',
  'Transferencia Mercado Pago Panaderia',
  'Transferencia Mercado Pago Yerba Buena',
  'Transferencia BBVA',
  'Servicios Panaderia',
];

const toDateInputValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseDateParts = (dateValue: string): { year: number; month: number; day: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
};

const formatDateDisplay = (dateValue: string) => {
  const parts = parseDateParts(dateValue);
  if (!parts) return '-';
  const date = new Date(parts.year, parts.month - 1, parts.day);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
};

const isMissingTableError = (error: any) => {
  const message = String(error?.message ?? '').toLowerCase();
  const details = String(error?.details ?? '').toLowerCase();
  return error?.code === '42P01' || message.includes('does not exist') || details.includes('does not exist');
};

const CIERRE_Z_CONCEPTO = 'Cierre Z';
const CIERRE_Z_FORMA_PAGO = '-';
const CIERRE_Z_DETALLE = 'Ingreso';
const CIERRE_Z_MOVIMIENTO_LABEL = 'Ingreso';
const INGRESO_SUBOPCIONES = ['Cierre Z Don Bosco', 'Reventa', 'Pagos recibidos', 'Saldo de inicio de banco'] as const;
// Concepto que viene de Fanzolato — se reconoce como ingreso pero no aparece en el dropdown manual
const CIERRE_CONCEPTOS_FANZOLATO = ['Cierre Z Yerba Buena'];
const INGRESO_CONCEPTOS = new Set(
  [CIERRE_Z_CONCEPTO, 'Ingreso', ...INGRESO_SUBOPCIONES, ...CIERRE_CONCEPTOS_FANZOLATO].map((item) => item.trim().toLowerCase())
);

const isCierreZConcepto = (concepto: string | null | undefined) =>
  INGRESO_CONCEPTOS.has(String(concepto ?? '').trim().toLowerCase());

const isIngresoConcepto = (concepto: string | null | undefined) =>
  isCierreZConcepto(concepto);

const isIngresoMovimiento = (item: Pick<Gasto, 'concepto' | 'forma_pago'>) =>
  isIngresoConcepto(item.concepto) || String(item.forma_pago ?? '').trim() === CIERRE_Z_FORMA_PAGO;

const getPeriodoMovimiento = (item: Pick<Gasto, 'fecha' | 'anio' | 'mes'>) => {
  const parsed = parseDateParts(String(item.fecha ?? ''));
  return {
    anio: Number(item.anio ?? parsed?.year ?? 0),
    mes: Number(item.mes ?? parsed?.month ?? 0),
  };
};

const createInitialForm = (): GastoForm => ({
  tipo: 'gasto',
  fecha: toDateInputValue(new Date()),
  concepto: '',
  detalle: '',
  forma_pago: '',
  monto: '',
  observaciones: '',
  sucursal: 'don_bosco',
});

export default function GastosPage() {
  const { isAdmin, isDeveloper, isEstudio } = useAuth();
  const canManageMovements = isAdmin || isDeveloper;
  const canAccess = canManageMovements || isEstudio;
  const { showToast, ToastContainer } = useToast();
  const [items, setItems] = useState<Gasto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState<'todos' | 'ingreso' | 'egreso'>('todos');
  const [mesFiltro, setMesFiltro] = useState<number>(() => new Date().getMonth() + 1);
  const [anioFiltro, setAnioFiltro] = useState<number>(() => new Date().getFullYear());
  const [exportingMovimientos, setExportingMovimientos] = useState(false);
  const [form, setForm] = useState<GastoForm>(createInitialForm);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTipoModalOpen, setIsTipoModalOpen] = useState(false);
  const [showIngresoSubopciones, setShowIngresoSubopciones] = useState(false);
  const [isParamsModalOpen, setIsParamsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Gasto | null>(null);
  const [conceptosCatalogo, setConceptosCatalogo] = useState<ParamItem[]>([]);
  const [formasPagoCatalogo, setFormasPagoCatalogo] = useState<ParamItem[]>([]);
  const [parametrosLoading, setConfiguraciónLoading] = useState(true);
  const [paramSaving, setParamSaving] = useState(false);
  const [nuevoConcepto, setNuevoConcepto] = useState('');
  const [nuevaFormaPago, setNuevaFormaPago] = useState('');
  const [subTab, setSubTab] = useState<SubTab>('movimientos');
  const now = new Date();
  const [analisisYear, setAnalisisYear] = useState(now.getFullYear());
  const [analisisMonth, setAnalisisMonth] = useState(now.getMonth() + 1);


  const fetchGastos = useCallback(async () => {
    try {
      setLoading(true);
      let { data, error } = await (supabase as any)
        .from('gastos')
        .select('*')
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        const message = String(error?.message ?? '').toLowerCase();
        if (message.includes('fecha')) {
          const fallback = await (supabase as any)
            .from('gastos')
            .select('*')
            .order('anio', { ascending: false })
            .order('mes', { ascending: false })
            .order('created_at', { ascending: false });
          data = fallback.data;
          error = fallback.error;
        }
      }

      if (error) throw error;
      const mapped = ((data ?? []) as any[]).map((item) => ({
        ...item,
        fecha:
          item.fecha ??
          `${String(Number(item.anio ?? new Date().getFullYear())).padStart(4, '0')}-${String(
            Number(item.mes ?? new Date().getMonth() + 1)
          ).padStart(2, '0')}-01`,
      }));
      setItems(mapped as Gasto[]);
    } catch (error) {
      console.error('Error cargando gastos:', error);
      showToast('No se pudieron cargar los gastos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const fetchConfiguración = useCallback(async () => {
    try {
      setConfiguraciónLoading(true);
      const [conceptosRes, formasRes] = await Promise.all([
        (supabase as any).from('gastos_conceptos').select('id, nombre').order('nombre'),
        (supabase as any).from('gastos_formas_pago').select('id, nombre').order('nombre'),
      ]);

      if (conceptosRes.error && !isMissingTableError(conceptosRes.error)) throw conceptosRes.error;
      if (formasRes.error && !isMissingTableError(formasRes.error)) throw formasRes.error;

      setConceptosCatalogo(((conceptosRes.data ?? []) as ParamItem[]) || []);
      setFormasPagoCatalogo(((formasRes.data ?? []) as ParamItem[]) || []);
    } catch (error) {
      console.error('Error cargando parametros de contabilidad:', error);
      showToast('No se pudieron cargar los parametros.', 'error');
    } finally {
      setConfiguraciónLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!canAccess) return;
    void Promise.all([fetchGastos(), fetchConfiguración()]);
  }, [canAccess, fetchGastos, fetchConfiguración]);

  const conceptosOptions = useMemo(() => {
    const dynamicGastos = items.map((item) => item.concepto).filter(Boolean);
    const catalogo = conceptosCatalogo.map((item) => item.nombre).filter(Boolean);
    return Array.from(new Set([...CONCEPTOS_DEFAULT, ...catalogo, ...dynamicGastos]));
  }, [items, conceptosCatalogo]);

  const formaPagoOptions = useMemo(() => {
    const dynamicGastos = items.map((item) => item.forma_pago).filter(Boolean);
    const catalogo = formasPagoCatalogo.map((item) => item.nombre).filter(Boolean);
    return Array.from(new Set([...FORMAS_PAGO_DEFAULT, ...catalogo, ...dynamicGastos]));
  }, [items, formasPagoCatalogo]);

  const aniosDisponibles = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear()]);
    items.forEach((item) => {
      const { anio } = getPeriodoMovimiento(item);
      if (anio) set.add(anio);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [items]);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      if (tipoFiltro === 'ingreso' && !isIngresoMovimiento(item)) return false;
      if (tipoFiltro === 'egreso' && isIngresoMovimiento(item)) return false;
      if (anioFiltro || mesFiltro) {
        const { anio, mes } = getPeriodoMovimiento(item);
        if (anioFiltro && anio !== anioFiltro) return false;
        if (mesFiltro && mes !== mesFiltro) return false;
      }
      if (!term) return true;
      return [item.fecha, formatDateDisplay(item.fecha), item.concepto, item.detalle, item.forma_pago, item.observaciones, sucursalLabel(item.sucursal)]
        .map((v) => String(v ?? '').toLowerCase())
        .some((v) => v.includes(term));
    });
  }, [items, query, tipoFiltro, mesFiltro, anioFiltro]);

  const totalesFiltrados = useMemo(() => {
    return filteredItems.reduce(
      (acc, item) => {
        const monto = Number(item.monto ?? 0);
        if (!Number.isFinite(monto)) return acc;
        if (isIngresoMovimiento(item)) {
          acc.ingresos += monto;
        } else {
          acc.egresos += monto;
        }
        return acc;
      },
      { ingresos: 0, egresos: 0 }
    );
  }, [filteredItems]);

  const resumenMensual = useMemo(() => {
    const map = new Map<string, { anio: number; mes: number; saldo: number }>();
    items.forEach((item) => {
      const parsed = parseDateParts(item.fecha);
      const anio = Number(item.anio ?? parsed?.year ?? 0);
      const mes = Number(item.mes ?? parsed?.month ?? 0);
      if (!anio || !mes) return;
      const key = `${anio}-${mes}`;
      const monto = Number(item.monto ?? 0);
      const signedMonto = isIngresoMovimiento(item) ? monto : -monto;
      const prev = map.get(key);
      if (prev) {
        prev.saldo += signedMonto;
      } else {
        map.set(key, { anio, mes, saldo: signedMonto });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.anio !== b.anio) return b.anio - a.anio;
      return b.mes - a.mes;
    });
  }, [items]);

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(value);

  const handleExportMovimientos = async () => {
    setExportingMovimientos(true);
    try {
      const tipoLabel = tipoFiltro === 'ingreso' ? 'Ingresos' : tipoFiltro === 'egreso' ? 'Egresos' : 'Todos';
      const term = query.trim();
      const mesLabel = mesFiltro ? MESES.find((mes) => mes.value === mesFiltro)?.label ?? '' : '';
      const anioLabel = anioFiltro ? String(anioFiltro) : '';
      const periodoLabel = [mesLabel, anioLabel].filter(Boolean).join(' ') || 'Todos los períodos';
      await descargarResumenPdf({
        titulo: 'Contabilidad — Movimientos',
        periodo: `${periodoLabel} · Filtro: ${tipoLabel}${term ? ` · "${term}"` : ''}`,
        filename: `contabilidad-movimientos-${toDateInputValue(new Date())}`,
        orientation: 'landscape',
        kpis: [
          { label: 'Ingresos filtrados', value: formatCurrency(totalesFiltrados.ingresos), tone: 'positive' },
          { label: 'Egresos filtrados', value: formatCurrency(totalesFiltrados.egresos), tone: 'negative' },
        ],
        secciones: [
          {
            titulo: 'Detalle de movimientos',
            columns: ['Fecha', 'Tipo', 'Sucursal', 'Concepto', 'Detalle', 'Forma de pago', 'Monto', 'Observaciones'],
            columnWidths: [1.2, 0.9, 1.1, 1.5, 1.5, 1.3, 1.1, 1.4],
            emptyLabel: 'No hay movimientos con el filtro actual.',
            rows: filteredItems.map((item) => [
              formatDateDisplay(item.fecha),
              isIngresoMovimiento(item) ? 'Ingreso' : 'Egreso',
              sucursalLabel(item.sucursal),
              item.concepto,
              item.detalle && item.detalle !== CIERRE_Z_DETALLE ? item.detalle : '-',
              isIngresoMovimiento(item) ? '-' : item.forma_pago,
              formatCurrency(Number(item.monto ?? 0)),
              item.observaciones || '-',
            ]),
          },
          {
            titulo: 'Resumen mensual',
            columns: ['Período', 'Saldo'],
            emptyLabel: 'Sin datos para el resumen mensual.',
            rows: resumenMensual.map((row) => [
              `${MESES.find((mes) => mes.value === row.mes)?.label ?? row.mes} ${row.anio}`,
              formatCurrency(row.saldo),
            ]),
          },
        ],
      });
    } catch (error) {
      console.error('Error exportando PDF de movimientos:', error);
      showToast('No se pudo generar el PDF.', 'error');
    } finally {
      setExportingMovimientos(false);
    }
  };

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
    setIsTipoModalOpen(false);
    setShowIngresoSubopciones(false);
    setEditingId(null);
    setForm(createInitialForm());
  };

  const openTipoMovimientoModal = () => {
    if (!canManageMovements) return;
    setShowIngresoSubopciones(false);
    setIsTipoModalOpen(true);
  };

  const openCreateModal = (tipo: 'gasto' | 'cierre_z', ingresoConcepto?: string) => {
    if (!canManageMovements) return;
    setEditingId(null);
    if (tipo === 'cierre_z') {
      setForm({
        tipo,
        fecha: toDateInputValue(new Date()),
        concepto: ingresoConcepto?.trim() || INGRESO_SUBOPCIONES[0],
        detalle: CIERRE_Z_DETALLE,
        forma_pago: CIERRE_Z_FORMA_PAGO,
        monto: '',
        observaciones: '',
        // "Cierre Z Yerba Buena" es Fanzolato; el resto arranca en Don Bosco.
        sucursal: /yerba buena/i.test(ingresoConcepto ?? '') ? 'fanzolato' : 'don_bosco',
      });
    } else {
      setForm(createInitialForm());
    }
    setShowIngresoSubopciones(false);
    setIsTipoModalOpen(false);
    setIsModalOpen(true);
  };

  const openEditModal = (item: Gasto) => {
    if (!canManageMovements) return;
    setEditingId(item.id);
    const tipo = isIngresoMovimiento(item) ? 'cierre_z' : 'gasto';
    setForm({
      tipo,
      fecha: item.fecha ?? `${String(item.anio).padStart(4, '0')}-${String(item.mes).padStart(2, '0')}-01`,
      concepto: item.concepto,
      detalle: isIngresoMovimiento(item) ? CIERRE_Z_DETALLE : item.detalle ?? '',
      forma_pago: isIngresoMovimiento(item) ? CIERRE_Z_FORMA_PAGO : item.forma_pago,
      monto: String(Number(item.monto ?? 0)),
      observaciones: item.observaciones ?? '',
      sucursal: item.sucursal === 'fanzolato' ? 'fanzolato' : 'don_bosco',
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!canManageMovements) {
      showToast('Tu perfil es de solo lectura.', 'info');
      return;
    }
    const fecha = form.fecha.trim();
    const isCierreZ = form.tipo === 'cierre_z';
    const concepto = isCierreZ ? CIERRE_Z_CONCEPTO : form.concepto.trim();
    const formaPago = isCierreZ ? CIERRE_Z_FORMA_PAGO : form.forma_pago.trim();
    const detalle = isCierreZ ? CIERRE_Z_DETALLE : form.detalle.trim();
    const monto = Number(form.monto);
    const fechaParts = parseDateParts(fecha);

    if (!fechaParts || !Number.isFinite(monto)) {
      showToast('Completa fecha y monto.', 'error');
      return;
    }
    if (!isCierreZ && (!concepto || !formaPago)) {
      showToast('Completa concepto, forma de pago y monto.', 'error');
      return;
    }
    if (monto < 0) {
      showToast('El monto debe ser mayor o igual a 0.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fecha,
        anio: fechaParts.year,
        mes: fechaParts.month,
        concepto,
        detalle: detalle || null,
        forma_pago: formaPago,
        monto: Number(monto.toFixed(2)),
        observaciones: form.observaciones.trim() || null,
        sucursal: form.sucursal,
      };

      if (editingId) {
        const { error } = await (supabase as any).from('gastos').update(payload).eq('id', editingId);
        if (error) throw error;
        showToast(isCierreZ ? 'Ingreso actualizado.' : 'Gasto actualizado.', 'success');
      } else {
        const { error } = await (supabase as any).from('gastos').insert(payload);
        if (error) throw error;
        showToast(isCierreZ ? 'Ingreso registrado.' : 'Gasto agregado.', 'success');
      }

      closeModal();
      await fetchGastos();
    } catch (error) {
      console.error('Error guardando gasto:', error);
      showToast('No se pudo guardar el gasto.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addConcepto = async () => {
    if (!canManageMovements) return;
    const nombre = nuevoConcepto.trim();
    if (!nombre) return;
    setParamSaving(true);
    try {
      const { error } = await (supabase as any).from('gastos_conceptos').insert({ nombre });
      if (error) throw error;
      setNuevoConcepto('');
      await fetchConfiguración();
      showToast('Concepto agregado.', 'success');
    } catch (error: any) {
      console.error('Error agregando concepto:', error);
      if (error?.code === '23505') {
        showToast('Ese concepto ya existe.', 'info');
      } else {
        showToast('No se pudo agregar el concepto.', 'error');
      }
    } finally {
      setParamSaving(false);
    }
  };

  const addFormaPago = async () => {
    if (!canManageMovements) return;
    const nombre = nuevaFormaPago.trim();
    if (!nombre) return;
    setParamSaving(true);
    try {
      const { error } = await (supabase as any).from('gastos_formas_pago').insert({ nombre });
      if (error) throw error;
      setNuevaFormaPago('');
      await fetchConfiguración();
      showToast('Forma de pago agregada.', 'success');
    } catch (error: any) {
      console.error('Error agregando forma de pago:', error);
      if (error?.code === '23505') {
        showToast('Esa forma de pago ya existe.', 'info');
      } else {
        showToast('No se pudo agregar la forma de pago.', 'error');
      }
    } finally {
      setParamSaving(false);
    }
  };

  const removeConcepto = async (id: string) => {
    if (!canManageMovements) return;
    setParamSaving(true);
    try {
      const { error } = await (supabase as any).from('gastos_conceptos').delete().eq('id', id);
      if (error) throw error;
      await fetchConfiguración();
      showToast('Concepto eliminado.', 'success');
    } catch (error) {
      console.error('Error eliminando concepto:', error);
      showToast('No se pudo eliminar el concepto.', 'error');
    } finally {
      setParamSaving(false);
    }
  };

  const removeFormaPago = async (id: string) => {
    if (!canManageMovements) return;
    setParamSaving(true);
    try {
      const { error } = await (supabase as any).from('gastos_formas_pago').delete().eq('id', id);
      if (error) throw error;
      await fetchConfiguración();
      showToast('Forma de pago eliminada.', 'success');
    } catch (error) {
      console.error('Error eliminando forma de pago:', error);
      showToast('No se pudo eliminar la forma de pago.', 'error');
    } finally {
      setParamSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!canManageMovements) return;
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    try {
      const { error } = await (supabase as any).from('gastos').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      showToast('Gasto eliminado.', 'success');
      await fetchGastos();
      setDeleteTarget(null);
    } catch (error) {
      console.error('Error eliminando gasto:', error);
      showToast('No se pudo eliminar el gasto.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  if (!canAccess) {
    return (
      <div className="app-module max-w-3xl mx-auto py-12">
        <div className="card text-center">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-white mb-2">Acceso restringido</h1>
          <p className="text-zinc-600 dark:text-zinc-400">Solo administrador, desarrollador o lector puede acceder.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-module max-w-screen-2xl mx-auto space-y-6">
      <header className="module-hero flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-brand dark:text-dark-accent" />
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 sm:text-xl">Contabilidad</h1>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Registro diario y control mensual de gastos.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManageMovements ? (
            <>
              <button
                type="button"
                onClick={() => setIsParamsModalOpen(true)}
                className="btn-secondary inline-flex items-center gap-2"
              >
                <Settings className="h-4 w-4" />
                Configuración
              </button>
              <button type="button" onClick={openTipoMovimientoModal} className="btn-primary inline-flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Agregar movimiento
              </button>
            </>
          ) : (
            <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              Perfil lector: solo lectura
            </span>
          )}
        </div>
      </header>

      <div className="module-subnav flex flex-wrap">
        {(
          [
            { key: 'movimientos', label: 'Movimientos' },
            ...(canAccess
              ? [
                  { key: 'resumen', label: 'Resumen' },
                  { key: 'reventa', label: 'Reventa' },
                  { key: 'sanguchitos', label: 'Sanguchitos' },
                  { key: 'fanzolato', label: 'Fanzolato' },
                  { key: 'empleados', label: 'Empleados' },
                ]
              : []),
          ] as Array<{ key: SubTab; label: string }>
        ).map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`module-tab ${subTab === key ? 'module-tab-active' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab !== 'movimientos' && canAccess && (
        <section className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
                {subTab === 'resumen'
                  ? 'Resumen general'
                  : subTab === 'reventa'
                    ? 'Reventa y egresos'
                    : subTab === 'sanguchitos'
                      ? 'Sanguchitos'
                      : subTab === 'fanzolato'
                        ? 'Fanzolato'
                        : 'Empleados'}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {subTab === 'resumen'
                  ? 'Ingresos y egresos de cada unidad de negocio en el período seleccionado.'
                  : 'Resumen del período seleccionado.'}
              </p>
            </div>
            <PeriodoSelector
              year={analisisYear}
              month={analisisMonth}
              onYearChange={setAnalisisYear}
              onMonthChange={setAnalisisMonth}
            />
          </div>
          {subTab === 'resumen' && <ResumenGlobalView year={analisisYear} month={analisisMonth} />}
          {subTab === 'reventa' && <ReventaResumenView year={analisisYear} month={analisisMonth} />}
          {subTab === 'sanguchitos' && <SanguchitosResumenView year={analisisYear} month={analisisMonth} />}
          {subTab === 'fanzolato' && <FanzolatoResumenView year={analisisYear} month={analisisMonth} />}
          {subTab === 'empleados' && <EmpleadosResumenView year={analisisYear} month={analisisMonth} />}
        </section>
      )}

      {subTab === 'movimientos' && (
        <>
      <section className="card space-y-4">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 dark:text-zinc-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input-field pl-10 w-full"
              placeholder="Buscar por fecha, concepto, forma de pago o detalle..."
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              value={mesFiltro}
              onChange={(e) => setMesFiltro(Number(e.target.value))}
              className="input-field !w-auto"
              aria-label="Filtrar por mes"
            >
              <option value={0}>Todos los meses</option>
              {MESES.map((mes) => (
                <option key={mes.value} value={mes.value}>
                  {mes.label}
                </option>
              ))}
            </select>
            <select
              value={anioFiltro}
              onChange={(e) => setAnioFiltro(Number(e.target.value))}
              className="input-field !w-auto"
              aria-label="Filtrar por año"
            >
              <option value={0}>Todos los años</option>
              {aniosDisponibles.map((anio) => (
                <option key={anio} value={anio}>
                  {anio}
                </option>
              ))}
            </select>
          </div>
          <div className="module-subnav">
            {([
              { key: 'todos', label: 'Todos' },
              { key: 'ingreso', label: 'Ingresos' },
              { key: 'egreso', label: 'Egresos' },
            ] as const).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTipoFiltro(key)}
                className={`module-tab ${tipoFiltro === key ? 'module-tab-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleExportMovimientos()}
            disabled={exportingMovimientos || filteredItems.length === 0}
            className="btn-secondary inline-flex items-center gap-2"
          >
            <FileDown className="h-4 w-4" />
            {exportingMovimientos ? 'Generando...' : 'Exportar PDF'}
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
              Ingresos filtrados
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(totalesFiltrados.ingresos)}
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
              Egresos filtrados
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {formatCurrency(totalesFiltrados.egresos)}
            </p>
          </div>
        </div>
        {loading ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando gastos...</p>
        ) : filteredItems.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">No hay gastos registrados.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
            <table className="min-w-full text-sm">
              <thead className="bg-zinc-100 dark:bg-zinc-800">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Fecha</th>
                  <th className="px-3 py-2 text-left font-semibold">Tipo</th>
                  <th className="px-3 py-2 text-left font-semibold">Sucursal</th>
                  <th className="px-3 py-2 text-left font-semibold">Concepto</th>
                  <th className="px-3 py-2 text-left font-semibold">Detalle</th>
                  <th className="px-3 py-2 text-left font-semibold">Forma de pago</th>
                  <th className="px-3 py-2 text-right font-semibold">Monto</th>
                  <th className="px-3 py-2 text-left font-semibold">Observaciones</th>
                  <th className="px-3 py-2 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id} className="border-t border-zinc-200 dark:border-zinc-700">
                    <td className="px-3 py-2">{formatDateDisplay(item.fecha)}</td>
                    <td className="px-3 py-2">
                      {isIngresoMovimiento(item) ? 'Ingreso' : 'Egreso'}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          item.sucursal === 'fanzolato'
                            ? 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'
                            : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                        }`}
                      >
                        {sucursalLabel(item.sucursal)}
                      </span>
                    </td>
                    <td className="px-3 py-2">{item.concepto}</td>
                    <td className="px-3 py-2">
                      {item.detalle && item.detalle !== CIERRE_Z_DETALLE ? item.detalle : '-'}
                    </td>
                    <td className="px-3 py-2">{isIngresoMovimiento(item) ? '-' : item.forma_pago}</td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        isIngresoMovimiento(item)
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {formatCurrency(Number(item.monto ?? 0))}
                    </td>
                    <td className="px-3 py-2">{item.observaciones || '-'}</td>
                    <td className="px-3 py-2">
                      {canManageMovements ? (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="btn-icon btn-icon-sm btn-icon-ghost text-zinc-700 dark:text-zinc-200"
                            title="Editar gasto"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            disabled={deletingId === item.id}
                            className="btn-icon btn-icon-sm btn-icon-ghost text-rose-600 dark:text-rose-300"
                            title={isIngresoMovimiento(item) ? 'Eliminar ingreso' : 'Eliminar gasto'}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-400 dark:text-zinc-500">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card space-y-4">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Resumen mensual</h2>
        {resumenMensual.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Todavia no hay datos para el resumen mensual.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-700">
            <table className="min-w-full text-sm">
              <thead className="bg-zinc-100 dark:bg-zinc-800">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Periodo</th>
                  <th className="px-3 py-2 text-right font-semibold">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {resumenMensual.map((row) => (
                  <tr key={`${row.anio}-${row.mes}`} className="border-t border-zinc-200 dark:border-zinc-700">
                    <td className="px-3 py-2">
                      {MESES.find((mes) => mes.value === row.mes)?.label ?? row.mes} {row.anio}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        row.saldo > 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : row.saldo < 0
                            ? 'text-rose-700 dark:text-rose-300'
                            : 'text-zinc-900 dark:text-white'
                      }`}
                    >
                      {formatCurrency(row.saldo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}

      {canManageMovements && isModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="card w-full max-w-4xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                  {editingId
                    ? form.tipo === 'cierre_z'
                      ? 'Editar ingreso'
                      : 'Editar egreso'
                    : form.tipo === 'cierre_z'
                      ? 'Agregar ingreso'
                      : 'Agregar egreso'}
                </h3>
                <button
                  type="button"
                  onClick={closeModal}
                  className="btn-icon btn-icon-sm btn-icon-ghost text-zinc-700 dark:text-zinc-200"
                  title="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <label className="label-field">Fecha</label>
                  <input
                    type="date"
                    value={form.fecha}
                    onChange={(e) => setForm((prev) => ({ ...prev, fecha: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div className="space-y-1">
                  <label className="label-field">Sucursal</label>
                  <select
                    value={form.sucursal}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sucursal: e.target.value as SucursalMovimiento }))
                    }
                    className="input-field"
                  >
                    {SUCURSALES.map((sucursal) => (
                      <option key={sucursal.value} value={sucursal.value}>
                        {sucursal.label}
                      </option>
                    ))}
                  </select>
                </div>
                {form.tipo === 'gasto' ? (
                  <>
                    <div className="space-y-1">
                      <label className="label-field">Concepto</label>
                      <ProductCombobox
                        value={form.concepto}
                        options={conceptosOptions.map((option) => ({ id: option, nombre: option }))}
                        onChange={(value) => setForm((prev) => ({ ...prev, concepto: value }))}
                        allowCustomValue
                        forceDarkText
                        placeholder="Selecciona o escribe"
                        className="input-field"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="label-field">Forma de pago</label>
                      <ProductCombobox
                        value={form.forma_pago}
                        options={formaPagoOptions.map((option) => ({ id: option, nombre: option }))}
                        onChange={(value) => setForm((prev) => ({ ...prev, forma_pago: value }))}
                        allowCustomValue
                        forceDarkText
                        placeholder="Selecciona o escribe"
                        className="input-field"
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-1 md:col-span-2">
                    <label className="label-field">Subopcion de ingreso</label>
                    <input value={form.concepto || CIERRE_Z_MOVIMIENTO_LABEL} readOnly className="input-field bg-zinc-50 dark:bg-zinc-800/70" />
                  </div>
                )}
                <div className="space-y-1">
                  <label className="label-field">Monto</label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">$</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.monto}
                      onChange={(e) => setForm((prev) => ({ ...prev, monto: e.target.value }))}
                      className="input-field pl-7"
                      placeholder="0.00"
                    />
                  </div>
                </div>
                {form.tipo === 'gasto' && (
                  <div className="space-y-1 lg:col-span-2">
                    <label className="label-field">Detalle</label>
                    <input
                      value={form.detalle}
                      onChange={(e) => setForm((prev) => ({ ...prev, detalle: e.target.value }))}
                      className="input-field"
                      placeholder="Detalle del gasto"
                    />
                  </div>
                )}
                <div className="space-y-1 lg:col-span-2">
                  <label className="label-field">Observaciones</label>
                  <input
                    value={form.observaciones}
                    onChange={(e) => setForm((prev) => ({ ...prev, observaciones: e.target.value }))}
                    className="input-field"
                    placeholder="Opcional"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={closeModal} disabled={saving} className="btn-secondary">
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="btn-primary inline-flex items-center gap-2"
                >
                  <Save className="h-4 w-4" />
                  {saving
                    ? 'Guardando...'
                    : editingId
                      ? 'Guardar cambios'
                      : form.tipo === 'cierre_z'
                        ? 'Registrar ingreso'
                        : 'Agregar egreso'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {canManageMovements && isTipoModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="card w-full max-w-md space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">Agregar movimiento</h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsTipoModalOpen(false);
                    setShowIngresoSubopciones(false);
                  }}
                  className="btn-icon btn-icon-sm btn-icon-ghost text-zinc-700 dark:text-zinc-200"
                  title="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Selecciona el tipo de movimiento a registrar.</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setShowIngresoSubopciones((prev) => !prev)}
                  className="rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
                >
                  Ingreso
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal('gasto')}
                  className="rounded-lg border border-rose-600 bg-rose-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
                >
                  Egreso
                </button>
              </div>
              {showIngresoSubopciones && (
                <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Opciones de ingreso
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {INGRESO_SUBOPCIONES.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => openCreateModal('cierre_z', option)}
                        className="rounded-lg border border-emerald-600/40 bg-white px-3 py-2 text-left text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:bg-zinc-900 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {canManageMovements && isParamsModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
            <div className="card w-full max-w-5xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">Configuración</h3>
                <button
                  type="button"
                  onClick={() => setIsParamsModalOpen(false)}
                  className="btn-icon btn-icon-sm btn-icon-ghost text-zinc-700 dark:text-zinc-200"
                  title="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">Conceptos</p>
                  <div className="flex gap-2">
                    <input
                      value={nuevoConcepto}
                      onChange={(e) => setNuevoConcepto(e.target.value)}
                      className="input-field"
                      placeholder="Nuevo concepto"
                    />
                    <button
                      type="button"
                      onClick={() => void addConcepto()}
                      disabled={paramSaving}
                      className="btn-secondary"
                    >
                      Agregar
                    </button>
                  </div>
                  {parametrosLoading ? (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando...</p>
                  ) : conceptosCatalogo.length === 0 ? (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">Sin conceptos parametrizados.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {conceptosCatalogo.map((item) => (
                        <span
                          key={item.id}
                          className="inline-flex items-center gap-1 rounded-full border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600"
                        >
                          {item.nombre}
                          <button
                            type="button"
                            onClick={() => void removeConcepto(item.id)}
                            className="text-rose-600 dark:text-rose-300"
                            title="Eliminar concepto"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">Formas de pago</p>
                  <div className="flex gap-2">
                    <input
                      value={nuevaFormaPago}
                      onChange={(e) => setNuevaFormaPago(e.target.value)}
                      className="input-field"
                      placeholder="Nueva forma de pago"
                    />
                    <button
                      type="button"
                      onClick={() => void addFormaPago()}
                      disabled={paramSaving}
                      className="btn-secondary"
                    >
                      Agregar
                    </button>
                  </div>
                  {parametrosLoading ? (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando...</p>
                  ) : formasPagoCatalogo.length === 0 ? (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">Sin formas de pago parametrizadas.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {formasPagoCatalogo.map((item) => (
                        <span
                          key={item.id}
                          className="inline-flex items-center gap-1 rounded-full border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-600"
                        >
                          {item.nombre}
                          <button
                            type="button"
                            onClick={() => void removeFormaPago(item.id)}
                            className="text-rose-600 dark:text-rose-300"
                            title="Eliminar forma de pago"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}


      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title={deleteTarget && isIngresoMovimiento(deleteTarget) ? 'Eliminar ingreso' : 'Eliminar gasto'}
        message={deleteTarget ? `Se eliminará el ${isIngresoMovimiento(deleteTarget) ? 'ingreso' : 'gasto'} "${deleteTarget.concepto}".` : ''}
        confirmText="Eliminar"
        cancelText="Cancelar"
        isDangerous
        forceDarkText
      />

      <ToastContainer />
    </div>
  );
}
