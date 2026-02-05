
'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Save,
  Wallet,
  UserPlus,
  BadgeCheck,
  AlertTriangle,
  Sun,
  PartyPopper,
  Pencil,
  Trash2,
  ImagePlus,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';
import { formatCurrency } from '@/lib/format';
import type { Empleado } from '@/types/database';

interface PeriodoLiquidacion {
  id: string;
  fecha_inicio: string;
  fecha_fin: string;
  abierto: boolean;
  creado_at?: string | null;
  cerrado_at?: string | null;
}

interface PlanillaPeriodo {
  id: string;
  empleado_id: string;
  periodo_id: string;
  llegadas_tarde: number;
  faltas_con_cert: number;
  faltas_sin_cert: number;
  vacaciones: number;
  feriados: number;
  anticipos_vales: number;
  observaciones: string | null;
  deuda_final: number | null;
  bloqueado: boolean;
}

interface MovimientoEmpleado {
  id: string;
  empleado_id: string;
  periodo_id: string;
  fecha: string;
  monto: number;
  descripcion: string | null;
  tipo?: string | null;
}

interface SueldoEmpleado {
  id: string;
  empleado_id: string;
  periodo_inicio: string;
  periodo_fin: string;
  total: number | null;
  pagado_at?: string | null;
}

interface PlanillaDia {
  id: string;
  empleado_id: string;
  periodo_id: string;
  fecha: string;
  fecha_hasta?: string | null;
  tipo: string;
  trabajado?: boolean | null;
  certificado_url?: string | null;
  observaciones?: string | null;
}

interface CalendarioDia {
  fecha: string;
  es_inhabil: boolean;
  es_feriado: boolean;
  descripcion?: string | null;
}

interface EmpleadoExtra extends Empleado {
  dni?: string | null;
  legajo?: string | null;
  lugar_trabajo?: string | null;
  foto_url?: string | null;
  apellido?: string | null;
  usuario_id?: string | null;
  fecha_nacimiento?: string | null;
}

const defaultPlanilla = {
  llegadas_tarde: 0,
  faltas_con_cert: 0,
  faltas_sin_cert: 0,
  vacaciones: 0,
  feriados: 0,
  anticipos_vales: 0,
  observaciones: '',
};

