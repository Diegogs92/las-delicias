'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronLeft,
  ChevronRight,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import ModalPortal from '@/components/ModalPortal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { ArqueoSection } from './ArqueoSection';
import type {
  FanzolotoOperacion,
  FanzolotoTipo,
  FanzolotoSubtipo,
  FanzolotoTurno,
} from '@/types/database';
import type { SalonPrecio } from '@/app/precios/hooks/usePreciosCatalogo';

// ── Constantes ────────────────────────────────────────────────────────────────

const SUBTIPOS_INGRESO: { value: FanzolotoSubtipo; label: string }[] = [
  { value: 'venta',         label: 'Venta' },
  { value: 'sobrante_caja', label: 'Sobrante de caja' },
];

const SUBTIPOS_EGRESO: { value: FanzolotoSubtipo; label: string }[] = [
  { value: 'compra_insumos',  label: 'Compra de insumos' },
  { value: 'pago_proveedor',  label: 'Pago a proveedor' },
  { value: 'devolucion',      label: 'Devolución' },
  { value: 'gastos_varios',   label: 'Gastos varios' },
];

const MEDIOS_INGRESO = [
  'Efectivo',
  'Transferencia',
  'Débito',
  'Crédito',
  'Pedidos Ya - Efectivo',
  'Pedidos Ya - Tarjeta',
  'QR',
  'Factura A - Casa Central',
];

const MEDIOS_EGRESO = ['Efectivo', 'Transferencia', 'Débito', 'Crédito'];

const TURNOS: FanzolotoTurno[] = ['Mañana', 'Tarde'];

const LABEL_SUBTIPO: Record<string, string> = {
  venta:           'Venta',
  sobrante_caja:   'Sobrante de caja',
  compra_insumos:  'Compra de insumos',
  pago_proveedor:  'Pago a proveedor',
  devolucion:      'Devolución',
  gastos_varios:   'Gastos varios',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const normalizeStr = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const formatFecha = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));

const formatMoneda = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(n);

const getProductoUnidad = (prod: SalonPrecio | null) => {
  if (!prod) return { label: 'u', step: 1, esDecimal: false };
  if (prod.permite_kg)  return { label: 'kg',  step: 0.5, esDecimal: true };
  if (prod.permite_gr)  return { label: 'gr',  step: 100, esDecimal: false };
  if (prod.permite_paq) return { label: 'paq', step: 1,   esDecimal: false };
  return { label: 'u', step: 1, esDecimal: false };
};

// ── Tipos internos ────────────────────────────────────────────────────────────

type WizardStep = 1 | 2 | 3 | 4;

type WizardState = {
  tipo:        FanzolotoTipo;
  subtipo:     string;
  turno:       FanzolotoTurno | '';
  usuario:     string;
  producto_id: string;
  cantidad:    string;
  importe:     string;
  medio:       string;
  notas:       string;
};

const wizardVacio = (tipo: FanzolotoTipo): WizardState => ({
  tipo,
  subtipo:     '',
  turno:       '',
  usuario:     '',
  producto_id: '',
  cantidad:    '1',
  importe:     '',
  medio:       '',
  notas:       '',
});

// ── Componente ────────────────────────────────────────────────────────────────

