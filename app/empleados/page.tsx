'use client';

import { useEffect, useMemo, useState, useCallback, FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import type { Empleado, Pedido } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, formatNumber } from '@/lib/format';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';
import { useToast } from '@/hooks/useToast';
import { Users, TrendingUp, CheckCircle, Clock, DollarSign, Activity } from 'lucide-react';

interface EmpleadoStats {
  id: string;
  nombre: string;
  pedidosAsignados: number;
  pedidosEntregados: number;
  pedidosPendientes: number;
  ventasTotales: number;
}

export default function EmpleadosPage() {
  const { isAdmin } = useAuth();
  const { showToast, ToastContainer } = useToast();

  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(true);
  const [loadingEmpleados, setLoadingEmpleados] = useState(true);
  const [reventaPedidos, setReventaPedidos] = useState<any[]>([]);
  const [loadingReventa, setLoadingReventa] = useState(true);
  const [asistencias, setAsistencias] = useState<any[]>([]);
  const [adelantos, setAdelantos] = useState<any[]>([]);
  const [sueldos, setSueldos] = useState<any[]>([]);
  const [aguinaldos, setAguinaldos] = useState<any[]>([]);
  const [loadingAsistencias, setLoadingAsistencias] = useState(true);
  const [loadingAdelantos, setLoadingAdelantos] = useState(true);
  const [loadingSueldos, setLoadingSueldos] = useState(true);
  const [loadingAguinaldos, setLoadingAguinaldos] = useState(true);

  const [asistenciaForm, setAsistenciaForm] = useState({
    empleadoId: '',
    fecha: new Date().toISOString().split('T')[0],
    estado: 'Presente',
    horas: '',
    observaciones: '',
  });
  const [adelantoForm, setAdelantoForm] = useState({
    empleadoId: '',
    fecha: new Date().toISOString().split('T')[0],
    monto: '',
    motivo: '',
  });
  const [sueldoForm, setSueldoForm] = useState({
    empleadoId: '',
    periodoInicio: new Date().toISOString().split('T')[0],
    periodoFin: new Date().toISOString().split('T')[0],
    sueldoBase: '',
    horasExtra: '',
    bonificaciones: '',
    descuentos: '',
    notas: '',
    pagado: false,
  });
  const [aguinaldoForm, setAguinaldoForm] = useState({
    empleadoId: '',
    anio: new Date().getFullYear().toString(),
    semestre: '1',
    monto: '',
    notas: '',
    pagado: false,
  });

  const fetchPedidos = useCallback(async () => {
    try {
      setLoadingPedidos(true);
      const { data, error } = await supabase
        .from('pedidos')
        .select(
          '*, cliente:clientes(apellido_nombre), empleado_toma_pedido:empleados!empleado_toma_pedido_id(id, nombre, usuario), empleado_entrega_pedido:empleados!empleado_entrega_pedido_id(id, nombre, usuario)',
        )
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching pedidos por empleado:', error);
        showToast('No se pudieron cargar los pedidos', 'error');
        return;
      }

      setPedidos((data as Pedido[]) || []);
    } finally {
      setLoadingPedidos(false);
    }
  }, [showToast]);

  const fetchEmpleados = useCallback(async () => {
    try {
      setLoadingEmpleados(true);
      const { data, error } = await supabase
        .from('empleados')
        .select('*')
        .order('nombre', { ascending: true });

      if (error) {
        console.error('Error fetching empleados:', error);
        showToast('No se pudieron cargar los empleados', 'error');
        return;
      }

      setEmpleados((data as Empleado[]) || []);
    } finally {
      setLoadingEmpleados(false);
    }
  }, [showToast]);

  const fetchReventa = useCallback(async () => {
    try {
      setLoadingReventa(true);
      const { data, error } = await supabase
        .from('reventa_pedidos_dia')
        .select(
          'id, pedido_reventa, fecha_entrega, cadete_id, monto_pagado, created_at, cliente:reventa_clientes(nombre)',
        )
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching reventa para actividad:', error);
        showToast('No se pudieron cargar los pedidos de reventa', 'error');
        return;
      }

      setReventaPedidos((data as any[]) || []);
    } finally {
      setLoadingReventa(false);
    }
  }, [showToast]);

  const fetchAsistencias = useCallback(async () => {
    try {
      setLoadingAsistencias(true);
      const { data, error } = await supabase
        .from('empleados_asistencias')
        .select('id, fecha, estado, horas, observaciones, empleado:empleados(nombre)')
        .order('fecha', { ascending: false })
        .limit(8);

      if (error) {
        console.error('Error fetching asistencias:', error);
        showToast('No se pudieron cargar las asistencias', 'error');
        return;
      }

      setAsistencias((data as any[]) || []);
    } finally {
      setLoadingAsistencias(false);
    }
  }, [showToast]);

  const fetchAdelantos = useCallback(async () => {
    try {
      setLoadingAdelantos(true);
      const { data, error } = await supabase
        .from('empleados_adelantos')
        .select('id, fecha, monto, motivo, empleado:empleados(nombre)')
        .order('fecha', { ascending: false })
        .limit(8);

      if (error) {
        console.error('Error fetching adelantos:', error);
        showToast('No se pudieron cargar los adelantos', 'error');
        return;
      }

      setAdelantos((data as any[]) || []);
    } finally {
      setLoadingAdelantos(false);
    }
  }, [showToast]);

  const fetchSueldos = useCallback(async () => {
    try {
      setLoadingSueldos(true);
      const { data, error } = await supabase
        .from('empleados_sueldos')
        .select('id, periodo_inicio, periodo_fin, sueldo_base, horas_extra, bonificaciones, descuentos, total, pagado_at, empleado:empleados(nombre)')
        .order('created_at', { ascending: false })
        .limit(8);

      if (error) {
        console.error('Error fetching sueldos:', error);
        showToast('No se pudieron cargar los sueldos', 'error');
        return;
      }

      setSueldos((data as any[]) || []);
    } finally {
      setLoadingSueldos(false);
    }
  }, [showToast]);

  const fetchAguinaldos = useCallback(async () => {
    try {
      setLoadingAguinaldos(true);
      const { data, error } = await supabase
        .from('empleados_aguinaldos')
        .select('id, anio, semestre, monto, pagado_at, empleado:empleados(nombre)')
        .order('created_at', { ascending: false })
        .limit(8);

      if (error) {
        console.error('Error fetching aguinaldos:', error);
        showToast('No se pudieron cargar los aguinaldos', 'error');
        return;
      }

      setAguinaldos((data as any[]) || []);
    } finally {
      setLoadingAguinaldos(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!isAdmin) {
      setLoadingPedidos(false);
      setLoadingEmpleados(false);
      return;
    }

    void Promise.all([
      fetchPedidos(),
      fetchEmpleados(),
      fetchReventa(),
      fetchAsistencias(),
      fetchAdelantos(),
      fetchSueldos(),
      fetchAguinaldos(),
    ]);
  }, [
    isAdmin,
    fetchEmpleados,
    fetchPedidos,
    fetchReventa,
    fetchAsistencias,
    fetchAdelantos,
    fetchSueldos,
    fetchAguinaldos,
  ]);

  const stats = useMemo<EmpleadoStats[]>(() => {
    const statsMap = new Map<string, EmpleadoStats>();

    empleados.forEach((empleado) => {
      statsMap.set(empleado.id, {
        id: empleado.id,
        nombre: empleado.nombre,
        pedidosAsignados: 0,
        pedidosEntregados: 0,
        pedidosPendientes: 0,
        ventasTotales: 0,
      });
    });

    const unassignedKey = 'sin-asignar';

    pedidos.forEach((pedido) => {
      const empleadoId = pedido.empleado_toma_pedido_id ?? pedido.empleado_toma_pedido?.id ?? null;
      const key = empleadoId ?? unassignedKey;

      if (!statsMap.has(key)) {
        statsMap.set(key, {
          id: key,
          nombre:
            key === unassignedKey
              ? 'Sin asignar'
              : pedido.empleado_toma_pedido?.nombre ?? 'Empleado desconocido',
          pedidosAsignados: 0,
          pedidosEntregados: 0,
          pedidosPendientes: 0,
          ventasTotales: 0,
        });
      }

      const registro = statsMap.get(key)!;
      registro.pedidosAsignados += 1;
      registro.ventasTotales += Math.round(Number(pedido.precio_total ?? 0));

      if (pedido.estado_pedido === 'Entregado') {
        registro.pedidosEntregados += 1;
      } else {
        registro.pedidosPendientes += 1;
      }
    });

    return Array.from(statsMap.entries())
      .filter(([key, value]) => key !== unassignedKey || value.pedidosAsignados > 0)
      .map(([, value]) => value)
      .sort((a, b) => b.ventasTotales - a.ventasTotales);
  }, [empleados, pedidos]);

  const totalEmpleadosActivos = stats.filter((item) => item.id !== 'sin-asignar').length;
  const totalPedidosEntregados = stats.reduce((sum, item) => sum + item.pedidosEntregados, 0);
  const totalPedidosPendientes = stats.reduce((sum, item) => sum + item.pedidosPendientes, 0);
  const totalVentas = stats.reduce((sum, item) => sum + item.ventasTotales, 0);
  const employeeOptions = useMemo(() => empleados.map((empleado) => ({
    id: empleado.id,
    nombre: empleado.nombre,
  })), [empleados]);

  const actividadReciente = useMemo(() => {
    const pedidosActividad = pedidos.map((pedido) => {
      const fechaEntrega = pedido.fecha_retiro
        ? pedido.hora_retiro
          ? new Date(`${pedido.fecha_retiro}T${pedido.hora_retiro}`).toLocaleString('es-AR')
          : new Date(pedido.fecha_retiro).toLocaleDateString('es-AR')
        : 'Sin fecha';
      const sortKey = pedido.created_at ? new Date(pedido.created_at).getTime() : 0;
      return {
        id: pedido.id,
        cliente: pedido.cliente?.apellido_nombre ?? 'Cliente',
        codigo: formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4)),
        fechaEntrega,
        tipoEntrega: pedido.en_salon ? 'Local' : 'Cadete',
        total: Number(pedido.precio_total ?? 0),
        sortKey,
      };
    });

    const reventaActividad = reventaPedidos.map((pedido) => {
      const fechaEntrega = pedido.fecha_entrega
        ? new Date(pedido.fecha_entrega).toLocaleDateString('es-AR')
        : 'Sin fecha';
      const sortKey = pedido.created_at ? new Date(pedido.created_at).getTime() : 0;
      return {
        id: `reventa-${pedido.id}`,
        cliente: pedido.cliente?.nombre ?? 'Cliente',
        codigo: pedido.pedido_reventa ? `R${pedido.pedido_reventa}` : pedido.id.slice(0, 6).toUpperCase(),
        fechaEntrega,
        tipoEntrega: pedido.cadete_id ? 'Cadete' : 'Local',
        total: Number(pedido.monto_pagado ?? 0),
        sortKey,
      };
    });

    return [...pedidosActividad, ...reventaActividad]
      .sort((a, b) => b.sortKey - a.sortKey)
      .slice(0, 8);
  }, [pedidos, reventaPedidos]);

  const toNumber = (value: string) => Number.parseFloat(value.replace(',', '.')) || 0;

  const handleCrearAsistencia = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!asistenciaForm.empleadoId) return;
    const payload = {
      empleado_id: asistenciaForm.empleadoId,
      fecha: asistenciaForm.fecha,
      estado: asistenciaForm.estado,
      horas: asistenciaForm.horas ? toNumber(asistenciaForm.horas) : null,
      observaciones: asistenciaForm.observaciones || null,
    };
    const { error } = await supabase.from('empleados_asistencias').insert([payload] as any);
    if (error) {
      showToast('No se pudo guardar la asistencia', 'error');
      return;
    }
    setAsistenciaForm((prev) => ({ ...prev, horas: '', observaciones: '' }));
    fetchAsistencias();
  };

  const handleCrearAdelanto = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!adelantoForm.empleadoId) return;
    const payload = {
      empleado_id: adelantoForm.empleadoId,
      fecha: adelantoForm.fecha,
      monto: toNumber(adelantoForm.monto),
      motivo: adelantoForm.motivo || null,
    };
    const { error } = await supabase.from('empleados_adelantos').insert([payload] as any);
    if (error) {
      showToast('No se pudo guardar el adelanto', 'error');
      return;
    }
    setAdelantoForm((prev) => ({ ...prev, monto: '', motivo: '' }));
    fetchAdelantos();
  };

  const handleCrearSueldo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sueldoForm.empleadoId) return;
    const sueldoBase = toNumber(sueldoForm.sueldoBase);
    const horasExtra = toNumber(sueldoForm.horasExtra);
    const bonificaciones = toNumber(sueldoForm.bonificaciones);
    const descuentos = toNumber(sueldoForm.descuentos);
    const total = sueldoBase + horasExtra + bonificaciones - descuentos;
    const payload = {
      empleado_id: sueldoForm.empleadoId,
      periodo_inicio: sueldoForm.periodoInicio,
      periodo_fin: sueldoForm.periodoFin,
      sueldo_base: sueldoBase,
      horas_extra: horasExtra,
      bonificaciones,
      descuentos,
      total,
      pagado_at: sueldoForm.pagado ? new Date().toISOString() : null,
      notas: sueldoForm.notas || null,
    };
    const { error } = await supabase.from('empleados_sueldos').insert([payload] as any);
    if (error) {
      showToast('No se pudo guardar el sueldo', 'error');
      return;
    }
    setSueldoForm((prev) => ({
      ...prev,
      sueldoBase: '',
      horasExtra: '',
      bonificaciones: '',
      descuentos: '',
      notas: '',
      pagado: false,
    }));
    fetchSueldos();
  };

  const handleCrearAguinaldo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!aguinaldoForm.empleadoId) return;
    const payload = {
      empleado_id: aguinaldoForm.empleadoId,
      anio: Number(aguinaldoForm.anio),
      semestre: Number(aguinaldoForm.semestre),
      monto: toNumber(aguinaldoForm.monto),
      pagado_at: aguinaldoForm.pagado ? new Date().toISOString() : null,
      notas: aguinaldoForm.notas || null,
    };
    const { error } = await supabase.from('empleados_aguinaldos').insert([payload] as any);
    if (error) {
      showToast('No se pudo guardar el aguinaldo', 'error');
      return;
    }
    setAguinaldoForm((prev) => ({ ...prev, monto: '', notas: '', pagado: false }));
    fetchAguinaldos();
  };

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="card text-center animate-fade-in">
          <Users className="w-12 h-12 mx-auto text-primary mb-4" />
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
            Sección exclusiva para administradores
          </h1>
          <p className="text-slate-900 dark:text-slate-300">
            No tenés permisos para acceder al análisis de empleados.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-screen-2xl mx-auto space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Users className="w-10 h-10 text-primary dark:text-dark-accent" />
          <div>
            <h1 className="text-4xl font-bold text-slate-900 dark:text-white">Empleados</h1>
            <p className="text-slate-900 dark:text-slate-300">
              Análisis de la actividad y desempeño del equipo.
            </p>
          </div>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-primary/10 p-3 text-primary dark:bg-primary/20 dark:text-primary/90">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Activos
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatNumber(totalEmpleadosActivos)}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-emerald-100 p-3 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
            <CheckCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Entregados
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatNumber(totalPedidosEntregados)}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-amber-100 p-3 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Pendientes
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatNumber(totalPedidosPendientes)}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 dark:border-dark-border dark:bg-dark-card">
          <div className="rounded-xl bg-primary/10 p-3 text-primary dark:bg-primary/20 dark:text-primary/90">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Ventas
            </p>
            <p className="text-2xl font-semibold text-slate-900 dark:text-white">
              {formatCurrency(totalVentas)}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <div className="card dark:border-dark-border dark:bg-dark-card">
          <div className="mb-4 flex items-center gap-3">
            <TrendingUp className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                Ranking por ventas
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-300">
                Total asignado por empleado.
              </p>
            </div>
          </div>
          {loadingEmpleados || loadingPedidos ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">Cargando métricas...</p>
          ) : stats.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">
              Todavía no hay pedidos asociados a empleados.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-dark-border">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-[0.2em] text-slate-500 dark:bg-dark-hover dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Empleado</th>
                    <th className="px-4 py-3">Pedidos</th>
                    <th className="px-4 py-3">Entregados</th>
                    <th className="px-4 py-3">Pendientes</th>
                    <th className="px-4 py-3 text-right">Ventas</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((empleado) => (
                    <tr key={empleado.id} className="border-t border-slate-100 dark:border-dark-border">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {empleado.nombre}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {empleado.pedidosAsignados}
                      </td>
                      <td className="px-4 py-3 text-emerald-600 dark:text-emerald-300">
                        {empleado.pedidosEntregados}
                      </td>
                      <td className="px-4 py-3 text-amber-600 dark:text-amber-300">
                        {empleado.pedidosPendientes}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(empleado.ventasTotales)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="card dark:border-dark-border dark:bg-dark-card">
          <div className="mb-4 flex items-center gap-3">
            <Activity className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                Actividad reciente
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-300">
                Últimos pedidos registrados.
              </p>
            </div>
          </div>
          {loadingPedidos || loadingReventa ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">Cargando actividad...</p>
          ) : actividadReciente.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-300">Sin actividad reciente.</p>
          ) : (
            <div className="space-y-3">
              {actividadReciente.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-3 dark:border-dark-border dark:bg-dark-hover/40"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.cliente}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pedido {item.codigo}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(item.total)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Entrega: {item.fechaEntrega}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                      {item.tipoEntrega}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </section>

      <section className="card dark:border-dark-border dark:bg-dark-card">
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Gestión de empleados</h2>
          <p className="text-sm text-slate-500 dark:text-slate-300">
            Asistencia, sueldos, aguinaldos y adelantos del equipo.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 p-4 dark:border-dark-border dark:bg-dark-hover/40">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Asistencia</h3>
            <form onSubmit={handleCrearAsistencia} className="mt-3 grid gap-3 text-sm">
              <select
                value={asistenciaForm.empleadoId}
                onChange={(event) => setAsistenciaForm((prev) => ({ ...prev, empleadoId: event.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 dark:border-dark-border dark:bg-dark-card dark:text-white"
              >
                <option value="">Seleccionar empleado</option>
                {employeeOptions.map((empleado) => (
                  <option key={empleado.id} value={empleado.id}>
                    {empleado.nombre}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="date"
                  value={asistenciaForm.fecha}
                  onChange={(event) => setAsistenciaForm((prev) => ({ ...prev, fecha: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
                <select
                  value={asistenciaForm.estado}
                  onChange={(event) => setAsistenciaForm((prev) => ({ ...prev, estado: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                >
                  <option>Presente</option>
                  <option>Ausente</option>
                  <option>Tarde</option>
                  <option>Licencia</option>
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="number"
                  step="0.25"
                  placeholder="Horas"
                  value={asistenciaForm.horas}
                  onChange={(event) => setAsistenciaForm((prev) => ({ ...prev, horas: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
                <input
                  type="text"
                  placeholder="Observaciones"
                  value={asistenciaForm.observaciones}
                  onChange={(event) => setAsistenciaForm((prev) => ({ ...prev, observaciones: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
              >
                Registrar asistencia
              </button>
            </form>

            <div className="mt-4 space-y-2 text-xs text-slate-500 dark:text-slate-300">
              {loadingAsistencias ? (
                <p>Cargando asistencias...</p>
              ) : asistencias.length === 0 ? (
                <p>Sin registros recientes.</p>
              ) : (
                asistencias.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-dark-border">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.empleado?.nombre ?? 'Empleado'}
                      </p>
                      <p>{item.fecha} · {item.estado}</p>
                    </div>
                    <span>{item.horas ? `${item.horas} h` : '-'}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 p-4 dark:border-dark-border dark:bg-dark-hover/40">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Adelantos</h3>
            <form onSubmit={handleCrearAdelanto} className="mt-3 grid gap-3 text-sm">
              <select
                value={adelantoForm.empleadoId}
                onChange={(event) => setAdelantoForm((prev) => ({ ...prev, empleadoId: event.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 dark:border-dark-border dark:bg-dark-card dark:text-white"
              >
                <option value="">Seleccionar empleado</option>
                {employeeOptions.map((empleado) => (
                  <option key={empleado.id} value={empleado.id}>
                    {empleado.nombre}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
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
                placeholder="Motivo"
                value={adelantoForm.motivo}
                onChange={(event) => setAdelantoForm((prev) => ({ ...prev, motivo: event.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
              />
              <button
                type="submit"
                className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
              >
                Registrar adelanto
              </button>
            </form>

            <div className="mt-4 space-y-2 text-xs text-slate-500 dark:text-slate-300">
              {loadingAdelantos ? (
                <p>Cargando adelantos...</p>
              ) : adelantos.length === 0 ? (
                <p>Sin registros recientes.</p>
              ) : (
                adelantos.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-dark-border">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.empleado?.nombre ?? 'Empleado'}
                      </p>
                      <p>{item.fecha} · {item.motivo ?? 'Adelanto'}</p>
                    </div>
                    <span>{formatCurrency(Number(item.monto ?? 0))}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 p-4 dark:border-dark-border dark:bg-dark-hover/40">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Sueldos</h3>
            <form onSubmit={handleCrearSueldo} className="mt-3 grid gap-3 text-sm">
              <select
                value={sueldoForm.empleadoId}
                onChange={(event) => setSueldoForm((prev) => ({ ...prev, empleadoId: event.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 dark:border-dark-border dark:bg-dark-card dark:text-white"
              >
                <option value="">Seleccionar empleado</option>
                {employeeOptions.map((empleado) => (
                  <option key={empleado.id} value={empleado.id}>
                    {empleado.nombre}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="date"
                  value={sueldoForm.periodoInicio}
                  onChange={(event) => setSueldoForm((prev) => ({ ...prev, periodoInicio: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
                <input
                  type="date"
                  value={sueldoForm.periodoFin}
                  onChange={(event) => setSueldoForm((prev) => ({ ...prev, periodoFin: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Sueldo base"
                  value={sueldoForm.sueldoBase}
                  onChange={(event) => setSueldoForm((prev) => ({ ...prev, sueldoBase: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="Horas extra"
                  value={sueldoForm.horasExtra}
                  onChange={(event) => setSueldoForm((prev) => ({ ...prev, horasExtra: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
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
              <input
                type="text"
                placeholder="Notas"
                value={sueldoForm.notas}
                onChange={(event) => setSueldoForm((prev) => ({ ...prev, notas: event.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={sueldoForm.pagado}
                  onChange={(event) => setSueldoForm((prev) => ({ ...prev, pagado: event.target.checked }))}
                />
                Marcar como pagado
              </label>
              <button
                type="submit"
                className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
              >
                Registrar sueldo
              </button>
            </form>

            <div className="mt-4 space-y-2 text-xs text-slate-500 dark:text-slate-300">
              {loadingSueldos ? (
                <p>Cargando sueldos...</p>
              ) : sueldos.length === 0 ? (
                <p>Sin registros recientes.</p>
              ) : (
                sueldos.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-dark-border">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.empleado?.nombre ?? 'Empleado'}
                      </p>
                      <p>{item.periodo_inicio} - {item.periodo_fin}</p>
                    </div>
                    <span>{formatCurrency(Number(item.total ?? item.sueldo_base ?? 0))}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 p-4 dark:border-dark-border dark:bg-dark-hover/40">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Aguinaldos</h3>
            <form onSubmit={handleCrearAguinaldo} className="mt-3 grid gap-3 text-sm">
              <select
                value={aguinaldoForm.empleadoId}
                onChange={(event) => setAguinaldoForm((prev) => ({ ...prev, empleadoId: event.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 dark:border-dark-border dark:bg-dark-card dark:text-white"
              >
                <option value="">Seleccionar empleado</option>
                {employeeOptions.map((empleado) => (
                  <option key={empleado.id} value={empleado.id}>
                    {empleado.nombre}
                  </option>
                ))}
              </select>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="number"
                  min="2000"
                  placeholder="Año"
                  value={aguinaldoForm.anio}
                  onChange={(event) => setAguinaldoForm((prev) => ({ ...prev, anio: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                />
                <select
                  value={aguinaldoForm.semestre}
                  onChange={(event) => setAguinaldoForm((prev) => ({ ...prev, semestre: event.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
                >
                  <option value="1">Semestre 1</option>
                  <option value="2">Semestre 2</option>
                </select>
              </div>
              <input
                type="number"
                step="0.01"
                placeholder="Monto"
                value={aguinaldoForm.monto}
                onChange={(event) => setAguinaldoForm((prev) => ({ ...prev, monto: event.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
              />
              <input
                type="text"
                placeholder="Notas"
                value={aguinaldoForm.notas}
                onChange={(event) => setAguinaldoForm((prev) => ({ ...prev, notas: event.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-dark-border dark:bg-dark-card"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={aguinaldoForm.pagado}
                  onChange={(event) => setAguinaldoForm((prev) => ({ ...prev, pagado: event.target.checked }))}
                />
                Marcar como pagado
              </label>
              <button
                type="submit"
                className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
              >
                Registrar aguinaldo
              </button>
            </form>

            <div className="mt-4 space-y-2 text-xs text-slate-500 dark:text-slate-300">
              {loadingAguinaldos ? (
                <p>Cargando aguinaldos...</p>
              ) : aguinaldos.length === 0 ? (
                <p>Sin registros recientes.</p>
              ) : (
                aguinaldos.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-dark-border">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.empleado?.nombre ?? 'Empleado'}
                      </p>
                      <p>{item.anio} · Semestre {item.semestre}</p>
                    </div>
                    <span>{formatCurrency(Number(item.monto ?? 0))}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      <ToastContainer />
    </div>
  );
}
