
'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Users, PlusCircle, Save, Calendar, Wallet } from 'lucide-react';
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

interface PlanillaDia {
  id: string;
  empleado_id: string;
  periodo_id: string;
  fecha: string;
  tipo: string;
  observaciones?: string | null;
}

interface EmpleadoExtra extends Empleado {
  dni?: string | null;
  legajo?: string | null;
  lugar_trabajo?: string | null;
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

export default function EmpleadosPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const supabaseAny = supabase as any;

  const [empleados, setEmpleados] = useState<EmpleadoExtra[]>([]);
  const [search, setSearch] = useState('');
  const [selectedEmpleadoId, setSelectedEmpleadoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [periodos, setPeriodos] = useState<PeriodoLiquidacion[]>([]);
  const [selectedPeriodoId, setSelectedPeriodoId] = useState<string | null>(null);
  const [planillas, setPlanillas] = useState<PlanillaPeriodo[]>([]);
  const [planillaDias, setPlanillaDias] = useState<PlanillaDia[]>([]);
  const [consumos, setConsumos] = useState<MovimientoEmpleado[]>([]);
  const [vales, setVales] = useState<MovimientoEmpleado[]>([]);

  const [employeeFormOpen, setEmployeeFormOpen] = useState(false);
  const [employeeForm, setEmployeeForm] = useState({
    id: '',
    nombre: '',
    dni: '',
    legajo: '',
    lugar_trabajo: '',
  });

  const [periodoForm, setPeriodoForm] = useState({
    fecha_inicio: '',
    fecha_fin: '',
  });

  const [consumoForm, setConsumoForm] = useState({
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

  const [planillaDiaForm, setPlanillaDiaForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    tipo: 'llegada_tarde',
    observaciones: '',
  });
  const selectedEmpleado = useMemo(
    () => empleados.find((empleado) => empleado.id === selectedEmpleadoId) ?? null,
    [empleados, selectedEmpleadoId],
  );

  const selectedPeriodo = useMemo(
    () => periodos.find((periodo) => periodo.id === selectedPeriodoId) ?? null,
    [periodos, selectedPeriodoId],
  );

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
    if (!term) return empleados;
    return empleados.filter((empleado) =>
      [empleado.nombre, empleado.dni, empleado.legajo, empleado.lugar_trabajo]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [empleados, search]);

  const fetchEmpleados = useCallback(async () => {
    const { data, error } = await supabase
      .from('empleados')
      .select('id, nombre, usuario, rol, dni, legajo, lugar_trabajo');

    if (error) {
      showToast('No se pudieron cargar los empleados', 'error');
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
      showToast('No se pudieron cargar los periodos', 'error');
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
      .select('id, empleado_id, periodo_id, fecha, tipo, observaciones')
      .eq('periodo_id', periodoId)
      .order('fecha', { ascending: false });

    if (error) {
      showToast('No se pudieron cargar los registros diarios', 'error');
      return [] as PlanillaDia[];
    }
    return (data as PlanillaDia[]) ?? [];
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
  }, [fetchPlanillas]);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    const load = async () => {
      setLoading(true);
      const [empleadosData, periodosData] = await Promise.all([fetchEmpleados(), fetchPeriodos()]);
      setEmpleados(empleadosData);
      setPeriodos(periodosData);

      const open = periodosData.find((periodo) => periodo.abierto) ?? periodosData[0] ?? null;
      setSelectedPeriodoId(open?.id ?? null);
      if (open?.id) {
        const planillasData = await ensurePlanillas(open.id, empleadosData);
        setPlanillas(planillasData);
        const movimientos = await fetchMovimientos(open.id);
        setConsumos(movimientos.consumos);
        setVales(movimientos.vales);
        const dias = await fetchPlanillaDias(open.id);
        setPlanillaDias(dias);
      }
      setLoading(false);
    };

    void load();
  }, [isAdmin, fetchEmpleados, fetchPeriodos, ensurePlanillas, fetchMovimientos]);

  useEffect(() => {
    const loadPeriodo = async () => {
      if (!selectedPeriodoId) return;
      const planillasData = await ensurePlanillas(selectedPeriodoId, empleados);
      setPlanillas(planillasData);
      const movimientos = await fetchMovimientos(selectedPeriodoId);
      setConsumos(movimientos.consumos);
      setVales(movimientos.vales);
      const dias = await fetchPlanillaDias(selectedPeriodoId);
      setPlanillaDias(dias);
    };
    void loadPeriodo();
  }, [selectedPeriodoId, empleados, ensurePlanillas, fetchMovimientos, fetchPlanillaDias]);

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
    const payload = {
      nombre: employeeForm.nombre,
      dni: employeeForm.dni || null,
      legajo: employeeForm.legajo || null,
      lugar_trabajo: employeeForm.lugar_trabajo || null,
    };

    if (employeeForm.id) {
      const { error } = await supabaseAny
        .from('empleados')
        .update(payload)
        .eq('id', employeeForm.id);
      if (error) {
        showToast('No se pudo actualizar el empleado', 'error');
        return;
      }
      showToast('Empleado actualizado', 'success');
    } else {
      const { error } = await supabaseAny.from('empleados').insert(payload);
      if (error) {
        showToast('No se pudo crear el empleado', 'error');
        return;
      }
      showToast('Empleado creado', 'success');
    }

    setEmployeeForm({ id: '', nombre: '', dni: '', legajo: '', lugar_trabajo: '' });
    setEmployeeFormOpen(false);
    const empleadosData = await fetchEmpleados();
    setEmpleados(empleadosData);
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

  const recalcPlanilla = async (empleadoId: string, periodoId: string) => {
    const dias = planillaDias.filter((item) => item.empleado_id === empleadoId && item.periodo_id === periodoId);
    const counts = dias.reduce(
      (acc, item) => {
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
            acc.vacaciones += 1;
            break;
          case 'feriado':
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
    await recalcPlanilla(selectedEmpleadoId, selectedPeriodoId);
    setPlanillaDiaForm({ fecha: new Date().toISOString().split('T')[0], tipo: 'llegada_tarde', observaciones: '' });
  };

  const planillaSeleccionada = planillas.find(
    (planilla) => planilla.empleado_id === selectedEmpleadoId && planilla.periodo_id === selectedPeriodoId,
  );

  const planillaDiasEmpleado = planillaDias.filter(
    (item) => item.empleado_id === selectedEmpleadoId && item.periodo_id === selectedPeriodoId,
  );
  return (
    <div className="max-w-screen-2xl mx-auto space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Users className="w-10 h-10 text-primary dark:text-dark-accent" />
          <div>
            <h1 className="text-4xl font-bold text-slate-900 dark:text-white">Empleados</h1>
            <p className="text-slate-500 dark:text-slate-300">
              Gestión de personal, deuda, asistencias y liquidaciones.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setEmployeeForm({ id: '', nombre: '', dni: '', legajo: '', lugar_trabajo: '' });
            setEmployeeFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusCircle className="h-4 w-4" />
          Nuevo empleado
        </button>
      </header>

      {employeeFormOpen && (
        <section className="card dark:border-dark-border dark:bg-dark-card">
          <form onSubmit={handleSaveEmployee} className="grid gap-4 md:grid-cols-2">
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Nombre y apellido"
              value={employeeForm.nombre}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, nombre: event.target.value }))}
              required
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="DNI"
              value={employeeForm.dni}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, dni: event.target.value }))}
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Legajo"
              value={employeeForm.legajo}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, legajo: event.target.value }))}
            />
            <input
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-card"
              placeholder="Lugar de trabajo"
              value={employeeForm.lugar_trabajo}
              onChange={(event) => setEmployeeForm((prev) => ({ ...prev, lugar_trabajo: event.target.value }))}
            />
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
      )}

      <section className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              className="w-full max-w-md rounded-full border border-slate-200 bg-white px-4 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
              placeholder="Buscar por nombre, DNI o legajo"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-300">
              <Wallet className="h-4 w-4" />
              <span>Deuda actual en período abierto</span>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-dark-border">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-[0.2em] text-slate-500 dark:bg-dark-hover dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Empleado</th>
                  <th className="px-4 py-3">DNI</th>
                  <th className="px-4 py-3">Legajo</th>
                  <th className="px-4 py-3">Lugar</th>
                  <th className="px-4 py-3 text-right">Deuda</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmpleados.map((empleado) => (
                  <tr
                    key={empleado.id}
                    onClick={() => setSelectedEmpleadoId(empleado.id)}
                    className={`cursor-pointer border-t border-slate-100 dark:border-dark-border ${selectedEmpleadoId === empleado.id ? 'bg-primary/5' : ''}`}
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {empleado.nombre}
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-300">{empleado.dni ?? '-'}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-300">{empleado.legajo ?? '-'}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-300">{empleado.lugar_trabajo ?? '-'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(deudaPorEmpleado.get(empleado.id) ?? 0)}
                    </td>
                  </tr>
                ))}
                {!loading && filteredEmpleados.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500 dark:text-slate-300">
                      No hay empleados registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <section className="card dark:border-dark-border dark:bg-dark-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Períodos</p>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Liquidación</h3>
              </div>
              {selectedPeriodo?.abierto && (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Abierto
                </span>
              )}
            </div>
            <div className="mt-3 space-y-2">
              <select
                value={selectedPeriodoId ?? ''}
                onChange={(event) => setSelectedPeriodoId(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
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
                  className="w-full rounded-full border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-700"
                >
                  Cerrar período
                </button>
              ) : (
                <form onSubmit={handleCreatePeriodo} className="grid gap-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="date"
                      value={periodoForm.fecha_inicio}
                      onChange={(event) => setPeriodoForm((prev) => ({ ...prev, fecha_inicio: event.target.value }))}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
                      required
                    />
                    <input
                      type="date"
                      value={periodoForm.fecha_fin}
                      onChange={(event) => setPeriodoForm((prev) => ({ ...prev, fecha_fin: event.target.value }))}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-dark-border dark:bg-dark-card"
                      required
                    />
                  </div>
                  <button className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">
                    Crear período
                  </button>
                </form>
              )}
            </div>
          </section>

          {selectedEmpleado && selectedPeriodo ? (
            <section className="card dark:border-dark-border dark:bg-dark-card">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Detalle</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-300">{selectedEmpleado.nombre}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEmployeeForm({
                      id: selectedEmpleado.id,
                      nombre: selectedEmpleado.nombre,
                      dni: selectedEmpleado.dni ?? '',
                      legajo: selectedEmpleado.legajo ?? '',
                      lugar_trabajo: selectedEmpleado.lugar_trabajo ?? '',
                    });
                    setEmployeeFormOpen(true);
                  }}
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 dark:border-dark-border dark:text-slate-300"
                >
                  Editar empleado
                </button>
              </div>

              <div className="grid gap-2 text-sm text-slate-500 dark:text-slate-300">
                <p><strong className="text-slate-900 dark:text-white">DNI:</strong> {selectedEmpleado.dni ?? '-'}</p>
                <p><strong className="text-slate-900 dark:text-white">Legajo:</strong> {selectedEmpleado.legajo ?? '-'}</p>
                <p><strong className="text-slate-900 dark:text-white">Lugar:</strong> {selectedEmpleado.lugar_trabajo ?? '-'}</p>
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  Deuda actual: {formatCurrency(deudaPorEmpleado.get(selectedEmpleado.id) ?? 0)}
                </p>
              </div>

              <div className="mt-4 space-y-4">
                <form onSubmit={handleAddConsumo} className="grid gap-2 text-sm">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Consumos del mes</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="date"
                      value={consumoForm.fecha}
                      onChange={(event) => setConsumoForm((prev) => ({ ...prev, fecha: event.target.value }))}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Monto"
                      value={consumoForm.monto}
                      onChange={(event) => setConsumoForm((prev) => ({ ...prev, monto: event.target.value }))}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Descripción"
                    value={consumoForm.descripcion}
                    onChange={(event) => setConsumoForm((prev) => ({ ...prev, descripcion: event.target.value }))}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                  <button className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">
                    Agregar consumo
                  </button>
                </form>

                <form onSubmit={handleAddVale} className="grid gap-2 text-sm">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Anticipos / Vales</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="date"
                      value={valeForm.fecha}
                      onChange={(event) => setValeForm((prev) => ({ ...prev, fecha: event.target.value }))}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Monto"
                      value={valeForm.monto}
                      onChange={(event) => setValeForm((prev) => ({ ...prev, monto: event.target.value }))}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                      required
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Descripción"
                    value={valeForm.descripcion}
                    onChange={(event) => setValeForm((prev) => ({ ...prev, descripcion: event.target.value }))}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  />
                  <select
                    value={valeForm.tipo}
                    onChange={(event) => setValeForm((prev) => ({ ...prev, tipo: event.target.value }))}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                  >
                    <option>Anticipo</option>
                    <option>Vale</option>
                  </select>
                  <button className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white">
                    Agregar vale
                  </button>
                </form>

                {planillaSeleccionada && (
                  <div className="mt-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Planilla del período</p>
                    <div className="grid gap-2 sm:grid-cols-2 text-sm">
                      {([
                        ['Llegadas tarde', 'llegadas_tarde'],
                        ['Faltas con certificado', 'faltas_con_cert'],
                        ['Faltas sin certificado', 'faltas_sin_cert'],
                        ['Vacaciones', 'vacaciones'],
                        ['Feriados', 'feriados'],
                        ['Anticipos / Vales', 'anticipos_vales'],
                      ] as const).map(([label, field]) => (
                        <div key={field} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card">
                          <span className="text-xs text-slate-500">{label}</span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {planillaSeleccionada[field] ?? 0}
                          </span>
                        </div>
                      ))}
                      <div className="sm:col-span-2">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Registrar día</p>
                        <form onSubmit={handleAddPlanillaDia} className="mt-2 grid gap-2 sm:grid-cols-2">
                          <input
                            type="date"
                            value={planillaDiaForm.fecha}
                            onChange={(event) => setPlanillaDiaForm((prev) => ({ ...prev, fecha: event.target.value }))}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                            required
                            disabled={planillaSeleccionada.bloqueado || !selectedPeriodo?.abierto}
                          />
                          <select
                            value={planillaDiaForm.tipo}
                            onChange={(event) => setPlanillaDiaForm((prev) => ({ ...prev, tipo: event.target.value }))}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                            disabled={planillaSeleccionada.bloqueado || !selectedPeriodo?.abierto}
                          >
                            <option value="llegada_tarde">Llegada tarde</option>
                            <option value="falta_con_cert">Falta con certificado</option>
                            <option value="falta_sin_cert">Falta sin certificado</option>
                            <option value="vacaciones">Vacaciones</option>
                            <option value="feriado">Feriado</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Observaciones"
                            value={planillaDiaForm.observaciones}
                            onChange={(event) => setPlanillaDiaForm((prev) => ({ ...prev, observaciones: event.target.value }))}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card sm:col-span-2"
                            disabled={planillaSeleccionada.bloqueado || !selectedPeriodo?.abierto}
                          />
                          <button
                            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white sm:col-span-2"
                            disabled={planillaSeleccionada.bloqueado || !selectedPeriodo?.abierto}
                          >
                            Registrar día
                          </button>
                        </form>
                      </div>
                    </div>
                    <div className="mt-3 space-y-2 text-xs text-slate-500 dark:text-slate-300">
                      {planillaDiasEmpleado.length === 0 ? (
                        <p>Sin registros diarios.</p>
                      ) : (
                        planillaDiasEmpleado.map((item) => (
                          <div key={item.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-dark-border">
                            <div>
                              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                {item.fecha} · {item.tipo.replace(/_/g, ' ')}
                              </p>
                              {item.observaciones && <p className="text-xs text-slate-500">{item.observaciones}</p>}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    {planillaSeleccionada.bloqueado && (
                      <p className="mt-2 text-xs text-amber-600">Período cerrado - solo lectura.</p>
                    )}
                  </div>
                )}
              </div>
            </section>
          ) : (
            <section className="card dark:border-dark-border dark:bg-dark-card">
              <p className="text-sm text-slate-500 dark:text-slate-300">
                Seleccioná un empleado para ver su detalle y planilla.
              </p>
            </section>
          )}
        </div>
      </section>

      <section className="card dark:border-dark-border dark:bg-dark-card">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Movimientos del período</h3>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Consumos</p>
            <div className="mt-2 space-y-2">
              {consumos.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm dark:border-dark-border">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {empleados.find((e) => e.id === item.empleado_id)?.nombre ?? 'Empleado'}
                    </p>
                    <p className="text-xs text-slate-500">{item.fecha} · {item.descripcion ?? 'Consumo'}</p>
                  </div>
                  <span className="font-semibold">{formatCurrency(item.monto)}</span>
                </div>
              ))}
              {consumos.length === 0 && (
                <p className="text-sm text-slate-500">Sin consumos.</p>
              )}
            </div>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Vales / Anticipos</p>
            <div className="mt-2 space-y-2">
              {vales.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm dark:border-dark-border">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {empleados.find((e) => e.id === item.empleado_id)?.nombre ?? 'Empleado'}
                    </p>
                    <p className="text-xs text-slate-500">{item.fecha} · {item.tipo ?? 'Vale'}</p>
                  </div>
                  <span className="font-semibold">{formatCurrency(item.monto)}</span>
                </div>
              ))}
              {vales.length === 0 && (
                <p className="text-sm text-slate-500">Sin vales.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      <ToastContainer />
    </div>
  );
}