export default function FanzolotoPage() {
  const { isAdmin, isDeveloper, isReader, userName, role } = useAuth();
  const isUser    = role === 'user';
  const canWrite  = isAdmin || isDeveloper || isUser;
  const canAccess = canWrite || isReader;
  const { showToast, ToastContainer } = useToast();

  const [operaciones, setOperaciones]   = useState<FanzolotoOperacion[]>([]);
  const [productos, setProductos]       = useState<SalonPrecio[]>([]);
  const [loading, setLoading]           = useState(true);
  const [saving, setSaving]             = useState(false);

  // Wizard
  const [wizardOpen, setWizardOpen]     = useState(false);
  const [step, setStep]                 = useState<WizardStep>(1);
  const [wiz, setWiz]                   = useState<WizardState>(wizardVacio('ingreso'));
  const [productoSearch, setProductoSearch] = useState('');

  // Eliminar
  const [deletingId, setDeletingId]     = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FanzolotoOperacion | null>(null);

  // Filtro
  const [filtroTipo, setFiltroTipo]     = useState<'todos' | FanzolotoTipo>('todos');

  // Tab activa
  const [tabActiva, setTabActiva]       = useState<'operaciones' | 'arqueo'>('operaciones');

  // Turno de sesión (persiste en sessionStorage durante la sesión del navegador)
  const [turnoSesion, setTurnoSesion]   = useState<FanzolotoTurno | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem('fanzolato_turno') as FanzolotoTurno | null;
    if (saved && (TURNOS as string[]).includes(saved)) setTurnoSesion(saved);
  }, []);

  const seleccionarTurno = (turno: FanzolotoTurno) => {
    sessionStorage.setItem('fanzolato_turno', turno);
    setTurnoSesion(turno);
  };

  const limpiarTurno = () => {
    sessionStorage.removeItem('fanzolato_turno');
    setTurnoSesion(null);
  };

  // ── Datos ──────────────────────────────────────────────────────────────────

  const fetchProductos = useCallback(async () => {
    const { data, error } = await (supabase as any)
      .from('reventa_productos_salon')
      .select('id, nombre, precio, activo, permite_kg, permite_gr, permite_un, permite_paq')
      .eq('activo', true)
      .order('nombre');
    if (!error) setProductos((data ?? []) as SalonPrecio[]);
  }, []);

  const fetchOperaciones = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/fanzolato/operaciones');
      if (!res.ok) throw new Error();
      setOperaciones(await res.json());
    } catch {
      showToast('No se pudieron cargar las operaciones.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!canAccess) return;
    void fetchProductos();
    void fetchOperaciones();
  }, [canAccess, fetchProductos, fetchOperaciones]);

  // ── Wizard helpers ─────────────────────────────────────────────────────────

  const openWizard = (tipo: FanzolotoTipo) => {
    const initial = wizardVacio(tipo);
    if (userName) initial.usuario = userName;
    if (turnoSesion) initial.turno = turnoSesion;
    setWiz(initial);
    setProductoSearch('');
    setStep(1);
    setWizardOpen(true);
  };

  const closeWizard = () => setWizardOpen(false);

  const setWizField = <K extends keyof WizardState>(k: K, v: WizardState[K]) => {
    setWiz((prev) => {
      const next = { ...prev, [k]: v };
      // Recalcular importe al cambiar producto o cantidad
      if (k === 'producto_id' || k === 'cantidad') {
        const pid  = k === 'producto_id' ? (v as string) : prev.producto_id;
        const cant = k === 'cantidad'    ? (v as string) : prev.cantidad;
        const prod = productos.find((p) => p.id === pid);
        const { esDecimal } = getProductoUnidad(prod ?? null);
        const n = esDecimal ? parseFloat(cant) : parseInt(cant, 10);
        next.importe = prod && n > 0 && !Number.isNaN(n) ? String(Math.round(prod.precio * n)) : prev.importe;
      }
      return next;
    });
  };

  // Step 1: subtipo
  const subtipos = wiz.tipo === 'ingreso' ? SUBTIPOS_INGRESO : SUBTIPOS_EGRESO;

  // Step 2: solo turno requerido (usuario siempre viene del usuario logueado)
  const step2Valid = !!wiz.turno;

  // Step 3: producto + cantidad + importe
  const productoSeleccionado = productos.find((p) => p.id === wiz.producto_id) ?? null;
  const filteredProductos = useMemo(() => {
    const q = productoSearch.trim().toLowerCase();
    if (!q) return [];
    return productos.filter((p) => normalizeStr(p.nombre).includes(normalizeStr(q)));
  }, [productos, productoSearch]);

  const importeNum = parseFloat(wiz.importe);
  const { label: unidadLabel, step: unidadStep, esDecimal: unidadDecimal } = getProductoUnidad(productoSeleccionado);
  const cantNum    = unidadDecimal ? parseFloat(wiz.cantidad) : parseInt(wiz.cantidad, 10);
  const step3Valid = !!(wiz.producto_id && cantNum > 0 && !Number.isNaN(cantNum) && !Number.isNaN(importeNum) && importeNum > 0);

  // Step 4: medio
  const medios     = wiz.tipo === 'ingreso' ? MEDIOS_INGRESO : MEDIOS_EGRESO;
  const step4Valid = !!wiz.medio;

  // Con turnoSesion el wizard omite el paso de turno (4→3 pasos)
  const totalSteps  = turnoSesion ? 3 : 4;
  const stepLabels  = turnoSesion
    ? ['Tipo', 'Producto', 'Medio de pago']
    : ['Tipo', 'Turno y usuario', 'Producto', 'Medio de pago'];
  // Mapa del número de step visible al contenido real del wizard
  const realStep = turnoSesion
    ? (step === 2 ? 3 : step === 3 ? 4 : step)
    : step;
  const accentColor = wiz.tipo === 'ingreso' ? 'emerald' : 'rose';

  const canNext = (): boolean => {
    if (step === 1) return !!wiz.subtipo;
    if (turnoSesion) {
      if (step === 2) return step3Valid;
      return step4Valid;
    }
    if (step === 2) return step2Valid;
    if (step === 3) return step3Valid;
    return step4Valid;
  };

  const handleNext = () => {
    if (!canNext()) return;
    if (step < totalSteps) setStep((s) => (s + 1) as WizardStep);
  };

  const handleBack = () => {
    if (step === 1) closeWizard();
    else setStep((s) => (s - 1) as WizardStep);
  };

  // ── Guardar ────────────────────────────────────────────────────────────────

  const handleGuardar = async () => {
    if (!canNext()) return;
    setSaving(true);
    try {
      const payload = {
        tipo:            wiz.tipo,
        subtipo:         wiz.subtipo,
        medio:           wiz.medio,
        turno:           wiz.turno,
        usuario:         wiz.usuario,
        producto_id:     wiz.producto_id || null,
        producto_nombre: productoSeleccionado?.nombre ?? null,
        cantidad:        cantNum,
        importe:         importeNum,
        notas:           wiz.notas || null,
      };

      const res = await fetch('/api/fanzolato/operaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Error al guardar');
      }
      const nueva: FanzolotoOperacion = await res.json();
      setOperaciones((prev) => [nueva, ...prev]);
      closeWizard();
      showToast('Operación registrada.', 'success');
    } catch (err: any) {
      showToast(err.message ?? 'Error al guardar.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Eliminar ───────────────────────────────────────────────────────────────

  const handleConfirmarEliminar = async () => {
    if (!deletingId) return;
    try {
      const res = await fetch(`/api/fanzolato/operaciones?id=${deletingId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setOperaciones((prev) => prev.filter((o) => o.id !== deletingId));
      showToast('Operación eliminada.', 'success');
    } catch {
      showToast('No se pudo eliminar la operación.', 'error');
    } finally {
      setDeletingId(null);
      setDeleteTarget(null);
    }
  };

  // ── Totales ────────────────────────────────────────────────────────────────

  const totales = useMemo(() => {
    const ingresos = operaciones.filter((o) => o.tipo === 'ingreso').reduce((s, o) => s + o.importe, 0);
    const egresos  = operaciones.filter((o) => o.tipo === 'egreso' ).reduce((s, o) => s + o.importe, 0);
    return { ingresos, egresos, balance: ingresos - egresos };
  }, [operaciones]);

  const operacionesFiltradas = useMemo(
    () => filtroTipo === 'todos' ? operaciones : operaciones.filter((o) => o.tipo === filtroTipo),
    [operaciones, filtroTipo]
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  if (!canAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-slate-500 dark:text-slate-400">Sin acceso.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      <ToastContainer />

      {/* ── Selector de turno al inicio de sesión ───────────────────────────── */}
      {turnoSesion === null && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">¿De qué turno sos?</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Seleccioná tu turno para empezar a operar en Fanzolato
              </p>
              <div className="mt-6 grid grid-cols-2 gap-4">
                {TURNOS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => seleccionarTurno(t)}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-slate-200 bg-slate-50 py-8 text-xl font-black text-slate-700 transition hover:border-primary hover:bg-orange-50 hover:text-primary active:scale-[0.97] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Encabezado ──────────────────────────────────────────────────────── */}
      <div className="border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Fanzolato</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Yerba Buena — registro de operaciones</p>
          </div>
          {turnoSesion && (
            <button
              type="button"
              onClick={limpiarTurno}
              className="flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700 transition hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Turno</span>
              <span>{turnoSesion}</span>
              <span className="text-xs text-slate-400">cambiar</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────────── */}
      <div className="flex gap-2 border-b-2 border-slate-200 bg-slate-50 px-6 dark:border-slate-700 dark:bg-slate-800/40">
        {(['operaciones', 'arqueo'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setTabActiva(tab)}
            className={`relative -mb-0.5 px-5 py-3.5 text-base font-bold transition border-b-2 ${
              tabActiva === tab
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
            }`}
          >
            {tab === 'operaciones' ? 'Operaciones' : 'Arqueo de caja'}
          </button>
        ))}
      </div>

      {/* ── Contenido tab Arqueo ─────────────────────────────────────────────── */}
      {tabActiva === 'arqueo' && (
        <ArqueoSection showToast={showToast} turnoSesion={turnoSesion} />
      )}

      {/* ── Contenido tab Operaciones ────────────────────────────────────────── */}
      {tabActiva === 'operaciones' && <>

      {/* ── Acciones principales ─────────────────────────────────────────────── */}
      {canWrite && (
        <div className="grid grid-cols-2 gap-4 p-6">
          <button
            type="button"
            onClick={() => openWizard('ingreso')}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-emerald-200 bg-emerald-50 py-6 font-bold text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-100 active:scale-[0.98] dark:border-emerald-700/50 dark:bg-emerald-900/20 dark:text-emerald-400 dark:hover:bg-emerald-900/30"
          >
            <ArrowUpCircle className="h-8 w-8" />
            <span className="text-lg">Ingreso</span>
          </button>
          <button
            type="button"
            onClick={() => openWizard('egreso')}
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-rose-200 bg-rose-50 py-6 font-bold text-rose-700 transition hover:border-rose-400 hover:bg-rose-100 active:scale-[0.98] dark:border-rose-700/50 dark:bg-rose-900/20 dark:text-rose-400 dark:hover:bg-rose-900/30"
          >
            <ArrowDownCircle className="h-8 w-8" />
            <span className="text-lg">Egreso</span>
          </button>
        </div>
      )}

      {/* ── Resumen ──────────────────────────────────────────────────────────── */}
      <div className={`grid grid-cols-3 gap-3 ${canWrite ? 'px-6 pb-6' : 'p-6'}`}>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center dark:border-slate-700 dark:bg-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Ingresos</p>
          <p className="mt-1 text-base font-black text-emerald-600 dark:text-emerald-400">{formatMoneda(totales.ingresos)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center dark:border-slate-700 dark:bg-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Egresos</p>
          <p className="mt-1 text-base font-black text-rose-600 dark:text-rose-400">{formatMoneda(totales.egresos)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center dark:border-slate-700 dark:bg-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Balance</p>
          <p className={`mt-1 text-base font-black ${totales.balance >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-orange-600 dark:text-orange-400'}`}>
            {formatMoneda(totales.balance)}
          </p>
        </div>
      </div>

      {/* ── Filtros ──────────────────────────────────────────────────────────── */}
      <div className="px-6 pb-4">
        <div className="inline-flex gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
        {(['todos', 'ingreso', 'egreso'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFiltroTipo(t)}
            className={`rounded-lg px-4 py-1.5 text-sm font-bold transition ${
              filtroTipo === t
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
            }`}
          >
            {t === 'todos' ? 'Todos' : t === 'ingreso' ? 'Ingresos' : 'Egresos'}
          </button>
        ))}
        </div>
      </div>

      {/* ── Tabla ────────────────────────────────────────────────────────────── */}
      <div className="px-6 pb-10">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">Cargando...</div>
        ) : operacionesFiltradas.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 py-16 text-slate-400 dark:border-slate-700">
            <p className="text-sm">Sin operaciones registradas</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-100 text-left dark:bg-slate-800">
                  {['Fecha / Hora', 'Tipo', 'Subtipo', 'Medio', 'Turno', 'Usuario', 'Producto', 'Cant.', 'Importe', ''].map((h) => (
                    <th key={h} className="px-4 py-3 text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {operacionesFiltradas.map((op) => (
                  <tr
                    key={op.id}
                    className="border-t border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500 dark:text-slate-400">{formatFecha(op.created_at)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${
                        op.tipo === 'ingreso'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                      }`}>
                        {op.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{LABEL_SUBTIPO[op.subtipo] ?? op.subtipo}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{op.medio}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{op.turno}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{op.usuario}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{op.producto_nombre ?? <span className="text-slate-400">—</span>}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {Number(op.cantidad) % 1 === 0 ? Number(op.cantidad) : Number(op.cantidad).toLocaleString('es-AR')}
                      {op.producto_id && (
                        <span className="ml-1 text-xs text-slate-400">
                          {getProductoUnidad(productos.find((p) => p.id === op.producto_id) ?? null).label}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{formatMoneda(op.importe)}</td>
                    {canWrite && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => { setDeleteTarget(op); setDeletingId(op.id); }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cierre tab operaciones */}
      </>}

      {/* ══════════════════════════════════════════════════════════════════════
          WIZARD MODAL
      ══════════════════════════════════════════════════════════════════════ */}
      {wizardOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={closeWizard}
          >
            <div
              className="flex max-h-[90dvh] min-h-0 w-full max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className={`flex items-center justify-between px-6 py-5 ${
                wiz.tipo === 'ingreso'
                  ? 'bg-emerald-50 dark:bg-emerald-900/20'
                  : 'bg-rose-50 dark:bg-rose-900/20'
              }`}>
                <div className="flex items-center gap-3">
                  {wiz.tipo === 'ingreso'
                    ? <ArrowUpCircle className="h-8 w-8 text-emerald-700 dark:text-emerald-300" />
                    : <ArrowDownCircle className="h-8 w-8 text-rose-700 dark:text-rose-300" />
                  }
                  <div>
                    <h3 className={`text-2xl font-black ${wiz.tipo === 'ingreso' ? 'text-emerald-800 dark:text-emerald-200' : 'text-rose-800 dark:text-rose-200'}`}>
                      {wiz.tipo === 'ingreso' ? 'INGRESO' : 'EGRESO'}
                    </h3>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Paso {step} de {totalSteps} — {stepLabels[step - 1]}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={closeWizard} className="rounded-full p-3 text-slate-500 hover:bg-black/10 dark:text-slate-400">
                  <X className="h-6 w-6" />
                </button>
              </div>

              {/* Progress bar */}
              <div className="flex gap-1.5 px-6 py-3">
                {Array.from({ length: totalSteps }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      i < step
                        ? wiz.tipo === 'ingreso' ? 'bg-emerald-500' : 'bg-rose-500'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>

              {/* Body */}
              <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 py-4">

                {/* ── PASO 1: Subtipo ──────────────────────────────────────── */}
                {step === 1 && (
                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                      {wiz.tipo === 'ingreso' ? '¿Qué tipo de ingreso?' : '¿Qué tipo de egreso?'}
                    </p>
                    {subtipos.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => setWizField('subtipo', s.value)}
                        className={`w-full rounded-2xl border-2 px-5 py-4 text-left text-base font-bold transition active:scale-[0.98] ${
                          wiz.subtipo === s.value
                            ? wiz.tipo === 'ingreso'
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-200'
                              : 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-900/30 dark:text-rose-200'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* ── PASO 2: Turno + Usuario ──────────────────────────────── */}
                {realStep === 2 && (
                  <div className="space-y-5">
                    <div>
                      <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Turno</p>
                      <div className="grid grid-cols-2 gap-3">
                        {TURNOS.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setWizField('turno', t)}
                            className={`rounded-2xl border-2 py-4 text-base font-bold transition active:scale-[0.98] ${
                              wiz.turno === t
                                ? wiz.tipo === 'ingreso'
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-200'
                                  : 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-900/30 dark:text-rose-200'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Empleado</p>
                      <div className={`rounded-2xl border-2 px-5 py-4 text-base font-bold ${
                        wiz.tipo === 'ingreso'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-200'
                          : 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-900/30 dark:text-rose-200'
                      }`}>
                        {wiz.usuario || '—'}
                      </div>
                    </div>
                  </div>
                )}

                {/* ── PASO 3: Producto + Cantidad + Importe ─────────────────── */}
                {realStep === 3 && (
                  <div className="space-y-4">
                    {/* Producto seleccionado */}
                    {productoSeleccionado ? (
                      <div className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-4 ${
                        wiz.tipo === 'ingreso'
                          ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-700/60 dark:bg-emerald-900/20'
                          : 'border-rose-300 bg-rose-50 dark:border-rose-700/60 dark:bg-rose-900/20'
                      }`}>
                        <div className="min-w-0">
                          <p className="truncate text-lg font-black text-slate-900 dark:text-white">{productoSeleccionado.nombre}</p>
                          <p className="text-sm font-semibold text-slate-500">{formatMoneda(productoSeleccionado.precio)} / {unidadLabel}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setWizField('producto_id', ''); setProductoSearch(''); }}
                          className="shrink-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          Cambiar
                        </button>
                      </div>
                    ) : (
                      <div>
                        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Buscar producto</p>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={productoSearch}
                            onChange={(e) => setProductoSearch(e.target.value)}
                            placeholder="Nombre del producto..."
                            autoFocus
                            className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-white py-2 pl-12 pr-4 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
                          {filteredProductos.slice(0, 8).map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => { setWizField('producto_id', p.id); setProductoSearch(''); }}
                              className="flex w-full items-center justify-between rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-left transition hover:border-primary/40 hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                            >
                              <span className="truncate text-base font-bold text-slate-800 dark:text-white">{p.nombre}</span>
                              <span className="ml-2 shrink-0 text-sm font-semibold text-slate-500 dark:text-slate-400">{formatMoneda(p.precio)}</span>
                            </button>
                          ))}
                          {filteredProductos.length === 0 && (
                            <p className="px-2 py-3 text-sm text-slate-500">Sin resultados.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Cantidad */}
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                        Cantidad
                        {productoSeleccionado && (
                          <span className="ml-2 normal-case font-semibold text-slate-500">({unidadLabel})</span>
                        )}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = unidadDecimal ? parseFloat(wiz.cantidad) : parseInt(wiz.cantidad, 10);
                            const next = Math.max(unidadStep, parseFloat(((cur || unidadStep) - unidadStep).toFixed(3)));
                            setWizField('cantidad', String(next));
                          }}
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 text-xl font-black text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={unidadStep}
                          step={unidadStep}
                          value={wiz.cantidad}
                          onChange={(e) => setWizField('cantidad', e.target.value)}
                          className="h-12 flex-1 rounded-2xl border-2 border-slate-200 bg-white text-center text-xl font-black text-slate-800 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cur = unidadDecimal ? parseFloat(wiz.cantidad) : parseInt(wiz.cantidad, 10);
                            const next = parseFloat(((cur || 0) + unidadStep).toFixed(3));
                            setWizField('cantidad', String(next));
                          }}
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 text-xl font-black text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Importe */}
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                        Importe
                        {productoSeleccionado && wiz.cantidad && (
                          <span className="ml-2 normal-case font-normal text-slate-400">calculado automáticamente</span>
                        )}
                      </p>
                      <div className="relative">
                        <span className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black ${
                          productoSeleccionado && wiz.cantidad
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}>$</span>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={wiz.importe}
                          onChange={(e) => setWiz((prev) => ({ ...prev, importe: e.target.value }))}
                          readOnly={!!(productoSeleccionado && wiz.cantidad)}
                          placeholder="0"
                          className={`h-14 w-full rounded-2xl border-2 pl-10 pr-4 text-center text-2xl font-black focus:outline-none ${
                            productoSeleccionado && wiz.cantidad
                              ? 'cursor-default border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                              : 'border-slate-200 bg-white text-slate-800 focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Notas */}
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Notas (opcional)</p>
                      <input
                        type="text"
                        value={wiz.notas}
                        onChange={(e) => setWiz((prev) => ({ ...prev, notas: e.target.value }))}
                        placeholder="Observaciones..."
                        className="h-12 w-full rounded-2xl border-2 border-slate-200 bg-white px-4 text-base text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                )}

                {/* ── PASO 4: Medio de pago ─────────────────────────────────── */}
                {realStep === 4 && (
                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                      {wiz.tipo === 'ingreso' ? '¿Cómo se cobró?' : '¿Cómo se pagó?'}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      {medios.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setWizField('medio', m)}
                          className={`rounded-2xl border-2 px-3 py-4 text-sm font-bold transition active:scale-[0.98] ${
                            wiz.medio === m
                              ? wiz.tipo === 'ingreso'
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-200'
                                : 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-900/30 dark:text-rose-200'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    {/* Resumen */}
                    {wiz.medio && (
                      <div className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
                        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Resumen</p>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Tipo</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{LABEL_SUBTIPO[wiz.subtipo]}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Turno</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{wiz.turno} — {wiz.usuario}</span>
                        </div>
                        {productoSeleccionado && (
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Producto</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{productoSeleccionado.nombre} × {wiz.cantidad}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Medio</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{wiz.medio}</span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-2 dark:border-slate-700">
                          <span className="font-bold text-slate-600 dark:text-slate-300">Importe</span>
                          <span className={`text-lg font-black ${wiz.tipo === 'ingreso' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {formatMoneda(importeNum || 0)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer — navegación */}
              <div className="flex items-center gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-700">
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>

                {step < totalSteps ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={!canNext()}
                    className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-bold transition ${
                      canNext()
                        ? wiz.tipo === 'ingreso'
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.98]'
                          : 'bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-700 dark:text-slate-500'
                    }`}
                  >
                    Siguiente <ChevronRight className="h-5 w-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGuardar}
                    disabled={!canNext() || saving}
                    className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-bold transition ${
                      canNext() && !saving
                        ? wiz.tipo === 'ingreso'
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.98]'
                          : 'bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-700 dark:text-slate-500'
                    }`}
                  >
                    {saving ? 'Guardando...' : 'Confirmar'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── Modal eliminar ───────────────────────────────────────────────────── */}
      {deletingId && deleteTarget && (
        <ConfirmationModal
          isOpen
          title="Eliminar operación"
          message={`¿Eliminar la operación de ${formatMoneda(deleteTarget.importe)} (${deleteTarget.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'})?`}
          confirmText="Eliminar"
          isDangerous
          onConfirm={handleConfirmarEliminar}
          onClose={() => { setDeletingId(null); setDeleteTarget(null); }}
        />
      )}
    </div>
  );
}