const PLANILLA_TIPOS: Array<{ value: string; label: string; icon: LucideIcon; tone: string }> = [
  { value: 'llegada_tarde', label: 'Llegada tarde', icon: AlertTriangle, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200' },
  { value: 'falta_con_cert', label: 'Falta con certificado', icon: BadgeCheck, tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200' },
  { value: 'falta_sin_cert', label: 'Falta sin certificado', icon: AlertTriangle, tone: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200' },
  { value: 'vacaciones', label: 'Vacaciones', icon: Sun, tone: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200' },
  { value: 'feriado', label: 'Feriado trabajado', icon: PartyPopper, tone: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-200' },
  { value: 'inhabil', label: 'Día inhábil trabajado', icon: X, tone: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200' },
];

const getInitials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const splitNombreApellido = (fullName: string) => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { nombre: fullName, apellido: '-' };
  }
  const apellido = parts.slice(0, -1).join(' ');
  const nombre = parts.slice(-1).join(' ');
  return { nombre, apellido };
};

const formatNombreCompleto = (empleado: EmpleadoExtra) =>
  empleado.apellido ? `${empleado.apellido} ${empleado.nombre}`.trim() : empleado.nombre;

const getDaySpan = (start: string, end?: string | null) => {
  if (!end) return 1;
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 1;
  const diff = Math.round((endDate.getTime() - startDate.getTime()) / 86400000);
  return diff >= 0 ? diff + 1 : 1;
};

const formatDateDisplay = (dateValue?: string | null) => {
  if (!dateValue) return '-';
  const parts = dateValue.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return dateValue;
  return parsed.toLocaleDateString('es-AR');
};

const buildLegajo = (existing: Set<string>) => {
  let attempt = 0;
  while (attempt < 20) {
    const code = `L${Math.floor(1000 + Math.random() * 9000)}`;
    if (!existing.has(code)) return code;
    attempt += 1;
  }
  return `L${Math.floor(1000 + Math.random() * 9000)}`;
};

export default function EmpleadosPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const supabaseAny = supabase as any;

  const [empleados, setEmpleados] = useState<EmpleadoExtra[]>([]);
  const [usuarios, setUsuarios] = useState<EmpleadoExtra[]>([]);
  const [search, setSearch] = useState('');
  const [selectedEmpleadoId, setSelectedEmpleadoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [periodos, setPeriodos] = useState<PeriodoLiquidacion[]>([]);
  const [selectedPeriodoId, setSelectedPeriodoId] = useState<string | null>(null);
  const [planillas, setPlanillas] = useState<PlanillaPeriodo[]>([]);
  const [planillaDias, setPlanillaDias] = useState<PlanillaDia[]>([]);
  const [consumos, setConsumos] = useState<MovimientoEmpleado[]>([]);
  const [vales, setVales] = useState<MovimientoEmpleado[]>([]);
  const [sueldos, setSueldos] = useState<SueldoEmpleado[]>([]);
  const [calendarioDias, setCalendarioDias] = useState<CalendarioDia[]>([]);

  const [employeeFormOpen, setEmployeeFormOpen] = useState(false);
  const [employeeForm, setEmployeeForm] = useState({
    id: '',
    nombre: '',
    apellido: '',
    dni: '',
    legajo: '',
    lugar_trabajo: '',
    foto_url: '',
    usuario_id: '',
    fecha_nacimiento: '',
  });
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string>('');

  const [periodoForm, setPeriodoForm] = useState({
    fecha_inicio: '',
    fecha_fin: '',
  });

  const [consumoForm, setConsumoForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    monto: '',
    descripcion: '',
  });

  const [adelantoForm, setAdelantoForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    monto: '',
    descripcion: '',
  });

  const [valeForm, setValeForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    monto: '',
    descripcion: '',
    tipo: 'Anticipo',
  });

  const [sueldoForm, setSueldoForm] = useState({
    periodo_inicio: '',
    periodo_fin: '',
    sueldo_base: '',
    horas_extra: '',
    bonificaciones: '',
    descuentos: '',
  });

  const [planillaDiaForm, setPlanillaDiaForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    tipo: 'llegada_tarde',
    observaciones: '',
  });
  const [planillaEditId, setPlanillaEditId] = useState<string | null>(null);
  const [planillaEditForm, setPlanillaEditForm] = useState({
    fecha: '',
    fecha_hasta: '',
    tipo: 'llegada_tarde',
    observaciones: '',
    trabajado: false,
  });
  const [planillaSort, setPlanillaSort] = useState<'desc' | 'asc'>('desc');
  const [planillaFilterType, setPlanillaFilterType] = useState('todos');
  const [planillaFilterDate, setPlanillaFilterDate] = useState('');
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });
  const [quickAction, setQuickAction] = useState<{
    open: boolean;
    mode: 'planilla' | 'consumo';
    empleadoId: string;
    tipo: string;
    fecha: string;
    fecha_hasta: string;
    observaciones: string;
    trabajado: boolean;
    certificadoFile: File | null;
    monto: string;
    descripcion: string;
  }>({
    open: false,
    mode: 'planilla',
    empleadoId: '',
    tipo: 'llegada_tarde',
    fecha: new Date().toISOString().split('T')[0],
    fecha_hasta: '',
    observaciones: '',
    trabajado: false,
    certificadoFile: null,
    monto: '',
    descripcion: '',
  });
  const [payrollModal, setPayrollModal] = useState<{
    open: boolean;
    mode: 'adelanto' | 'sueldo';
  }>({ open: false, mode: 'adelanto' });
  const selectedEmpleado = useMemo(
    () => empleados.find((empleado) => empleado.id === selectedEmpleadoId) ?? null,
    [empleados, selectedEmpleadoId],
  );

  const selectedPeriodo = useMemo(
    () => periodos.find((periodo) => periodo.id === selectedPeriodoId) ?? null,
    [periodos, selectedPeriodoId],
  );

  useEffect(() => {
    if (!selectedPeriodo) return;
    setSueldoForm((prev) => ({
      ...prev,
      periodo_inicio: selectedPeriodo.fecha_inicio,
      periodo_fin: selectedPeriodo.fecha_fin,
    }));
  }, [selectedPeriodo]);

  const planillaTiposByValue = useMemo(
    () => new Map(PLANILLA_TIPOS.map((tipo) => [tipo.value, tipo])),
    [],
  );

  const calendarioOpciones = useMemo(() => {
    const inhabil = calendarioDias.filter((item) => item.es_inhabil);
    const feriado = calendarioDias.filter((item) => item.es_feriado);
    return { inhabil, feriado };
  }, [calendarioDias]);

  const getSuggestedCalendarDate = useCallback((tipo: string) => {
    const list = tipo === 'inhabil' ? calendarioOpciones.inhabil : tipo === 'feriado' ? calendarioOpciones.feriado : [];
    if (!list.length) return '';
    const todayKey = new Date().toISOString().split('T')[0];
    const upcoming = list.find((item) => item.fecha >= todayKey);
    return (upcoming ?? list[0]).fecha;
  }, [calendarioOpciones]);

  const openPeriodo = useMemo(
    () => periodos.find((periodo) => periodo.abierto) ?? null,
    [periodos],
  );

  const deudaPorEmpleado = useMemo(() => {
    const map = new Map<string, number>();
    consumos.forEach((item) => {
      map.set(item.empleado_id, (map.get(item.empleado_id) ?? 0) + Number(item.monto ?? 0));
    });
    vales.forEach((item) => {
      map.set(item.empleado_id, (map.get(item.empleado_id) ?? 0) + Number(item.monto ?? 0));
    });
    return map;
  }, [consumos, vales]);

  const filteredEmpleados = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = term
      ? empleados.filter((empleado) =>
      [empleado.nombre, empleado.apellido, empleado.dni, empleado.legajo, empleado.lugar_trabajo]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
      )
      : empleados;

    return [...filtered].sort((a, b) => {
      const apellidoA = (a.apellido ?? '').toLowerCase();
      const apellidoB = (b.apellido ?? '').toLowerCase();
      if (apellidoA !== apellidoB) return apellidoA.localeCompare(apellidoB);
      return (a.nombre ?? '').toLowerCase().localeCompare((b.nombre ?? '').toLowerCase());
    });
  }, [empleados, search]);

  const fetchEmpleados = useCallback(async () => {
    const { data, error } = await supabase
      .from('empleados')
      .select('id, nombre, apellido, usuario, usuario_id, rol, dni, legajo, lugar_trabajo, foto_url, fecha_nacimiento');

    if (error) {
      showToast('No se pudieron cargar los empleados', 'error');
      return [] as EmpleadoExtra[];
    }
    return (data as EmpleadoExtra[]) ?? [];
  }, [showToast]);

  const fetchUsuarios = useCallback(async () => {
    const { data, error } = await supabase
      .from('empleados')
      .select('id, nombre, apellido, usuario')
      .not('usuario', 'is', null)
      .order('nombre', { ascending: true });

    if (error) {
      showToast('No se pudieron cargar los usuarios', 'error');
      return [] as EmpleadoExtra[];
    }
    return (data as EmpleadoExtra[]) ?? [];
  }, [showToast]);

  const fetchPeriodos = useCallback(async () => {
    const { data, error } = await supabase
      .from('empleados_periodos')
      .select('*')
      .order('fecha_inicio', { ascending: false });

    if (error) {
      showToast('No se pudieron cargar los períodos', 'error');
      return [] as PeriodoLiquidacion[];
    }
    return (data as PeriodoLiquidacion[]) ?? [];
  }, [showToast]);

  const fetchPlanillas = useCallback(async (periodoId: string) => {
    const { data, error } = await supabase
      .from('empleados_planillas')
      .select('*')
      .eq('periodo_id', periodoId);

    if (error) {
      showToast('No se pudieron cargar las planillas', 'error');
      return [] as PlanillaPeriodo[];
    }
    return (data as PlanillaPeriodo[]) ?? [];
  }, [showToast]);

  const fetchMovimientos = useCallback(async (periodoId: string) => {
    const [{ data: consumosData, error: consumosError }, { data: valesData, error: valesError }] =
      await Promise.all([
        supabase
          .from('empleados_consumos')
          .select('id, empleado_id, periodo_id, fecha, monto, descripcion')
          .eq('periodo_id', periodoId)
          .order('fecha', { ascending: false }),
        supabase
          .from('empleados_vales')
          .select('id, empleado_id, periodo_id, fecha, monto, descripcion, tipo')
          .eq('periodo_id', periodoId)
          .order('fecha', { ascending: false }),
      ]);

    if (consumosError || valesError) {
      showToast('No se pudieron cargar los movimientos', 'error');
      return { consumos: [], vales: [] } as { consumos: MovimientoEmpleado[]; vales: MovimientoEmpleado[] };
    }
    return {
      consumos: (consumosData as MovimientoEmpleado[]) ?? [],
      vales: (valesData as MovimientoEmpleado[]) ?? [],
    };
  }, [showToast]);

  const fetchPlanillaDias = useCallback(async (periodoId: string) => {
    const { data, error } = await supabase
      .from('empleados_planilla_dias')
      .select('id, empleado_id, periodo_id, fecha, fecha_hasta, tipo, trabajado, certificado_url, observaciones')
      .eq('periodo_id', periodoId)
      .order('fecha', { ascending: false });

    if (error) {
      showToast('No se pudieron cargar los registros diarios', 'error');
      return [] as PlanillaDia[];
    }
    return (data as PlanillaDia[]) ?? [];
  }, [showToast]);

  const fetchSueldos = useCallback(async (periodo: PeriodoLiquidacion) => {
    const { data, error } = await supabase
      .from('empleados_sueldos')
      .select('id, empleado_id, periodo_inicio, periodo_fin, total, pagado_at')
      .gte('periodo_fin', periodo.fecha_inicio)
      .lte('periodo_inicio', periodo.fecha_fin)
      .order('pagado_at', { ascending: false });

    if (error) {
      showToast('No se pudieron cargar los sueldos', 'error');
      return [] as SueldoEmpleado[];
    }
    return (data as SueldoEmpleado[]) ?? [];
  }, [showToast]);
  const handleFotoSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setFotoFile(null);
      setFotoPreview('');
      return;
    }
    setFotoFile(file);
    setFotoPreview(URL.createObjectURL(file));
  };

  const uploadFoto = async (empleadoId: string) => {
    if (!fotoFile) return employeeForm.foto_url || null;
    const ext = fotoFile.name.split('.').pop() || 'jpg';
    const path = `avatars/${empleadoId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('empleados').upload(path, fotoFile, {
      upsert: true,
      contentType: fotoFile.type,
    });
    if (error) {
      showToast('No se pudo subir la foto', 'error');
      return employeeForm.foto_url || null;
    }
    const { data } = supabase.storage.from('empleados').getPublicUrl(path);
    return data.publicUrl;
  };

  const uploadCertificado = async (empleadoId: string, file: File | null) => {
    if (!file) return null;
    const ext = file.name.split('.').pop() || 'pdf';
    const path = `certificados/${empleadoId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('empleados').upload(path, file, {
      upsert: true,
      contentType: file.type,
    });
    if (error) {
      showToast('No se pudo subir el certificado', 'error');
      return null;
    }
    const { data } = supabase.storage.from('empleados').getPublicUrl(path);
    return data.publicUrl;
  };

  const fetchCalendarioDias = useCallback(async () => {
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - 60);
    const end = new Date(today);
    end.setDate(today.getDate() + 180);
    const startKey = start.toISOString().split('T')[0];
    const endKey = end.toISOString().split('T')[0];
    const { data, error } = await supabase
      .from('calendario_dias')
      .select('fecha, es_inhabil, es_feriado, descripcion')
      .gte('fecha', startKey)
      .lte('fecha', endKey)
      .order('fecha', { ascending: true });
    if (error) {
      showToast('No se pudieron cargar los días del calendario', 'error');
      return [] as CalendarioDia[];
    }
    return (data as CalendarioDia[]) ?? [];
  }, [showToast]);

  const ensurePlanillas = useCallback(async (periodoId: string, empleadosList: EmpleadoExtra[]) => {
    const existing = await fetchPlanillas(periodoId);
    const existingIds = new Set(existing.map((item) => item.empleado_id));
    const missing = empleadosList.filter((empleado) => !existingIds.has(empleado.id));

    if (missing.length) {
      await supabaseAny.from('empleados_planillas').insert(
        missing.map((empleado) => ({
          empleado_id: empleado.id,
          periodo_id: periodoId,
          ...defaultPlanilla,
        })) as any,
      );
    }
    return await fetchPlanillas(periodoId);
  }, [fetchPlanillas, supabaseAny]);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    const load = async () => {
      setLoading(true);
      const [empleadosData, periodosData, usuariosData] = await Promise.all([
        fetchEmpleados(),
        fetchPeriodos(),
        fetchUsuarios(),
      ]);
      const calendarioData = await fetchCalendarioDias();
      setEmpleados(empleadosData);
      setUsuarios(usuariosData);
      setPeriodos(periodosData);
      setCalendarioDias(calendarioData);

      const open = periodosData.find((periodo) => periodo.abierto) ?? periodosData[0] ?? null;
      setSelectedPeriodoId(open?.id ?? null);
      if (open?.id) {
        const planillasData = await ensurePlanillas(open.id, empleadosData);
        setPlanillas(planillasData);
        const movimientos = await fetchMovimientos(open.id);
        setConsumos(movimientos.consumos);
        setVales(movimientos.vales);
        const sueldosData = await fetchSueldos(open);
        setSueldos(sueldosData);
        const dias = await fetchPlanillaDias(open.id);
        setPlanillaDias(dias);
      }
      setLoading(false);
    };

    void load();
  }, [isAdmin, fetchEmpleados, fetchPeriodos, fetchUsuarios, fetchCalendarioDias, ensurePlanillas, fetchMovimientos, fetchPlanillaDias]);

  useEffect(() => {
    const loadPeriodo = async () => {
      if (!selectedPeriodoId) return;
    const planillasData = await ensurePlanillas(selectedPeriodoId, empleados);
    setPlanillas(planillasData);
    const movimientos = await fetchMovimientos(selectedPeriodoId);
    setConsumos(movimientos.consumos);
    setVales(movimientos.vales);
    if (selectedPeriodo) {
      const sueldosData = await fetchSueldos(selectedPeriodo);
      setSueldos(sueldosData);
    }
    const dias = await fetchPlanillaDias(selectedPeriodoId);
    setPlanillaDias(dias);
  };
    void loadPeriodo();
  }, [selectedPeriodoId, selectedPeriodo, empleados, ensurePlanillas, fetchMovimientos, fetchPlanillaDias, fetchSueldos]);

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <Users className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
            Sección exclusiva para administradores
          </h1>
          <p className="text-slate-900 dark:text-slate-300">
            No tenés permisos para acceder a la gestión de empleados.
          </p>
        </div>
      </div>
    );
  }

  const handleSaveEmployee = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const legajoActual = employeeForm.legajo?.trim();
    const legajoSet = new Set(empleados.map((item) => item.legajo).filter(Boolean) as string[]);
    const legajo = legajoActual || buildLegajo(legajoSet);
    const payload = {
      nombre: employeeForm.nombre,
      apellido: employeeForm.apellido || null,
      dni: employeeForm.dni || null,
      legajo,
      lugar_trabajo: employeeForm.lugar_trabajo || null,
      foto_url: employeeForm.foto_url || null,
      usuario_id: employeeForm.usuario_id || null,
      fecha_nacimiento: employeeForm.fecha_nacimiento || null,
    };

    if (employeeForm.id) {
      const fotoUrl = await uploadFoto(employeeForm.id);
      const { error } = await supabaseAny
        .from('empleados')
        .update({ ...payload, foto_url: fotoUrl })
        .eq('id', employeeForm.id);
      if (error) {
        showToast('No se pudo actualizar el empleado', 'error');
        return;
      }
      showToast('Empleado actualizado', 'success');
    } else {
      const { data, error } = await supabaseAny
        .from('empleados')
        .insert(payload)
        .select('id')
        .single();
      if (error || !data?.id) {
        showToast('No se pudo crear el empleado', 'error');
        return;
      }
      const fotoUrl = await uploadFoto(data.id);
      if (fotoUrl) {
        await supabaseAny.from('empleados').update({ foto_url: fotoUrl }).eq('id', data.id);
      }
      showToast('Empleado creado', 'success');
    }

    setEmployeeForm({
      id: '',
      nombre: '',
      apellido: '',
      dni: '',
      legajo: '',
      lugar_trabajo: '',
      foto_url: '',
      usuario_id: '',
      fecha_nacimiento: '',
    });
    setFotoFile(null);
    setFotoPreview('');
    setEmployeeFormOpen(false);
    const [empleadosData, usuariosData] = await Promise.all([fetchEmpleados(), fetchUsuarios()]);
    setEmpleados(empleadosData);
    setUsuarios(usuariosData);
  };

  const handleCreatePeriodo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (openPeriodo) {
      showToast('Cerrá el período actual antes de crear otro.', 'error');
      return;
    }
    if (!periodoForm.fecha_inicio || !periodoForm.fecha_fin) {
      showToast('Ingresá fechas válidas.', 'error');
      return;
    }
    const { error } = await supabaseAny.from('empleados_periodos').insert([
      {
        fecha_inicio: periodoForm.fecha_inicio,
        fecha_fin: periodoForm.fecha_fin,
        abierto: true,
      },
    ] as any);
    if (error) {
      showToast('No se pudo crear el período', 'error');
      return;
    }
    const periodosData = await fetchPeriodos();
    setPeriodos(periodosData);
    const open = periodosData.find((periodo) => periodo.abierto) ?? null;
    setSelectedPeriodoId(open?.id ?? null);
    setPeriodoForm({ fecha_inicio: '', fecha_fin: '' });
  };

  const handleCerrarPeriodo = async () => {
    if (!selectedPeriodoId || !selectedPeriodo) return;
    const planillasActuales = planillas.filter((planilla) => planilla.periodo_id === selectedPeriodoId);
    const updates = planillasActuales.map((planilla) => ({
      id: planilla.id,
      deuda_final: deudaPorEmpleado.get(planilla.empleado_id) ?? 0,
    }));

    if (updates.length) {
      await Promise.all(
        updates.map((item) =>
          supabaseAny.from('empleados_planillas').update({ deuda_final: item.deuda_final, bloqueado: true }).eq('id', item.id),
        ),
      );
    }

    await supabaseAny
      .from('empleados_periodos')
      .update({ abierto: false, cerrado_at: new Date().toISOString() })
      .eq('id', selectedPeriodoId);

    const periodosData = await fetchPeriodos();
    setPeriodos(periodosData);
    const open = periodosData.find((periodo) => periodo.abierto) ?? periodosData[0] ?? null;
    setSelectedPeriodoId(open?.id ?? null);
  };

  const handleAddConsumo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEmpleadoId || !selectedPeriodoId) return;
    const { error } = await supabaseAny.from('empleados_consumos').insert([
      {
        empleado_id: selectedEmpleadoId,
        periodo_id: selectedPeriodoId,
        fecha: consumoForm.fecha,
        monto: Number(consumoForm.monto),
        descripcion: consumoForm.descripcion || null,
      },
    ] as any);
    if (error) {
      showToast('No se pudo guardar el consumo', 'error');
      return;
    }
    const movimientos = await fetchMovimientos(selectedPeriodoId);
    setConsumos(movimientos.consumos);
    setConsumoForm({ fecha: new Date().toISOString().split('T')[0], monto: '', descripcion: '' });
  };

  const handleAddVale = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEmpleadoId || !selectedPeriodoId) return;
    const { error } = await supabaseAny.from('empleados_vales').insert([
      {
        empleado_id: selectedEmpleadoId,
        periodo_id: selectedPeriodoId,
        fecha: valeForm.fecha,
        monto: Number(valeForm.monto),
        descripcion: valeForm.descripcion || null,
        tipo: valeForm.tipo,
      },
    ] as any);
    if (error) {
      showToast('No se pudo guardar el vale', 'error');
      return;
    }
    const movimientos = await fetchMovimientos(selectedPeriodoId);
    setVales(movimientos.vales);
    setValeForm({ fecha: new Date().toISOString().split('T')[0], monto: '', descripcion: '', tipo: 'Anticipo' });
  };

  const handleAddAdelanto = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEmpleadoId || !selectedPeriodoId) return;
    const monto = Number(adelantoForm.monto);
    if (Number.isNaN(monto) || monto <= 0) {
      showToast('Monto inválido.', 'error');
      return;
    }
    const { error } = await supabaseAny.from('empleados_vales').insert([
      {
        empleado_id: selectedEmpleadoId,
        periodo_id: selectedPeriodoId,
        fecha: adelantoForm.fecha,
        monto,
        descripcion: adelantoForm.descripcion || null,
        tipo: 'Adelanto',
      },
    ]);
    if (error) {
      showToast('No se pudo guardar el adelanto', 'error');
      return;
    }
    const movimientos = await fetchMovimientos(selectedPeriodoId);
    setVales(movimientos.vales);
    setAdelantoForm({ fecha: new Date().toISOString().split('T')[0], monto: '', descripcion: '' });
    setPayrollModal((prev) => ({ ...prev, open: false }));
  };

  const handleAddSueldo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEmpleadoId || !selectedPeriodoId) return;
    const sueldoBase = Number(sueldoForm.sueldo_base || 0);
    const horasExtra = Number(sueldoForm.horas_extra || 0);
    const bonificaciones = Number(sueldoForm.bonificaciones || 0);
    const descuentos = Number(sueldoForm.descuentos || 0);
    const total =
      sueldoBase +
      horasExtra +
      bonificaciones -
      descuentos -
      Number(totalesPeriodo.adelantos || 0) -
      Number(totalesPeriodo.consumos || 0);

    const { error } = await supabaseAny.from('empleados_sueldos').insert([
      {
        empleado_id: selectedEmpleadoId,
        periodo_inicio: sueldoForm.periodo_inicio,
        periodo_fin: sueldoForm.periodo_fin,
        sueldo_base: sueldoBase,
        horas_extra: horasExtra,
        bonificaciones,
        descuentos,
        total,
        pagado_at: new Date().toISOString(),
      },
    ]);
    if (error) {
      showToast('No se pudo registrar el sueldo', 'error');
      return;
    }
    showToast('Sueldo registrado', 'success');
    setSueldoForm((prev) => ({
      ...prev,
      sueldo_base: '',
      horas_extra: '',
      bonificaciones: '',
      descuentos: '',
    }));
    setPayrollModal((prev) => ({ ...prev, open: false }));
  };

  const recalcPlanilla = async (empleadoId: string, periodoId: string, dias: PlanillaDia[]) => {
    const diasEmpleado = dias.filter((item) => item.empleado_id === empleadoId && item.periodo_id === periodoId);
    const counts = diasEmpleado.reduce(
      (acc, item) => {
        const span = item.tipo === 'vacaciones' ? getDaySpan(item.fecha, item.fecha_hasta) : 1;
        switch (item.tipo) {
          case 'llegada_tarde':
            acc.llegadas_tarde += 1;
            break;
          case 'falta_con_cert':
            acc.faltas_con_cert += 1;
            break;
          case 'falta_sin_cert':
            acc.faltas_sin_cert += 1;
            break;
          case 'vacaciones':
            acc.vacaciones += span;
            break;
          case 'feriado':
          case 'inhabil':
            acc.feriados += 1;
            break;
          default:
            break;
        }
        return acc;
      },
      { llegadas_tarde: 0, faltas_con_cert: 0, faltas_sin_cert: 0, vacaciones: 0, feriados: 0 },
    );

    const planilla = planillas.find(
      (item) => item.empleado_id === empleadoId && item.periodo_id === periodoId,
    );
    if (!planilla) return;

    await supabaseAny.from('empleados_planillas').update({
      ...counts,
    }).eq('id', planilla.id);

    const updated = await fetchPlanillas(periodoId);
    setPlanillas(updated);
  };

  const handleAddPlanillaDia = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedEmpleadoId || !selectedPeriodoId) return;
    const { error } = await supabaseAny.from('empleados_planilla_dias').insert([
      {
        empleado_id: selectedEmpleadoId,
        periodo_id: selectedPeriodoId,
        fecha: planillaDiaForm.fecha,
        tipo: planillaDiaForm.tipo,
        observaciones: planillaDiaForm.observaciones || null,
      },
    ]);
    if (error) {
      showToast('No se pudo guardar el registro diario', 'error');
      return;
    }
    const dias = await fetchPlanillaDias(selectedPeriodoId);
    setPlanillaDias(dias);
    await recalcPlanilla(selectedEmpleadoId, selectedPeriodoId, dias);
    setPlanillaDiaForm({ fecha: new Date().toISOString().split('T')[0], tipo: 'llegada_tarde', observaciones: '' });
  };

  const handleQuickAddForEmpleado = (empleadoId: string, tipo: string) => {
    const suggestedDate = ['feriado', 'inhabil'].includes(tipo) ? getSuggestedCalendarDate(tipo) : new Date().toISOString().split('T')[0];
    setQuickAction({
      open: true,
      mode: 'planilla',
      empleadoId,
      tipo,
      fecha: suggestedDate,
      fecha_hasta: '',
      observaciones: '',
      trabajado: false,
      certificadoFile: null,
      monto: '',
      descripcion: '',
    });
  };

  const handleQuickConsumo = (empleadoId: string) => {
    setQuickAction({
      open: true,
      mode: 'consumo',
      empleadoId,
      tipo: 'consumo',
      fecha: new Date().toISOString().split('T')[0],
      fecha_hasta: '',
      observaciones: '',
      trabajado: false,
      certificadoFile: null,
      monto: '',
      descripcion: '',
    });
  };

  const openAdelantoModal = () => {
    if (!selectedEmpleadoId) return;
    setAdelantoForm({ fecha: new Date().toISOString().split('T')[0], monto: '', descripcion: '' });
    setPayrollModal({ open: true, mode: 'adelanto' });
  };

  const openSueldoModal = () => {
    if (!selectedEmpleadoId) return;
    setSueldoForm((prev) => ({
      ...prev,
      sueldo_base: '',
      horas_extra: '',
      bonificaciones: '',
      descuentos: '',
    }));
    setPayrollModal({ open: true, mode: 'sueldo' });
  };

  const handleQuickActionSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPeriodoId) {
      showToast('Seleccioná un período activo.', 'error');
      return;
    }
    if (!quickAction.empleadoId) return;

    if (quickAction.mode === 'planilla') {
      if (quickAction.tipo === 'vacaciones' && !quickAction.fecha_hasta) {
        showToast('Indicá la fecha hasta para vacaciones.', 'error');
        return;
      }
      if (quickAction.tipo === 'vacaciones' && quickAction.fecha_hasta < quickAction.fecha) {
        showToast('La fecha hasta no puede ser anterior.', 'error');
        return;
      }
      const certificadoUrl =
        quickAction.tipo === 'falta_con_cert'
          ? await uploadCertificado(quickAction.empleadoId, quickAction.certificadoFile)
          : null;
      const { error } = await supabaseAny.from('empleados_planilla_dias').insert([
        {
          empleado_id: quickAction.empleadoId,
          periodo_id: selectedPeriodoId,
          fecha: quickAction.fecha,
          fecha_hasta: quickAction.fecha_hasta || null,
          tipo: quickAction.tipo,
          trabajado: ['feriado', 'inhabil'].includes(quickAction.tipo) ? quickAction.trabajado : null,
          certificado_url: certificadoUrl,
          observaciones: quickAction.observaciones || null,
        },
      ]);
      if (error) {
        showToast('No se pudo registrar la acción', 'error');
        return;
      }
      const dias = await fetchPlanillaDias(selectedPeriodoId);
      setPlanillaDias(dias);
      await recalcPlanilla(quickAction.empleadoId, selectedPeriodoId, dias);
    } else {
      const monto = Number(quickAction.monto);
      if (Number.isNaN(monto) || monto <= 0) {
        showToast('Monto inválido.', 'error');
        return;
      }
      const { error } = await supabaseAny.from('empleados_consumos').insert([
        {
          empleado_id: quickAction.empleadoId,
          periodo_id: selectedPeriodoId,
          fecha: quickAction.fecha,
          monto,
          descripcion: quickAction.descripcion || null,
        },
      ]);
      if (error) {
        showToast('No se pudo registrar el consumo', 'error');
        return;
      }
      const movimientos = await fetchMovimientos(selectedPeriodoId);
      setConsumos(movimientos.consumos);
    }

    setQuickAction((prev) => ({
      ...prev,
      open: false,
      empleadoId: '',
      observaciones: '',
      monto: '',
      descripcion: '',
    }));
  };

  const openConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmState({ open: true, title, message, onConfirm });
  };

  const handleDeleteEmpleado = async (empleadoId: string) => {
    openConfirm('Eliminar empleado', '¿Eliminar este empleado? Esta acción no se puede deshacer.', async () => {
      const { error } = await supabaseAny.from('empleados').delete().eq('id', empleadoId);
      if (error) {
        showToast('No se pudo eliminar el empleado', 'error');
        return;
      }
      if (selectedEmpleadoId === empleadoId) {
        setSelectedEmpleadoId(null);
      }
      const empleadosData = await fetchEmpleados();
      setEmpleados(empleadosData);
      showToast('Empleado eliminado', 'success');
    });
  };

  const handleEditPlanillaDia = (item: PlanillaDia) => {
    setPlanillaEditId(item.id);
    setPlanillaEditForm({
      fecha: item.fecha,
      fecha_hasta: item.fecha_hasta ?? '',
      tipo: item.tipo,
      observaciones: item.observaciones || '',
      trabajado: Boolean(item.trabajado),
    });
  };

  const handleUpdatePlanillaDia = async (id: string) => {
    if (!selectedPeriodoId || !selectedEmpleadoId) return;
    const { error } = await supabaseAny
      .from('empleados_planilla_dias')
      .update({
        fecha: planillaEditForm.fecha,
        fecha_hasta: planillaEditForm.fecha_hasta || null,
        tipo: planillaEditForm.tipo,
        trabajado: ['feriado', 'inhabil'].includes(planillaEditForm.tipo) ? planillaEditForm.trabajado : null,
        observaciones: planillaEditForm.observaciones || null,
      })
      .eq('id', id);
    if (error) {
      showToast('No se pudo actualizar el registro', 'error');
      return;
    }
    const dias = await fetchPlanillaDias(selectedPeriodoId);
    setPlanillaDias(dias);
    await recalcPlanilla(selectedEmpleadoId, selectedPeriodoId, dias);
    setPlanillaEditId(null);
  };

  const handleDeletePlanillaDia = async (id: string) => {
    if (!selectedPeriodoId || !selectedEmpleadoId) return;
    openConfirm('Eliminar registro', '¿Eliminar este registro diario?', async () => {
      const { error } = await supabaseAny.from('empleados_planilla_dias').delete().eq('id', id);
      if (error) {
        showToast('No se pudo eliminar el registro', 'error');
        return;
      }
      const dias = await fetchPlanillaDias(selectedPeriodoId);
      setPlanillaDias(dias);
      await recalcPlanilla(selectedEmpleadoId, selectedPeriodoId, dias);
    });
  };

  const handleQuickAdd = async (tipo: string) => {
    if (!selectedEmpleadoId || !selectedPeriodoId) return;
    const { error } = await supabaseAny.from('empleados_planilla_dias').insert([
      {
        empleado_id: selectedEmpleadoId,
        periodo_id: selectedPeriodoId,
        fecha: planillaDiaForm.fecha,
        tipo,
        observaciones: planillaDiaForm.observaciones || null,
      },
    ]);
    if (error) {
      showToast('No se pudo registrar el día', 'error');
      return;
    }
    const dias = await fetchPlanillaDias(selectedPeriodoId);
    setPlanillaDias(dias);
    await recalcPlanilla(selectedEmpleadoId, selectedPeriodoId, dias);
  };

  const planillaSeleccionada = planillas.find(
    (planilla) => planilla.empleado_id === selectedEmpleadoId && planilla.periodo_id === selectedPeriodoId,
  );

  const planillaDiasEmpleado = planillaDias.filter(
    (item) => item.empleado_id === selectedEmpleadoId && item.periodo_id === selectedPeriodoId,
  );

  const planillaEntries = useMemo(() => {
    if (!selectedEmpleadoId || !selectedPeriodoId) return [];
    const planillaItems = planillaDiasEmpleado.map((item) => ({
      id: item.id,
      kind: 'planilla' as const,
      raw: item,
      fecha: item.fecha,
      fecha_hasta: item.fecha_hasta ?? null,
      tipo: item.tipo,
      label: planillaTiposByValue.get(item.tipo)?.label ?? item.tipo.replace(/_/g, ' '),
      trabajado: item.trabajado ?? null,
      certificado_url: item.certificado_url ?? null,
      observaciones: item.observaciones ?? null,
    }));

    const consumosItems = consumos
      .filter((item) => item.empleado_id === selectedEmpleadoId && item.periodo_id === selectedPeriodoId)
      .map((item) => ({
        id: item.id,
        kind: 'consumo' as const,
        fecha: item.fecha,
        label: 'Consumo',
        monto: item.monto,
        descripcion: item.descripcion ?? null,
      }));

    const adelantosItems = vales
      .filter((item) => item.empleado_id === selectedEmpleadoId && item.periodo_id === selectedPeriodoId)
      .map((item) => ({
        id: item.id,
        kind: 'adelanto' as const,
        fecha: item.fecha,
        label: item.tipo ?? 'Adelanto',
        monto: item.monto,
        descripcion: item.descripcion ?? null,
      }));

    const sueldosItems = sueldos
      .filter((item) => item.empleado_id === selectedEmpleadoId)
      .map((item) => ({
        id: item.id,
        kind: 'sueldo' as const,
        fecha: item.pagado_at?.split('T')[0] ?? item.periodo_fin,
        label: 'Sueldo',
        monto: item.total ?? 0,
        descripcion: `${formatDateDisplay(item.periodo_inicio)} → ${formatDateDisplay(item.periodo_fin)}`,
      }));

    const merged = [...planillaItems, ...consumosItems, ...adelantosItems, ...sueldosItems];
    const filtered = merged.filter((item) => {
      if (planillaFilterType === 'todos') return true;
      if (planillaFilterType === 'falta') {
        return item.kind === 'planilla' && (item.tipo === 'falta_con_cert' || item.tipo === 'falta_sin_cert');
      }
      if (['llegada_tarde', 'vacaciones', 'feriado', 'inhabil'].includes(planillaFilterType)) {
        return item.kind === 'planilla' && item.tipo === planillaFilterType;
      }
      if (planillaFilterType === 'consumo') return item.kind === 'consumo';
      if (planillaFilterType === 'adelanto') return item.kind === 'adelanto';
      if (planillaFilterType === 'sueldo') return item.kind === 'sueldo';
      return true;
    });

    const dateFiltered = planillaFilterDate
      ? filtered.filter((item) => item.fecha === planillaFilterDate)
      : filtered;

    return [...dateFiltered].sort((a, b) => {
      if (planillaSort === 'asc') return a.fecha.localeCompare(b.fecha);
      return b.fecha.localeCompare(a.fecha);
    });
  }, [
    selectedEmpleadoId,
    selectedPeriodoId,
    planillaDiasEmpleado,
    consumos,
    vales,
    sueldos,
    planillaFilterType,
    planillaFilterDate,
    planillaSort,
    planillaTiposByValue,
  ]);

  const totalesPeriodo = useMemo(() => {
    if (!selectedEmpleadoId || !selectedPeriodoId) {
      return { consumos: 0, adelantos: 0 };
    }
    const consumosTotal = consumos
      .filter((item) => item.empleado_id === selectedEmpleadoId && item.periodo_id === selectedPeriodoId)
      .reduce((acc, item) => acc + Number(item.monto ?? 0), 0);
    const adelantosTotal = vales
      .filter((item) => item.empleado_id === selectedEmpleadoId && item.periodo_id === selectedPeriodoId)
      .reduce((acc, item) => acc + Number(item.monto ?? 0), 0);
    return { consumos: consumosTotal, adelantos: adelantosTotal };
  }, [consumos, vales, selectedEmpleadoId, selectedPeriodoId]);
  const resumenPeriodo = useMemo(() => {
    if (!planillaSeleccionada) return null;
    const totalEventos =
      planillaSeleccionada.llegadas_tarde +
      planillaSeleccionada.faltas_con_cert +
      planillaSeleccionada.faltas_sin_cert +
      planillaSeleccionada.vacaciones +
      planillaSeleccionada.feriados;
    const faltas = planillaSeleccionada.faltas_con_cert + planillaSeleccionada.faltas_sin_cert;
    return {
      totalEventos,
      faltas,
      llegadas: planillaSeleccionada.llegadas_tarde,
    };
  }, [planillaSeleccionada]);
  return (
    <div className="max-w-screen-2xl mx-auto space-y-8 px-4 pb-10">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Users className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-4xl font-bold text-slate-900 dark:text-white">Empleados</h1>
            <p className="text-slate-500 dark:text-slate-300">
              Registro diario, deuda por período y gestión del equipo.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setEmployeeForm({
              id: '',
              nombre: '',
              apellido: '',
              dni: '',
              legajo: '',
              lugar_trabajo: '',
              foto_url: '',
              usuario_id: '',
              fecha_nacimiento: '',
            });
            setEmployeeFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white"
        >
          <UserPlus className="h-4 w-4" />
          Nuevo empleado
        </button>
      </header>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Período actual</p>
              <p className="text-lg font-semibold text-slate-900 dark:text-white">
                {selectedPeriodo ? `${selectedPeriodo.fecha_inicio} → ${selectedPeriodo.fecha_fin}` : 'Sin período'}
              </p>
            </div>
            {selectedPeriodo?.abierto ? (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                Abierto
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                Cerrado
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              value={selectedPeriodoId ?? ''}
              onChange={(event) => setSelectedPeriodoId(event.target.value)}
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
            >
              <option value="">Seleccionar período</option>
              {periodos.map((periodo) => (
                <option key={periodo.id} value={periodo.id}>
                  {periodo.fecha_inicio} → {periodo.fecha_fin}
                </option>
              ))}
            </select>
            {selectedPeriodo?.abierto ? (
              <button
                type="button"
                onClick={handleCerrarPeriodo}
                className="rounded-full border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-700"
              >
                Cerrar período
              </button>
            ) : (
              <form onSubmit={handleCreatePeriodo} className="flex flex-wrap gap-2">
                <input
                  type="date"
                  value={periodoForm.fecha_inicio}
                  onChange={(event) => setPeriodoForm((prev) => ({ ...prev, fecha_inicio: event.target.value }))}
                  className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
                  required
                />
                <input
                  type="date"
                  value={periodoForm.fecha_fin}
                  onChange={(event) => setPeriodoForm((prev) => ({ ...prev, fecha_fin: event.target.value }))}
                  className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
                  required
                />
                <button className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">
                  Crear período
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Deuda actual</p>
              <p className="text-lg font-semibold text-slate-900 dark:text-white">
                {selectedEmpleado ? formatCurrency(deudaPorEmpleado.get(selectedEmpleado.id) ?? 0) : '$0'}
              </p>
            </div>
          </div>
          <p className="mt-2 text-sm text-slate-500">
            Basada en consumos + anticipos/vales del período activo.
          </p>
                </div>
              </section>

      {employeeFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-10">
          <section className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-7 shadow-xl dark:border-dark-border dark:bg-dark-card">
            <form onSubmit={handleSaveEmployee} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2 flex items-center gap-4">
              <div className="h-16 w-16 overflow-hidden rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
                {fotoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fotoPreview} alt="Preview" className="h-full w-full object-cover" />
                ) : employeeForm.foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={employeeForm.foto_url} alt="Foto empleado" className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-6 w-6" />
                )}
              </div>
              <label className="flex flex-col gap-1 text-sm text-slate-500">
                Foto de perfil
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFotoSelect}
                  className="text-xs text-slate-500"
                />
              </label>
            </div>
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Nombre"
              value={employeeForm.nombre}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, nombre: event.target.value }))}
              required
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Apellido"
              value={employeeForm.apellido}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, apellido: event.target.value }))}
              required
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="DNI"
              value={employeeForm.dni}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, dni: event.target.value }))}
            />
            <input
              type="date"
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Fecha de nacimiento"
              value={employeeForm.fecha_nacimiento}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, fecha_nacimiento: event.target.value }))}
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Legajo"
              value={employeeForm.legajo}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, legajo: event.target.value }))}
              readOnly
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Lugar de trabajo"
              value={employeeForm.lugar_trabajo}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, lugar_trabajo: event.target.value }))}
            />
            <select
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              value={employeeForm.usuario_id}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, usuario_id: event.target.value }))}
            >
              <option value="">Usuario asociado (opcional)</option>
              {usuarios.map((usuario) => (
                <option key={usuario.id} value={usuario.id}>
                  {(usuario.apellido ? `${usuario.apellido} ${usuario.nombre}` : usuario.nombre) + (usuario.usuario ? ` (${usuario.usuario})` : '')}
                </option>
              ))}
            </select>
            <div className="flex gap-2 md:col-span-2">
              <button className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">
                <Save className="h-4 w-4" />
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEmployeeFormOpen(false)}
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 dark:border-dark-border dark:text-slate-300"
              >
                Cancelar
              </button>
            </div>
            </form>
          </section>
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            className="w-full max-w-md rounded-full border border-slate-200 bg-white px-4 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
            placeholder="Buscar por nombre, DNI o legajo"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <span className="text-xs text-slate-500">Seleccioná un empleado</span>
          </div>

          <div className="mt-4 space-y-3">
            <div className="md:hidden space-y-3">
              {filteredEmpleados.map((empleado) => {
                const nombreSplit = splitNombreApellido(empleado.nombre);
                const apellido = empleado.apellido ?? nombreSplit.apellido;
                const nombre = empleado.nombre;
                const apellidoNombre = `${apellido}, ${nombre}`;
                return (
                  <div
                    key={empleado.id}
                    className={`rounded-2xl border px-4 py-3 transition ${selectedEmpleadoId === empleado.id ? 'border-primary/40 bg-primary/5' : 'border-slate-200 hover:border-primary/20 hover:bg-slate-50'} dark:border-dark-border dark:hover:bg-dark-hover`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedEmpleadoId((prev) => (prev === empleado.id ? null : empleado.id))}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
                        {empleado.foto_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={empleado.foto_url} alt={formatNombreCompleto(empleado)} className="h-full w-full object-cover" />
                        ) : (
                          getInitials(formatNombreCompleto(empleado))
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{apellidoNombre}</p>
                        <p className="text-xs text-slate-500">Legajo {empleado.legajo ?? '-'} · DNI {empleado.dni ?? '-'}</p>
                        <p className="text-xs text-slate-500">Lugar {empleado.lugar_trabajo ?? '-'}</p>
                      </div>
                    </button>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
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
                        className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 inline-flex items-center gap-2"
                      >
                        <Pencil className="h-4 w-4" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEmpleado(empleado.id)}
                        className="rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600 inline-flex items-center gap-2"
                      >
                        <Trash2 className="h-4 w-4" />
                        Eliminar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block">
              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-dark-border">
                <table className="w-full table-fixed text-sm">
                  <colgroup>
                    <col className="w-[56px]" />
                    <col className="w-[120px]" />
                    <col />
                    <col className="w-[140px]" />
                    <col className="w-[160px]" />
                    <col className="w-[220px]" />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:bg-dark-card">
                      <th className="px-4 py-3" />
                      <th className="px-4 py-3 text-left">Legajo</th>
                      <th className="px-4 py-3 text-left">Apellido, Nombre</th>
                      <th className="px-4 py-3 text-left">DNI</th>
                      <th className="px-4 py-3 text-left">Lugar</th>
                      <th className="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmpleados.map((empleado) => {
                      const nombreSplit = splitNombreApellido(empleado.nombre);
                      const apellido = empleado.apellido ?? nombreSplit.apellido;
                      const nombre = empleado.nombre;
                      const apellidoNombre = `${apellido}, ${nombre}`;
                      return (
                        <tr
                          key={empleado.id}
                          className={`border-t ${selectedEmpleadoId === empleado.id ? 'bg-primary/5' : 'bg-white'} dark:border-dark-border dark:bg-dark-card`}
                        >
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedEmpleadoId((prev) => (prev === empleado.id ? null : empleado.id))}
                              className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-xs font-semibold text-slate-600"
                            >
                              {empleado.foto_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={empleado.foto_url} alt={formatNombreCompleto(empleado)} className="h-full w-full object-cover" />
                              ) : (
                                getInitials(formatNombreCompleto(empleado))
                              )}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                            <button
                              type="button"
                              onClick={() => setSelectedEmpleadoId((prev) => (prev === empleado.id ? null : empleado.id))}
                              className="text-left"
                            >
                              {empleado.legajo ?? '-'}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                            <button
                              type="button"
                              onClick={() => setSelectedEmpleadoId((prev) => (prev === empleado.id ? null : empleado.id))}
                              className="text-left"
                            >
                              {apellidoNombre}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                            <button
                              type="button"
                              onClick={() => setSelectedEmpleadoId((prev) => (prev === empleado.id ? null : empleado.id))}
                              className="text-left"
                            >
                              {empleado.dni ?? '-'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                            <button
                              type="button"
                              onClick={() => setSelectedEmpleadoId((prev) => (prev === empleado.id ? null : empleado.id))}
                              className="text-left"
                            >
                              {empleado.lugar_trabajo ?? '-'}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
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
                                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 inline-flex items-center gap-2"
                              >
                                <Pencil className="h-4 w-4" />
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEmpleado(empleado.id)}
                                className="rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600 inline-flex items-center gap-2"
                              >
                                <Trash2 className="h-4 w-4" />
                                Eliminar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {!loading && filteredEmpleados.length === 0 && (
              <p className="text-sm text-slate-500">No hay empleados registrados.</p>
            )}
          </div>
        </div>

        <aside className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-card">
          {selectedEmpleado ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="h-[104px] w-[104px] overflow-hidden rounded-2xl bg-slate-100 text-lg font-semibold text-slate-600 flex items-center justify-center transition-transform duration-200 hover:scale-[1.4] hover:brightness-110">
                    {selectedEmpleado.foto_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={selectedEmpleado.foto_url} alt={formatNombreCompleto(selectedEmpleado)} className="h-full w-full object-cover" />
                    ) : (
                      getInitials(formatNombreCompleto(selectedEmpleado))
                    )}
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{formatNombreCompleto(selectedEmpleado)}</h3>
                    <p className="text-xs text-slate-500">DNI {selectedEmpleado.dni ?? '-'} · Legajo {selectedEmpleado.legajo ?? '-'}</p>
                    <p className="text-xs text-slate-500">Lugar: {selectedEmpleado.lugar_trabajo ?? 'Sin lugar'}</p>
                    <p className="text-xs text-slate-500">
                      Nacimiento: {formatDateDisplay(selectedEmpleado.fecha_nacimiento)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                    setEmployeeForm({
                      id: selectedEmpleado.id,
                      nombre: selectedEmpleado.nombre,
                      apellido: selectedEmpleado.apellido ?? '',
                      dni: selectedEmpleado.dni ?? '',
                      legajo: selectedEmpleado.legajo ?? '',
                      lugar_trabajo: selectedEmpleado.lugar_trabajo ?? '',
                      foto_url: selectedEmpleado.foto_url ?? '',
                      usuario_id: selectedEmpleado.usuario_id ?? '',
                      fecha_nacimiento: selectedEmpleado.fecha_nacimiento ?? '',
                    });
                    setEmployeeFormOpen(true);
                  }}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600"
                  >
                    Editar perfil
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEmpleadoId(null)}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600"
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickAddForEmpleado(selectedEmpleado.id, 'falta_con_cert')}
                  className="rounded-full border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-600 inline-flex items-center gap-2"
                >
                  <BadgeCheck className="h-4 w-4" />
                  Falta c/ cert.
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAddForEmpleado(selectedEmpleado.id, 'falta_sin_cert')}
                  className="rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600 inline-flex items-center gap-2"
                >
                  <AlertTriangle className="h-4 w-4" />
                  Falta s/ cert.
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAddForEmpleado(selectedEmpleado.id, 'vacaciones')}
                  className="rounded-full border border-sky-200 px-4 py-2 text-xs font-semibold text-sky-600 inline-flex items-center gap-2"
                >
                  <Sun className="h-4 w-4" />
                  Vacaciones
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAddForEmpleado(selectedEmpleado.id, 'inhabil')}
                  className="rounded-full border border-purple-200 px-4 py-2 text-xs font-semibold text-purple-600 inline-flex items-center gap-2"
                >
                  <PartyPopper className="h-4 w-4" />
                  Inhábil / feriado
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickConsumo(selectedEmpleado.id)}
                  className="rounded-full border border-amber-200 px-4 py-2 text-xs font-semibold text-amber-700 inline-flex items-center gap-2"
                >
                  <Wallet className="h-4 w-4" />
                  Consumo
                </button>
                <button
                  type="button"
                  onClick={openAdelantoModal}
                  className="rounded-full border border-amber-200 px-4 py-2 text-xs font-semibold text-amber-700 inline-flex items-center gap-2"
                >
                  <Wallet className="h-4 w-4" />
                  Adelanto
                </button>
                <button
                  type="button"
                  onClick={openSueldoModal}
                  className="rounded-full border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-700 inline-flex items-center gap-2"
                >
                  <Wallet className="h-4 w-4" />
                  Sueldo
                </button>
              </div>

              {selectedEmpleado && planillaSeleccionada && (
                <section className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 dark:border-dark-border dark:bg-dark-card">
                  <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Resumen del período</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {([
                      ['Llegadas tarde', planillaSeleccionada.llegadas_tarde],
                      ['Faltas con certificado', planillaSeleccionada.faltas_con_cert],
                      ['Faltas sin certificado', planillaSeleccionada.faltas_sin_cert],
                    ] as const).map(([label, value]) => (
                      <div key={label} className="rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card">
                        <p className="text-xs text-slate-500">{label}</p>
                        <p className="text-lg font-semibold text-slate-900 dark:text-white">{value}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
                  <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Planilla diaria</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={planillaSort}
                      onChange={(event) => setPlanillaSort(event.target.value as 'asc' | 'desc')}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-dark-border dark:bg-dark-card"
                    >
                      <option value="desc">Fecha: reciente primero</option>
                      <option value="asc">Fecha: antigua primero</option>
                    </select>
                    <select
                      value={planillaFilterType}
                      onChange={(event) => setPlanillaFilterType(event.target.value)}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-dark-border dark:bg-dark-card"
                    >
                      <option value="todos">Todos</option>
                      <option value="llegada_tarde">Llegada tarde</option>
                      <option value="falta">Falta</option>
                      <option value="vacaciones">Vacaciones</option>
                      <option value="feriado">Feriado trabajado</option>
                      <option value="inhabil">Día inhábil trabajado</option>
                      <option value="consumo">Consumo</option>
                      <option value="adelanto">Adelanto</option>
                      <option value="sueldo">Sueldo</option>
                    </select>
                    <input
                      type="date"
                      value={planillaFilterDate}
                      onChange={(event) => setPlanillaFilterDate(event.target.value)}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-dark-border dark:bg-dark-card"
                    />
                    {planillaFilterDate && (
                      <button
                        type="button"
                        onClick={() => setPlanillaFilterDate('')}
                        className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600"
                      >
                        Limpiar fecha
                      </button>
                    )}
                  </div>
                  <div className="mt-3 space-y-3">
                    {planillaEntries.length === 0 ? (
                      <p className="text-sm text-slate-500">Sin registros.</p>
                    ) : (
                      planillaEntries.map((item) => (
                        <div key={item.id} className="rounded-xl border border-slate-100 bg-white px-3 py-2 text-sm dark:border-dark-border dark:bg-dark-card">
                          {item.kind === 'planilla' && planillaEditId === item.id ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              <input
                                type="date"
                                value={planillaEditForm.fecha}
                                onChange={(event) => setPlanillaEditForm((prev) => ({ ...prev, fecha: event.target.value }))}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                              />
                              {planillaEditForm.tipo === 'vacaciones' && (
                                <input
                                  type="date"
                                  value={planillaEditForm.fecha_hasta}
                                  onChange={(event) => setPlanillaEditForm((prev) => ({ ...prev, fecha_hasta: event.target.value }))}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                                />
                              )}
                              <select
                                value={planillaEditForm.tipo}
                                onChange={(event) => {
                                  const nextTipo = event.target.value;
                                  const suggested = ['feriado', 'inhabil'].includes(nextTipo)
                                    ? getSuggestedCalendarDate(nextTipo)
                                    : planillaEditForm.fecha;
                                  setPlanillaEditForm((prev) => ({
                                    ...prev,
                                    tipo: nextTipo,
                                    fecha: suggested,
                                  }));
                                }}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                              >
                                {PLANILLA_TIPOS.map((tipo) => (
                                  <option key={tipo.value} value={tipo.value}>
                                    {tipo.label}
                                  </option>
                                ))}
                              </select>
                              {['feriado', 'inhabil'].includes(planillaEditForm.tipo) && (
                                <select
                                  value={planillaEditForm.fecha}
                                  onChange={(event) =>
                                    setPlanillaEditForm((prev) => ({ ...prev, fecha: event.target.value }))
                                  }
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                                >
                                  {(planillaEditForm.tipo === 'inhabil'
                                    ? calendarioOpciones.inhabil
                                    : calendarioOpciones.feriado
                                  ).length === 0 ? (
                                    <option value="">No hay días cargados en el calendario</option>
                                  ) : (
                                    (planillaEditForm.tipo === 'inhabil'
                                      ? calendarioOpciones.inhabil
                                      : calendarioOpciones.feriado
                                    ).map((dia) => (
                                      <option key={dia.fecha} value={dia.fecha}>
                                        {formatDateDisplay(dia.fecha)}
                                        {dia.descripcion ? ` · ${dia.descripcion}` : ''}
                                      </option>
                                    ))
                                  )}
                                </select>
                              )}
                              {['feriado', 'inhabil'].includes(planillaEditForm.tipo) && (
                                <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                                  <input
                                    type="checkbox"
                                    checked={planillaEditForm.trabajado}
                                    onChange={(event) => setPlanillaEditForm((prev) => ({ ...prev, trabajado: event.target.checked }))}
                                    className="h-4 w-4 rounded border-slate-300 text-primary"
                                  />
                                  Día trabajado en {planillaEditForm.tipo === 'inhabil' ? 'inhábil' : 'feriado'}
                                </label>
                              )}
                              <input
                                type="text"
                                value={planillaEditForm.observaciones}
                                onChange={(event) => setPlanillaEditForm((prev) => ({ ...prev, observaciones: event.target.value }))}
                                placeholder="Observaciones"
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card sm:col-span-2"
                              />
                              <div className="flex items-center gap-2 sm:col-span-2">
                                <button
                                  type="button"
                                  onClick={() => handleUpdatePlanillaDia(item.id)}
                                  className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white"
                                >
                                  Guardar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPlanillaEditId(null)}
                                  className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {formatDateDisplay(item.fecha)}
                                  {'fecha_hasta' in item && item.fecha_hasta && ` → ${formatDateDisplay(item.fecha_hasta)}`}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                                    {item.label}
                                  </span>
                                  {'trabajado' in item && item.trabajado && (
                                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">
                                      Trabajado
                                    </span>
                                  )}
                                  {'certificado_url' in item && item.certificado_url && (
                                    <a
                                      href={item.certificado_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-primary underline"
                                    >
                                      Ver certificado
                                    </a>
                                  )}
                                  {'descripcion' in item && item.descripcion && <span>{item.descripcion}</span>}
                                  {'observaciones' in item && item.observaciones && <span>{item.observaciones}</span>}
                                  {'monto' in item && (
                                    <span className="font-semibold text-slate-700">
                                      {formatCurrency(item.monto as number)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {item.kind === 'planilla' && (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleEditPlanillaDia(item.raw)}
                                    className="rounded-full border border-slate-200 p-2 text-slate-500 hover:text-slate-700"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePlanillaDia(item.id)}
                                    className="rounded-full border border-slate-200 p-2 text-rose-500 hover:text-rose-700"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </section>
            </div>
          ) : (
            <div className="flex h-full min-h-[360px] items-center justify-center text-sm text-slate-500">
              Seleccioná un empleado para ver el detalle.
            </div>
          )}
        </aside>
      </section>


      {confirmState.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-10">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-dark-border dark:bg-dark-card">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{confirmState.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{confirmState.message}</p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmState((prev) => ({ ...prev, open: false }))}
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = confirmState.onConfirm;
                  setConfirmState((prev) => ({ ...prev, open: false }));
                  await action();
                }}
                className="rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {quickAction.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-10">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-dark-border dark:bg-dark-card">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {quickAction.mode === 'consumo' ? 'Registrar consumo' : 'Registrar acción'}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {quickAction.mode === 'consumo'
                    ? 'Cargá el consumo del día.'
                    : 'Definí la fecha y detalles de la acción.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleQuickActionSubmit} className="mt-4 grid gap-3 text-sm">
              {quickAction.mode === 'planilla' && (
                <div className="grid gap-3">
                  <div>
                    <label className="text-xs text-slate-500">Tipo</label>
                    <select
                      value={quickAction.tipo}
                      onChange={(event) => {
                        const nextTipo = event.target.value;
                        const suggested = ['feriado', 'inhabil'].includes(nextTipo)
                          ? getSuggestedCalendarDate(nextTipo)
                          : new Date().toISOString().split('T')[0];
                        setQuickAction((prev) => ({
                          ...prev,
                          tipo: nextTipo,
                          fecha: suggested,
                          fecha_hasta: '',
                          trabajado: false,
                          certificadoFile: null,
                        }));
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                    >
                      {PLANILLA_TIPOS.map((tipo) => (
                        <option key={tipo.value} value={tipo.value}>
                          {tipo.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Fecha</label>
                    <input
                      type="date"
                      value={quickAction.fecha}
                      onChange={(event) => setQuickAction((prev) => ({ ...prev, fecha: event.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                    />
                  </div>
                  {['feriado', 'inhabil'].includes(quickAction.tipo) && (
                    <div>
                      <label className="text-xs text-slate-500">Días marcados en el calendario</label>
                      <select
                        value={quickAction.fecha}
                        onChange={(event) => setQuickAction((prev) => ({ ...prev, fecha: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                      >
                        {(
                          quickAction.tipo === 'inhabil'
                            ? calendarioOpciones.inhabil
                            : calendarioOpciones.feriado
                        ).length === 0 ? (
                          <option value="">No hay días cargados en el calendario</option>
                        ) : (
                          (quickAction.tipo === 'inhabil'
                            ? calendarioOpciones.inhabil
                            : calendarioOpciones.feriado
                          ).map((dia) => (
                            <option key={dia.fecha} value={dia.fecha}>
                              {formatDateDisplay(dia.fecha)}
                              {dia.descripcion ? ` · ${dia.descripcion}` : ''}
                            </option>
                          ))
                        )}
                      </select>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Sugerido: {formatDateDisplay(getSuggestedCalendarDate(quickAction.tipo))}
                      </p>
                    </div>
                  )}
                  {quickAction.tipo === 'vacaciones' && (
                    <div>
                      <label className="text-xs text-slate-500">Hasta</label>
                      <input
                        type="date"
                        value={quickAction.fecha_hasta}
                        onChange={(event) => setQuickAction((prev) => ({ ...prev, fecha_hasta: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                      />
                    </div>
                  )}
                  {['feriado', 'inhabil'].includes(quickAction.tipo) && (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={quickAction.trabajado}
                        onChange={(event) => setQuickAction((prev) => ({ ...prev, trabajado: event.target.checked }))}
                        className="h-4 w-4 rounded border-slate-300 text-primary"
                      />
                      Día trabajado en {quickAction.tipo === 'inhabil' ? 'inhábil' : 'feriado'}
                    </label>
                  )}
                  {quickAction.tipo === 'falta_con_cert' && (
                    <div>
                      <label className="text-xs text-slate-500">Certificado (PDF o imagen)</label>
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        onChange={(event) =>
                          setQuickAction((prev) => ({ ...prev, certificadoFile: event.target.files?.[0] ?? null }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-dark-border dark:bg-dark-card"
                      />
                    </div>
                  )}
                  <div>
                    <label className="text-xs text-slate-500">Observaciones</label>
                    <input
                      type="text"
                      value={quickAction.observaciones}
                      onChange={(event) => setQuickAction((prev) => ({ ...prev, observaciones: event.target.value }))}
                      placeholder="Opcional"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                    />
                  </div>
                </div>
              )}

              {quickAction.mode === 'consumo' && (
                <div className="grid gap-3">
                  <div>
                    <label className="text-xs text-slate-500">Fecha</label>
                    <input
                      type="date"
                      value={quickAction.fecha}
                      onChange={(event) => setQuickAction((prev) => ({ ...prev, fecha: event.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Monto</label>
                    <input
                      type="number"
                      step="0.01"
                      value={quickAction.monto}
                      onChange={(event) => setQuickAction((prev) => ({ ...prev, monto: event.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Descripción</label>
                    <input
                      type="text"
                      value={quickAction.descripcion}
                      onChange={(event) => setQuickAction((prev) => ({ ...prev, descripcion: event.target.value }))}
                      placeholder="Opcional"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                    />
                  </div>
                </div>
              )}

              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickAction((prev) => ({ ...prev, open: false }))}
                  className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {payrollModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-10">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-dark-border dark:bg-dark-card">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {payrollModal.mode === 'adelanto' ? 'Registrar adelanto' : 'Registrar sueldo'}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {payrollModal.mode === 'adelanto'
                    ? 'Cargá el adelanto del empleado.'
                    : 'Se descuentan adelantos y consumos del período.'}
                </p>
              </div>
            </div>

            {payrollModal.mode === 'adelanto' ? (
              <form onSubmit={handleAddAdelanto} className="mt-4 grid gap-3 text-sm">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="date"
                    value={adelantoForm.fecha}
                    onChange={(event) => setAdelantoForm((prev) => ({ ...prev, fecha: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Monto"
                    value={adelantoForm.monto}
                    onChange={(event) => setAdelantoForm((prev) => ({ ...prev, monto: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Descripción"
                  value={adelantoForm.descripcion}
                  onChange={(event) => setAdelantoForm((prev) => ({ ...prev, descripcion: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPayrollModal((prev) => ({ ...prev, open: false }))}
                    className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white"
                  >
                    Guardar
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAddSueldo} className="mt-4 grid gap-3 text-sm">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="date"
                    value={sueldoForm.periodo_inicio}
                    onChange={(event) => setSueldoForm((prev) => ({ ...prev, periodo_inicio: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                  <input
                    type="date"
                    value={sueldoForm.periodo_fin}
                    onChange={(event) => setSueldoForm((prev) => ({ ...prev, periodo_fin: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Sueldo base"
                    value={sueldoForm.sueldo_base}
                    onChange={(event) => setSueldoForm((prev) => ({ ...prev, sueldo_base: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Horas extra"
                    value={sueldoForm.horas_extra}
                    onChange={(event) => setSueldoForm((prev) => ({ ...prev, horas_extra: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Bonificaciones"
                    value={sueldoForm.bonificaciones}
                    onChange={(event) => setSueldoForm((prev) => ({ ...prev, bonificaciones: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Descuentos"
                    value={sueldoForm.descuentos}
                    onChange={(event) => setSueldoForm((prev) => ({ ...prev, descuentos: event.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-dark-border dark:bg-dark-card">
                  Se descuentan automáticamente adelantos ({formatCurrency(totalesPeriodo.adelantos)}) y consumos ({formatCurrency(totalesPeriodo.consumos)}).
                </div>
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPayrollModal((prev) => ({ ...prev, open: false }))}
                    className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white"
                  >
                    Guardar pago
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
}
