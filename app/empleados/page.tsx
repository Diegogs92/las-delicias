'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Wallet,
  UserPlus,
  BadgeCheck,
  AlertTriangle,
  Sun,
  PartyPopper,
  Pencil,
  Trash2,
  X,
  Search,
  Calendar,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  Briefcase,
  CheckCircle,
  LayoutGrid,
  List,
  Clock,
  ArrowRight
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
// import { ToastContainer } from 'react-toastify'; // Removed
// import 'react-toastify/dist/ReactToastify.css'; // Removed

import { useToast } from '@/hooks/useToast';
import { formatCurrency } from '@/lib/format';
import type { Empleado } from '@/types/database';
import ModalPortal from '@/components/ModalPortal';
import {
  EmpleadoExtra,
  PeriodoLiquidacion,
  PlanillaDia,
  PlanillaPeriodo,
  MovimientoEmpleado,
  SueldoEmpleado,
  defaultPlanilla,
  PLANILLA_TIPOS
} from './types';
import { getInitials, formatNombreCompleto, formatDateDisplay } from './utils';

export default function EmpleadosPage() {
  // const supabase = createClientComponentClient(); // Removed
  const supabaseAny = supabase as any;
  const { showToast, ToastContainer } = useToast();

  // --- States ---
  const [activeTab, setActiveTab] = useState<'directorio' | 'liquidacion' | 'diario'>('directorio');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [empleados, setEmpleados] = useState<EmpleadoExtra[]>([]);
  const [periodos, setPeriodos] = useState<PeriodoLiquidacion[]>([]);
  const [usuarios, setUsuarios] = useState<any[]>([]);

  // Liquidacion State
  const [selectedPeriodoId, setSelectedPeriodoId] = useState<string | null>(null);
  const [selectedEmpleadoId, setSelectedEmpleadoId] = useState<string | null>(null);
  const [planillas, setPlanillas] = useState<PlanillaPeriodo[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoEmpleado[]>([]);
  const [sueldos, setSueldos] = useState<SueldoEmpleado[]>([]);

  // Diario State
  const [planillaDias, setPlanillaDias] = useState<PlanillaDia[]>([]);
  const [currentDia, setCurrentDia] = useState(new Date().toISOString().split('T')[0]);

  // Modals & Forms
  const [confirmState, setConfirmState] = useState<{ open: boolean; title: string; message: string; onConfirm: () => void }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => { },
  });

  const [employeeFormOpen, setEmployeeFormOpen] = useState(false);
  const [employeeForm, setEmployeeForm] = useState<Partial<EmpleadoExtra>>({
    id: '',
    nombre: '',
    apellido: '',
    dni: '',
    legajo: '',
    lugar_trabajo: '',
    foto_url: '',
    usuario_id: '',
    fecha_nacimiento: ''
  });
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);

  const [periodoForm, setPeriodoForm] = useState({ fecha_inicio: '', fecha_fin: '' });

  const [quickAction, setQuickAction] = useState<{
    open: boolean;
    mode: 'consumo' | 'planilla';
    empleadoId: string;
    fecha: string;
    tipo: string;
    monto: string;
    descripcion: string;
    certificadoFile: File | null;
    observaciones: string;
    trabajado: boolean;
    hora_llegada: string;
    fecha_hasta: string;
  }>({
    open: false,
    mode: 'planilla',
    empleadoId: '',
    fecha: new Date().toISOString().split('T')[0],
    tipo: 'llegada_tarde',
    monto: '',
    descripcion: '',
    certificadoFile: null,
    observaciones: '',
    trabajado: true,
    hora_llegada: '',
    fecha_hasta: '',
  });

  const [payrollModal, setPayrollModal] = useState<{ open: boolean; mode: 'adelanto' | 'sueldo' }>({ open: false, mode: 'adelanto' });
  const [adelantoForm, setAdelantoForm] = useState({ fecha: new Date().toISOString().split('T')[0], monto: '', descripcion: '' });
  const [sueldoForm, setSueldoForm] = useState({
    periodo_inicio: '',
    periodo_fin: '',
    sueldo_base: '',
    horas_extra: '',
    bonificaciones: '',
    descuentos: '',
  });

  // --- Derived State ---
  const filteredEmpleados = useMemo(() => {
    const s = search.toLowerCase();
    return empleados.filter(e =>
      e.nombre.toLowerCase().includes(s) ||
      e.apellido?.toLowerCase().includes(s) ||
      e.legajo?.toLowerCase().includes(s) ||
      e.dni?.includes(s)
    );
  }, [empleados, search]);

  const selectedPeriodo = periodos.find(p => p.id === selectedPeriodoId);
  const openPeriodo = periodos.find(p => p.abierto);

  const consumos = useMemo(() => movimientos.filter(m => !m.tipo || m.tipo === 'Consumo'), [movimientos]);
  const vales = useMemo(() => movimientos.filter(m => m.tipo === 'Adelanto'), [movimientos]);

  // Derived calculations for Debt
  const deudaPorEmpleado = useMemo(() => {
    const map = new Map<string, number>();
    movimientos.forEach(m => {
      const current = map.get(m.empleado_id) || 0;
      map.set(m.empleado_id, current + (m.monto || 0));
    });
    return map;
  }, [movimientos]);


  // --- Data Fetching ---
  const fetchEmpleados = useCallback(async () => {
    const { data } = await supabase.from('empleados').select('*').order('nombre');
    if (data) setEmpleados(data as EmpleadoExtra[]);
  }, []); // supabase is singleton

  const fetchPeriodos = useCallback(async () => {
    const { data } = await supabaseAny.from('empleados_periodos_planillas').select('*').order('fecha_inicio', { ascending: false });
    if (data) setPeriodos(data);
    return data || [];
  }, [supabaseAny]);

  const fetchUsuarios = useCallback(async () => {
    const { data } = await supabaseAny.from('usuarios').select('id, nombre, email');
    if (data) setUsuarios(data);
  }, [supabaseAny]);

  const ensurePlanillas = useCallback(async (periodoId: string, currentEmpleados: EmpleadoExtra[]) => {
    const { data: existing } = await supabaseAny.from('empleados_planillas')
      .select('empleado_id')
      .eq('periodo_id', periodoId);

    const existingIds = new Set(existing?.map((x: any) => x.empleado_id));
    const missing = currentEmpleados.filter(e => !existingIds.has(e.id));

    if (missing.length > 0) {
      const toInsert = missing.map(e => ({
        empleado_id: e.id,
        periodo_id: periodoId,
        ...defaultPlanilla
      }));
      await supabaseAny.from('empleados_planillas').insert(toInsert);
    }

    const { data: allPlanillas } = await supabaseAny.from('empleados_planillas')
      .select('*')
      .eq('periodo_id', periodoId);

    setPlanillas(allPlanillas || []);
  }, [supabaseAny]);

  const fetchMovimientos = useCallback(async (periodoId: string) => {
    const { data: consumos } = await supabaseAny.from('empleados_consumos')
      .select('*')
      .eq('periodo_id', periodoId);

    const { data: vales } = await supabaseAny.from('empleados_vales')
      .select('*')
      .eq('periodo_id', periodoId);

    const all = [
      ...(consumos || []).map((c: any) => ({ ...c, tipo: 'Consumo' })),
      ...(vales || []).map((v: any) => ({ ...v, tipo: 'Adelanto' }))
    ];
    setMovimientos(all);
    return { consumos: consumos || [], vales: vales || [] };
  }, [supabaseAny]);

  const fetchPlanillaDias = useCallback(async (periodoId: string) => {
    const { data } = await supabaseAny.from('empleados_planilla_dias')
      .select('*')
      .eq('periodo_id', periodoId);
    setPlanillaDias(data || []);
    return data || [];
  }, [supabaseAny]);

  const fetchSueldos = useCallback(async (periodoId: string) => {
    const p = periodos.find(x => x.id === periodoId);
    if (!p) return;
    const { data } = await supabaseAny.from('empleados_sueldos')
      .select('*')
      .eq('periodo_inicio', p.fecha_inicio)
      .lte('periodo_fin', p.fecha_fin);
    setSueldos(data || []);
  }, [supabaseAny, periodos]);


  // --- Actions ---

  const uploadFoto = async (empleadoId: string) => {
    if (!fotoFile) return null;
    const fileExt = fotoFile.name.split('.').pop();
    const filePath = `avatar_${empleadoId}_${Date.now()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from('empleados-fotos')
      .upload(filePath, fotoFile);

    if (uploadError) {
      showToast('Error subiendo foto', 'error');
      return null;
    }
    const { data } = supabase.storage.from('empleados-fotos').getPublicUrl(filePath);
    return data.publicUrl;
  };

  const uploadCertificado = async (empleadoId: string, file: File | null) => {
    if (!file) return null;
    const fileExt = file.name.split('.').pop();
    const filePath = `cert_${empleadoId}_${Date.now()}.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from('empleados-documentos')
      .upload(filePath, file);

    if (uploadError) {
      console.error('Upload cert error', uploadError);
      return null;
    }
    const { data } = supabase.storage.from('empleados-documentos').getPublicUrl(filePath);
    return data.publicUrl;
  };

  const handleSaveEmployee = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload: any = {
      nombre: employeeForm.nombre,
      apellido: employeeForm.apellido || null,
      dni: employeeForm.dni || null,
      legajo: employeeForm.legajo || null,
      lugar_trabajo: employeeForm.lugar_trabajo || null,
      usuario_id: employeeForm.usuario_id || null,
      fecha_nacimiento: employeeForm.fecha_nacimiento || null,
    };

    let error = null;
    let savedId = employeeForm.id;

    if (employeeForm.id) {
      const res = await supabaseAny.from('empleados').update(payload).eq('id', employeeForm.id);
      error = res.error;
    } else {
      const res = await supabaseAny.from('empleados').insert([payload]).select().single();
      error = res.error;
      if (res.data) savedId = res.data.id;
    }

    if (error) {
      showToast('Error guardando empleado', 'error');
      return;
    }

    if (fotoFile && savedId) {
      const url = await uploadFoto(savedId);
      if (url) {
        await supabaseAny.from('empleados').update({ foto_url: url }).eq('id', savedId);
      }
    }

    setEmployeeFormOpen(false);
    setFotoFile(null);
    setFotoPreview(null);
    fetchEmpleados();
    showToast('Empleado guardado', 'success');
  };

  const handleCreatePeriodo = async (event: FormEvent<HTMLFormElement>) => {
    // Stub
  };

  const handleQuickActionSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    let targetPeriodoId = selectedPeriodoId;

    if (!targetPeriodoId && openPeriodo) {
      targetPeriodoId = openPeriodo.id;
    }

    if (!targetPeriodoId) {
      showToast('No hay un período disponible.', 'error');
      return;
    }

    if (quickAction.mode === 'consumo') {
      const { error } = await supabaseAny.from('empleados_consumos').insert([{
        empleado_id: quickAction.empleadoId,
        periodo_id: targetPeriodoId,
        fecha: quickAction.fecha,
        monto: Number(quickAction.monto),
        descripcion: quickAction.descripcion || null,
      }] as any);
      if (error) { showToast('Error guardando consumo', 'error'); return; }
      fetchMovimientos(targetPeriodoId);
    } else {

      let certUrl = null;
      if (quickAction.certificadoFile && quickAction.tipo === 'falta_con_cert') {
        certUrl = await uploadCertificado(quickAction.empleadoId, quickAction.certificadoFile);
      }

      const payload: any = {
        empleado_id: quickAction.empleadoId,
        periodo_id: targetPeriodoId,
        fecha: quickAction.fecha,
        tipo: quickAction.tipo,
        observaciones: quickAction.observaciones || null,
        trabajado: quickAction.trabajado,
        certificado_url: certUrl,
        hora_llegada: quickAction.tipo === 'llegada_tarde' ? quickAction.hora_llegada : null,
      };

      if (quickAction.tipo === 'vacaciones' && quickAction.fecha_hasta) {
        payload.fecha_hasta = quickAction.fecha_hasta;
      }

      const { error } = await supabaseAny.from('empleados_planilla_dias').insert([payload]);

      if (error) {
        console.error(error);
        showToast('Error guardando novedad', 'error');
        return;
      }

      if (targetPeriodoId === selectedPeriodoId) {
        const dias = await fetchPlanillaDias(targetPeriodoId);
        setPlanillaDias(dias);
      }
    }
    setQuickAction((prev) => ({ ...prev, open: false }));
    showToast('Registrado correctamente', 'success');
  };

  const handleAddAdelanto = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPeriodoId) return;

    const { error } = await supabaseAny.from('empleados_vales').insert([{
      empleado_id: selectedEmpleadoId,
      periodo_id: selectedPeriodoId,
      fecha: adelantoForm.fecha,
      monto: Number(adelantoForm.monto),
      descripcion: adelantoForm.descripcion || null,
      tipo: 'Adelanto',
    }]);
    if (error) { showToast('Error guardando adelanto', 'error'); return; }

    await fetchMovimientos(selectedPeriodoId);
    setPayrollModal(p => ({ ...p, open: false }));
    showToast('Adelanto registrado', 'success');
  };

  const handleAddSueldo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPeriodoId) return;

    const total =
      (Number(sueldoForm.sueldo_base) || 0) +
      (Number(sueldoForm.horas_extra) || 0) +
      (Number(sueldoForm.bonificaciones) || 0) -
      (Number(sueldoForm.descuentos) || 0);

    const { error } = await supabaseAny.from('empleados_sueldos').insert([{
      empleado_id: selectedEmpleadoId,
      periodo_inicio: sueldoForm.periodo_inicio,
      periodo_fin: sueldoForm.periodo_fin,
      total: total,
      pagado_at: new Date().toISOString(),
    }]);

    if (error) { showToast('Error registrando pago', 'error'); return; }

    await fetchSueldos(selectedPeriodoId);
    setPayrollModal(p => ({ ...p, open: false }));
    showToast('Sueldo registrado', 'success');
  };

  const handleDeleteEmpleado = async (id: string) => {
    setConfirmState({
      open: true,
      title: '¿Eliminar empleado?',
      message: 'Esta acción no se puede deshacer. Se perderá el historial.',
      onConfirm: async () => {
        const { error } = await supabase.from('empleados').delete().eq('id', id);
        if (error) {
          showToast('Error al eliminar', 'error');
        } else {
          showToast('Empleado eliminado', 'success');
          fetchEmpleados();
        }
      }
    });
  };

  // --- Init ---
  useEffect(() => {
    const load = async () => {
      setIsAdmin(true);
      await fetchUsuarios();
      await fetchEmpleados();
      const p = await fetchPeriodos();

      const open = p?.find(x => x.abierto);
      if (open) {
        setSelectedPeriodoId(open.id);
        setPeriodoForm({ fecha_inicio: open.fecha_inicio, fecha_fin: open.fecha_fin });
      } else if (p && p.length > 0) {
        setSelectedPeriodoId(p[0].id);
      }
      setLoading(false);
    };
    void load();
  }, [fetchEmpleados, fetchPeriodos, fetchUsuarios]);

  useEffect(() => {
    if (selectedPeriodoId && empleados.length > 0) {
      ensurePlanillas(selectedPeriodoId, empleados);
      fetchMovimientos(selectedPeriodoId);
      fetchPlanillaDias(selectedPeriodoId);
      fetchSueldos(selectedPeriodoId);
    }
  }, [selectedPeriodoId, empleados, ensurePlanillas, fetchMovimientos, fetchPlanillaDias, fetchSueldos]);


  if (loading) return <div className="p-10 flex justify-center"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div></div>;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-6">
      <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between border-b border-slate-100 pb-6 dark:border-dark-border">
        <div>
          <div className="flex items-center gap-2 text-primary">
            <Briefcase className="h-6 w-6" />
            <p className="font-bold uppercase tracking-widest text-primary/80 text-xs">Recursos Humanos</p>
          </div>
          <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">Gestión de Personal</h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            Directorio de empleados, liquidación de sueldos y control de asistencia diario.
          </p>
        </div>

        <div className="flex overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-dark-card">
          {[
            { id: 'directorio', label: 'Directorio', icon: Users },
            { id: 'liquidacion', label: 'Liquidaciones', icon: Wallet },
            { id: 'diario', label: 'Control Diario', icon: Calendar },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as 'directorio' | 'liquidacion' | 'diario')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* ----------------- DIRECTORIO TAB ----------------- */}
      {activeTab === 'directorio' && (
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-4">
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar empleado..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm shadow-sm focus:border-primary focus:ring-1 focus:ring-primary dark:border-dark-border dark:bg-dark-card"
              />
            </div>

            <div className="flex items-center gap-2 ml-auto w-full md:w-auto">
              <div className="flex bg-slate-100 p-1 rounded-lg dark:bg-dark-card">
                <button onClick={() => setViewMode('grid')} className={`p-2 rounded-md transition-all ${viewMode === 'grid' ? 'bg-white shadow dark:bg-white/10' : 'text-slate-400'}`}>
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button onClick={() => setViewMode('list')} className={`p-2 rounded-md transition-all ${viewMode === 'list' ? 'bg-white shadow dark:bg-white/10' : 'text-slate-400'}`}>
                  <List className="h-4 w-4" />
                </button>
              </div>

              <button
                onClick={() => {
                  setEmployeeForm({ id: '', nombre: '', apellido: '', dni: '', legajo: '', lugar_trabajo: '', foto_url: '', usuario_id: '', fecha_nacimiento: '' });
                  setEmployeeFormOpen(true);
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-transform hover:scale-105"
              >
                <UserPlus className="h-4 w-4" /> <span className="hidden sm:inline">Nuevo</span>
              </button>
            </div>
          </div>

          {viewMode === 'grid' ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredEmpleados.map((empleado) => (
                <Link href={`/empleados/${empleado.id}`} key={empleado.id} className="group relative flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md hover:border-primary/30 dark:border-dark-border dark:bg-dark-card">
                  <div className="flex items-start justify-between">
                    <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-lg font-bold text-slate-500">
                      {empleado.foto_url ? (
                        <img src={empleado.foto_url} alt="Avatar" className="h-full w-full object-cover" />
                      ) : (
                        getInitials(formatNombreCompleto(empleado))
                      )}
                    </div>
                    <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 z-10">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setEmployeeForm({
                            id: empleado.id,
                            nombre: empleado.nombre,
                            apellido: empleado.apellido ?? '',
                            dni: empleado.dni ?? '',
                            legajo: empleado.legajo ?? '',
                            lugar_trabajo: empleado.lugar_trabajo ?? '',
                            foto_url: empleado.foto_url ?? '',
                            usuario_id: empleado.usuario_id ?? '',
                            fecha_nacimiento: empleado.fecha_nacimiento ?? '',
                          });
                          setEmployeeFormOpen(true);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-50 hover:text-primary"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h3 className="font-bold text-slate-900 dark:text-white group-hover:text-primary transition-colors">{formatNombreCompleto(empleado)}</h3>
                    <span className="inline-block mt-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-white/5">
                      {empleado.lugar_trabajo || 'Sin Asignar'}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1 text-xs text-slate-500">
                    <p>Legajo: <span className="font-medium text-slate-700 dark:text-slate-300">{empleado.legajo || '-'}</span></p>
                    <p>DNI: <span className="font-medium text-slate-700 dark:text-slate-300">{empleado.dni || '-'}</span></p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-dark-border dark:bg-dark-card">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 dark:bg-white/5">
                    <th className="px-6 py-4">Empleado</th>
                    <th className="px-6 py-4">Legajo</th>
                    <th className="px-6 py-4">Puesto</th>
                    <th className="px-6 py-4">DNI</th>
                    <th className="px-6 py-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEmpleados.map(empleado => (
                    <tr key={empleado.id} className="group hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer" onClick={() => window.location.href = `/empleados/${empleado.id}`}>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden text-xs font-bold text-slate-500">
                            {empleado.foto_url ? <img src={empleado.foto_url} className="h-full w-full object-cover" /> : getInitials(formatNombreCompleto(empleado))}
                          </div>
                          <span className="font-semibold text-slate-900 dark:text-white group-hover:text-primary">{formatNombreCompleto(empleado)}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-slate-600 dark:text-slate-400">{empleado.legajo || '-'}</td>
                      <td className="px-6 py-4">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-white/10">
                          {empleado.lugar_trabajo || 'Sin Asignar'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-600 dark:text-slate-400">{empleado.dni || '-'}</td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEmployeeForm({
                              id: empleado.id,
                              nombre: empleado.nombre,
                              apellido: empleado.apellido ?? '',
                              dni: empleado.dni ?? '',
                              legajo: empleado.legajo ?? '',
                              lugar_trabajo: empleado.lugar_trabajo ?? '',
                              foto_url: empleado.foto_url ?? '',
                              usuario_id: empleado.usuario_id ?? '',
                              fecha_nacimiento: empleado.fecha_nacimiento ?? '',
                            });
                            setEmployeeFormOpen(true);
                          }}
                          className="p-2 text-slate-400 hover:text-primary"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ----------------- LIQUIDACION TAB ----------------- */}
      {activeTab === 'liquidacion' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex flex-col md:flex-row gap-4 justify-between items-center bg-white p-4 rounded-2xl border border-slate-200 shadow-sm dark:bg-dark-card dark:border-dark-border">
            <div className="flex items-center gap-4 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
              {periodos.map(p => (
                <button
                  key={p.id}
                  onClick={() => setSelectedPeriodoId(p.id)}
                  className={`flex flex-col items-start min-w-[140px] px-4 py-2 rounded-xl text-sm border transition-all ${selectedPeriodoId === p.id
                    ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-dark-border dark:hover:bg-white/5'
                    }`}
                >
                  <span className="font-bold">{formatDateDisplay(p.fecha_inicio)}</span>
                  {p.abierto && <span className="mt-1 inline-block w-2 h-2 rounded-full bg-emerald-500" title="Abierto"></span>}
                </button>
              ))}
            </div>
          </div>

          {selectedPeriodo && (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 space-y-4">
                {empleados.map(empleado => {
                  const sueldo = sueldos.find(s => s.empleado_id === empleado.id);
                  const deuda = deudaPorEmpleado.get(empleado.id) || 0;

                  return (
                    <div key={empleado.id} className="group relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md dark:border-dark-border dark:bg-dark-card">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden">
                          {empleado.foto_url ? <img src={empleado.foto_url} className="h-full w-full object-cover" /> : <span className="font-bold text-slate-400">{getInitials(formatNombreCompleto(empleado))}</span>}
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-800 dark:text-white">{formatNombreCompleto(empleado)}</h4>
                          <span className={deuda > 0 ? 'text-xs text-rose-500 font-semibold' : 'text-xs text-slate-500'}>
                            Deuda: {formatCurrency(deuda)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-auto">
                        {sueldo ? (
                          <div className="text-right">
                            <span className="block text-xs text-slate-500 uppercase tracking-wider">Pagado</span>
                            <span className="font-bold text-emerald-600">{formatCurrency(sueldo.total || 0)}</span>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedEmpleadoId(empleado.id);
                              setSueldoForm({
                                periodo_inicio: selectedPeriodo.fecha_inicio,
                                periodo_fin: selectedPeriodo.fecha_fin,
                                sueldo_base: '',
                                horas_extra: '',
                                bonificaciones: '',
                                descuentos: String(deuda),
                              });
                              setPayrollModal({ open: true, mode: 'sueldo' });
                            }}
                            className="rounded-xl px-4 py-2 bg-slate-900 text-white text-sm font-semibold shadow-lg shadow-slate-900/20 hover:bg-slate-800 transition-all dark:bg-white dark:text-slate-900"
                          >
                            Liquidar
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setSelectedEmpleadoId(empleado.id);
                            setAdelantoForm({
                              fecha: new Date().toISOString().split('T')[0],
                              monto: '',
                              descripcion: 'Adelanto de sueldo'
                            });
                            setPayrollModal({ open: true, mode: 'adelanto' });
                          }}
                          className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-primary transition-colors"
                          title="Dar Adelanto"
                        >
                          <Wallet className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-4">
                <div className="rounded-3xl bg-slate-900 p-6 text-white shadow-xl dark:bg-white dark:text-slate-900">
                  <h3 className="text-lg font-bold opacity-90">Resumen</h3>
                  <div className="mt-4 flex justify-between items-center">
                    <span className="text-sm opacity-70">Total Liquidado</span>
                    <span className="font-mono font-bold text-lg">
                      {formatCurrency(sueldos.reduce((acc, s) => acc + (s.total || 0), 0))}
                    </span>
                  </div>
                </div>
              </div>

            </div>
          )}
        </div>
      )}

      {/* ----------------- DIARIO TAB ----------------- */}
      {activeTab === 'diario' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-slate-100 p-2 dark:bg-white/5">
                <Calendar className="h-6 w-6 text-slate-500" />
              </div>
              <input
                type="date"
                value={quickAction.fecha}
                onChange={(e) => setQuickAction((prev) => ({ ...prev, fecha: e.target.value }))}
                className="rounded-xl border-slate-200 text-lg font-bold text-slate-700 shadow-sm focus:border-primary focus:ring-primary dark:border-dark-border dark:bg-dark-card dark:text-white"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEmpleados.map((empleado) => {
              const novedades = planillaDias.filter(
                (d) => d.empleado_id === empleado.id && d.fecha === quickAction.fecha
              );

              return (
                <div key={empleado.id} className="relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:shadow-md dark:border-dark-border dark:bg-dark-card">
                  <div className="flex items-start justify-between">
                    <div className="flex gap-3">
                      <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-500 overflow-hidden">
                        {empleado.foto_url ? <img src={empleado.foto_url} className="h-full w-full object-cover" /> : getInitials(formatNombreCompleto(empleado))}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800 dark:text-white">{formatNombreCompleto(empleado)}</h4>
                        <p className="text-xs text-slate-500">{empleado.lugar_trabajo || 'General'}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => setQuickAction(prev => ({
                        ...prev,
                        open: true,
                        mode: 'planilla',
                        empleadoId: empleado.id,
                        tipo: 'llegada_tarde',
                        hora_llegada: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
                        observaciones: '',
                        certificadoFile: null
                      }))}
                      className="rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-white transition-colors"
                    >
                      Cargar Novedad
                    </button>
                  </div>

                  <div className="mt-4 space-y-2">
                    {novedades.length > 0 ? novedades.map(nov => {
                      const tipoInfo = PLANILLA_TIPOS.find(t => t.value === nov.tipo);
                      const Icon = tipoInfo?.icon || AlertTriangle;
                      return (
                        <div key={nov.id} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${tipoInfo?.tone || 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                          <div className="flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5" />
                            <span>{tipoInfo?.label || nov.tipo}</span>
                          </div>
                          {nov.hora_llegada && <span className="opacity-75">{nov.hora_llegada}</span>}
                          {nov.fecha_hasta && <span className="opacity-75">Hasta: {formatDateDisplay(nov.fecha_hasta)}</span>}
                        </div>
                      );
                    }) : (
                      <div className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-400 dark:border-dark-border dark:bg-white/5">
                        <CheckCircle className="h-3.5 w-3.5" />
                        <span>Sin novedades</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ----------------- MODALS ----------------- */}
      {/* Employee Form Modal */}
      {employeeFormOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl dark:bg-dark-card">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold">{employeeForm.id ? 'Editar Empleado' : 'Nuevo Empleado'}</h3>
                <button onClick={() => setEmployeeFormOpen(false)} className="rounded-full bg-slate-100 p-2"><X className="h-5 w-5" /></button>
              </div>
              <form onSubmit={handleSaveEmployee} className="grid grid-cols-2 gap-4">
                <div className="col-span-2 flex justify-center mb-2">
                  <label className="relative cursor-pointer group">
                    <div className="h-20 w-20 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center border-2 border-dashed border-slate-300 hover:border-primary">
                      {fotoPreview || employeeForm.foto_url ? (
                        <img src={fotoPreview || employeeForm.foto_url} className="h-full w-full object-cover" />
                      ) : <UserPlus className="h-8 w-8 text-slate-400" />}
                    </div>
                    <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) { setFotoFile(f); setFotoPreview(URL.createObjectURL(f)); }
                    }} />
                  </label>
                </div>
                <input required value={employeeForm.nombre} onChange={e => setEmployeeForm(p => ({ ...p, nombre: e.target.value }))} placeholder="Nombre" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <input required value={employeeForm.apellido} onChange={e => setEmployeeForm(p => ({ ...p, apellido: e.target.value }))} placeholder="Apellido" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <input value={employeeForm.dni} onChange={e => setEmployeeForm(p => ({ ...p, dni: e.target.value }))} placeholder="DNI" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <input value={employeeForm.legajo} onChange={e => setEmployeeForm(p => ({ ...p, legajo: e.target.value }))} placeholder="Legajo" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <input value={employeeForm.lugar_trabajo} onChange={e => setEmployeeForm(p => ({ ...p, lugar_trabajo: e.target.value }))} placeholder="Lugar de Trabajo" className="col-span-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />

                <div className="col-span-2 flex justify-end gap-3 mt-4">
                  <button type="button" onClick={() => setEmployeeFormOpen(false)} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600">Cancelar</button>
                  <button type="submit" className="rounded-xl bg-primary px-6 py-2 text-sm font-semibold text-white shadow-lg">Guardar</button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Quick Action / Novedades Modal */}
      {quickAction.open && (
        <ModalPortal>
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl dark:bg-dark-card border border-slate-200 dark:border-dark-border">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-primary">Novedad</span>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    Registrar Novedad
                  </h3>
                </div>
                <button
                  onClick={() => setQuickAction(prev => ({ ...prev, open: false }))}
                  className="rounded-full bg-slate-100 p-2 dark:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleQuickActionSubmit} className="space-y-4">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 dark:bg-white/5 dark:border-dark-border flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-200 overflow-hidden">
                    {(() => {
                      const emp = empleados.find(e => e.id === quickAction.empleadoId);
                      return emp?.foto_url ? <img src={emp.foto_url} className="h-full w-full object-cover" /> : <div className="h-full w-full flex items-center justify-center font-bold text-slate-500">{emp ? getInitials(formatNombreCompleto(emp)) : '?'}</div>;
                    })()}
                  </div>
                  <div>
                    <p className="font-bold text-slate-800 dark:text-white">
                      {empleados.find(e => e.id === quickAction.empleadoId) ? formatNombreCompleto(empleados.find(e => e.id === quickAction.empleadoId)!) : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateDisplay(quickAction.fecha)}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase mb-2 block">Tipo de Novedad</label>
                  <div className="grid grid-cols-2 gap-2">
                    {PLANILLA_TIPOS.map(tipo => {
                      const Icon = tipo.icon;
                      const active = quickAction.tipo === tipo.value;
                      return (
                        <button
                          key={tipo.value}
                          type="button"
                          onClick={() => {
                            let update: any = { tipo: tipo.value };
                            if (tipo.value === 'llegada_tarde' && !quickAction.hora_llegada) {
                              update.hora_llegada = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
                            }
                            setQuickAction(prev => ({ ...prev, ...update }));
                          }}
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${active
                            ? 'bg-primary text-white border-primary shadow-md shadow-primary/20'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 dark:bg-dark-card dark:border-dark-border dark:text-slate-300'
                            }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {tipo.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {quickAction.tipo === 'llegada_tarde' && (
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Horario de Llegada</label>
                    <div className="relative">
                      <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="time"
                        required
                        value={quickAction.hora_llegada}
                        onChange={e => setQuickAction(p => ({ ...p, hora_llegada: e.target.value }))}
                        className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 font-bold text-slate-700"
                      />
                    </div>
                  </div>
                )}

                {quickAction.tipo === 'vacaciones' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Desde</label>
                      <input type="date" disabled value={quickAction.fecha} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Hasta</label>
                      <input
                        type="date"
                        required
                        min={quickAction.fecha}
                        value={quickAction.fecha_hasta}
                        onChange={e => setQuickAction(p => ({ ...p, fecha_hasta: e.target.value }))}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 font-bold"
                      />
                    </div>
                  </div>
                )}

                {quickAction.tipo === 'falta_con_cert' && (
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                    <label className="text-xs font-semibold text-emerald-800 uppercase mb-1 block">Adjuntar Certificado</label>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setQuickAction(p => ({ ...p, certificadoFile: f }));
                      }}
                      className="w-full text-sm text-emerald-700 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-100 file:text-emerald-700 hover:file:bg-emerald-200"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Observaciones</label>
                  <textarea
                    value={quickAction.observaciones}
                    onChange={(e) => setQuickAction(p => ({ ...p, observaciones: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm h-20 resize-none dark:bg-dark-card dark:border-dark-border"
                    placeholder="Detalles adicionales..."
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all"
                  >
                    Guardar Novedad
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {payrollModal.open && (
        <ModalPortal>
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-dark-card">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold">{payrollModal.mode === 'adelanto' ? 'Registrar Adelanto' : 'Liquidar Sueldo'}</h3>
                <button onClick={() => setPayrollModal(p => ({ ...p, open: false }))} className="rounded-full bg-slate-100 p-2"><X className="h-5 w-5" /></button>
              </div>
              {payrollModal.mode === 'adelanto' ? (
                <form onSubmit={handleAddAdelanto} className="space-y-4">
                  <input type="number" required placeholder="Monto" value={adelantoForm.monto} onChange={e => setAdelantoForm(p => ({ ...p, monto: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
                  <input placeholder="Descripción" value={adelantoForm.descripcion} onChange={e => setAdelantoForm(p => ({ ...p, descripcion: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
                  <button type="submit" className="w-full rounded-xl bg-primary py-2 text-white font-bold">Guardar</button>
                </form>
              ) : (
                <form onSubmit={handleAddSueldo} className="space-y-4">
                  <input type="number" required placeholder="Sueldo Base" value={sueldoForm.sueldo_base} onChange={e => setSueldoForm(p => ({ ...p, sueldo_base: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
                  <button type="submit" className="w-full rounded-xl bg-primary py-2 text-white font-bold">Liquidar</button>
                </form>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      <ToastContainer />
    </div>
  );
}
