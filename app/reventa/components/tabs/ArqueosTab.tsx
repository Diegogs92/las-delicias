'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { supabase } from '@/lib/supabase';
import { formatDate, formatDateDisplay } from '../../lib/dates';
import { formatCurrency, formatNumberInput, parseNumberInput } from '@/lib/format';

interface ArqueosTabProps {
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

const DENOMINACIONES = [10, 20, 50, 100, 200, 500, 1000, 2000, 10000, 20000] as const;
const DENOMINACIONES_COLUMNAS: number[][] = [
  [10, 20, 50, 100, 200],
  [500, 1000, 2000, 10000, 20000],
];
const BILLETE_IMAGENES: Record<number, string> = {
  10: '/10 pesos.jpg',
  20: '/20 pesos.jpg',
  50: '/50 pesos.jpg',
  100: '/100 pesos.jpg',
  200: '/200 pesos.jpg',
  500: '/500 pesos.jpg',
  1000: '/1000 pesos.jpg',
  2000: '/2000 pesos.jpg',
  10000: '/10000 pesos.jpg',
  20000: '/20000 pesos.jpg',
};
const getEgresoGastado = (egreso: {
  cadete_id?: string | null;
  monto?: number | null;
  monto_entregado?: number | null;
}) => {
  const monto = Number(egreso.monto ?? 0);
  if (egreso.cadete_id) return monto;
  const entregado = Number(egreso.monto_entregado ?? 0);
  return monto > 0 ? monto : entregado;
};

type ArqueoCounts = Record<number, number>;

interface Arqueo {
  id: string;
  fecha: string;
  conteos: ArqueoCounts;
  created_at: string;
}

interface ArqueoResumen {
  id: string;
  fecha: string;
  totalCobrado: number;
  totalDevoluciones: number;
  totalEgresos: number;
  totalRendir: number;
  conteos: ArqueoCounts;
  totalCaja: number;
  diferencia: number;
}

export function ArqueosTab({ showToast }: ArqueosTabProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [fecha, setFecha] = useState(() => formatDate(new Date()));
  const isValidDateString = useCallback((value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value), []);
  const [counts, setCounts] = useState<ArqueoCounts>({
    10: 0,
    20: 0,
    50: 0,
    100: 0,
    200: 0,
    500: 0,
    1000: 0,
    2000: 0,
    10000: 0,
    20000: 0,
  });
  const [arqueoGuardado, setArqueoGuardado] = useState<Arqueo | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [totalRendiciones, setTotalRendiciones] = useState(0);
  const [sinMovimientos, setSinMovimientos] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [historial, setHistorial] = useState<ArqueoResumen[]>([]);
  const [loadingHistorial, setLoadingHistorial] = useState(false);
  const [detalleArqueo, setDetalleArqueo] = useState<ArqueoResumen | null>(null);
  const [seccionAbierta, setSeccionAbierta] = useState<'ingresos' | 'egresos' | null>(null);
  const [detallePedidos, setDetallePedidos] = useState<{ pedido_reventa: number | null; monto_pagado: number; cliente: { nombre: string } | null }[] | null>(null);
  const [detalleEgresos, setDetalleEgresos] = useState<{ concepto: string; monto: number; monto_entregado: number | null; cadete_id: string | null; cadete: { nombre: string } | null }[] | null>(null);
  const [loadingPedidos, setLoadingPedidos] = useState(false);
  const [loadingEgresos, setLoadingEgresos] = useState(false);

  // Cargar arqueo del día
  const cargarArqueo = useCallback(async (fechaTarget?: string) => {
    const fechaSeleccionada = fechaTarget ?? fecha;
    if (!isValidDateString(fechaSeleccionada)) {
      setArqueoGuardado(null);
      setCounts({
        10: 0,
        20: 0,
        50: 0,
        100: 0,
        200: 0,
        500: 0,
        1000: 0,
        2000: 0,
        10000: 0,
        20000: 0,
      });
      setTotalRendiciones(0);
      return;
    }

    setLoading(true);
    try {
      const { data: pedidosData, error: pedidosError } = await (supabase as any)
        .from('reventa_pedidos_dia')
        .select('monto_pagado')
        .eq('fecha_entrega', fechaSeleccionada);

      if (pedidosError) throw pedidosError;

      const totalCobrado = (pedidosData ?? []).reduce(
        (acc: number, row: any) => acc + Number(row.monto_pagado ?? 0),
        0
      );

      let { data: egresosData, error: egresosError } = await (supabase as any)
        .from('reventa_egresos')
        .select('monto, monto_entregado, cadete_id')
        .eq('fecha', fechaSeleccionada);

      if (egresosError) {
        const message = (egresosError as any)?.message ?? '';
        if (message.toLowerCase().includes('monto_entregado')) {
          const retry = await (supabase as any)
            .from('reventa_egresos')
            .select('monto, cadete_id')
            .eq('fecha', fechaSeleccionada);
          egresosError = retry.error;
          egresosData = retry.data;
        }
      }

      if (egresosError) throw egresosError;

      const totalEgresos = (egresosData ?? []).reduce(
        (acc: number, row: any) => acc + getEgresoGastado(row),
        0
      );
      const totalDevoluciones = (egresosData ?? []).reduce((acc: number, row: any) => {
        if (!row.cadete_id) return acc;
        const entregado = Number(row.monto_entregado ?? row.monto ?? 0);
        const gastado = Number(row.monto ?? 0);
        const diferencia = entregado - gastado;
        return diferencia > 0 ? acc + diferencia : acc;
      }, 0);

      const hayCobros = (pedidosData ?? []).some((row: any) => Number(row.monto_pagado ?? 0) > 0);
      const hayEgresos = (egresosData ?? []).some((row: any) => {
        const monto = getEgresoGastado(row);
        const entregado = Number(row.monto_entregado ?? row.monto ?? 0);
        return monto > 0 || (row.cadete_id ? entregado > 0 : false);
      });
      const nextSinMovimientos = !hayCobros && !hayEgresos;
      const nextTotalRendiciones = totalCobrado + totalDevoluciones - totalEgresos;

      const { data, error } = await (supabase as any)
        .from('reventa_arqueos')
        .select('*')
        .eq('fecha', fechaSeleccionada)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') throw error;

      const nextCounts = data
        ? (data.conteos ?? {})
        : {
            10: 0,
            20: 0,
            50: 0,
            100: 0,
            200: 0,
            500: 0,
            1000: 0,
            2000: 0,
            10000: 0,
            20000: 0,
          };

      // Commit all dependent values together to avoid transient mismatch in "diferencia".
      setSinMovimientos(nextSinMovimientos);
      setTotalRendiciones(nextTotalRendiciones);
      setArqueoGuardado(data ?? null);
      setCounts(nextCounts);
    } catch (err) {
      console.error('Error cargando arqueo:', err);
      showToast('Error al cargar arqueo', 'error');
    } finally {
      setLoading(false);
    }
  }, [fecha, showToast, isValidDateString]);

  useEffect(() => {
    const fechaParam = searchParams.get('fecha');
    if (fechaParam && isValidDateString(fechaParam)) {
      setFecha((prev) => (prev === fechaParam ? prev : fechaParam));
      void cargarArqueo(fechaParam);
    }
  }, [searchParams, isValidDateString, cargarArqueo]);

  useEffect(() => {
    void cargarArqueo();
  }, [cargarArqueo]);

  const calcularTotalConteos = useCallback((conteos: ArqueoCounts) => {
    return DENOMINACIONES.reduce((acc, denom) => acc + denom * (conteos[denom] ?? 0), 0);
  }, []);

  const cargarHistorial = useCallback(async () => {
    setLoadingHistorial(true);
    try {
      const { data: arqueosData, error: arqueosError } = await (supabase as any)
        .from('reventa_arqueos')
        .select('id, fecha, conteos, created_at')
        .order('fecha', { ascending: false });

      if (arqueosError) throw arqueosError;

      const arqueos = (arqueosData ?? []) as Arqueo[];
      if (!arqueos.length) {
        setHistorial([]);
        return;
      }

      const fechas = arqueos.map((row) => row.fecha).filter(Boolean);

      // Paginar pedidos para superar el límite de 1000 filas de PostgREST
      const PAGE_SIZE = 1000;
      let pedidosData: any[] = [];
      let pedidosOffset = 0;
      let pedidosKeepGoing = true;
      while (pedidosKeepGoing) {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('fecha_entrega, monto_pagado')
          .in('fecha_entrega', fechas)
          .order('fecha_entrega', { ascending: false })
          .range(pedidosOffset, pedidosOffset + PAGE_SIZE - 1);
        if (error) throw error;
        const batch = data ?? [];
        pedidosData = pedidosData.concat(batch);
        if (batch.length < PAGE_SIZE) {
          pedidosKeepGoing = false;
        } else {
          pedidosOffset += PAGE_SIZE;
        }
      }

      // Paginar egresos con fallback si falta monto_entregado
      let egresosSelect = 'fecha, monto, monto_entregado, cadete_id';
      let egresosData: any[] = [];
      let egresosOffset = 0;
      let egresosKeepGoing = true;
      while (egresosKeepGoing) {
        const { data, error } = await (supabase as any)
          .from('reventa_egresos')
          .select(egresosSelect)
          .in('fecha', fechas)
          .order('fecha', { ascending: false })
          .range(egresosOffset, egresosOffset + PAGE_SIZE - 1);
        if (error) {
          const message = (error as any)?.message ?? '';
          if (egresosSelect !== 'fecha, monto, cadete_id' && message.toLowerCase().includes('monto_entregado')) {
            egresosSelect = 'fecha, monto, cadete_id';
            egresosData = [];
            egresosOffset = 0;
            continue;
          }
          throw error;
        }
        const batch = data ?? [];
        egresosData = egresosData.concat(batch);
        if (batch.length < PAGE_SIZE) {
          egresosKeepGoing = false;
        } else {
          egresosOffset += PAGE_SIZE;
        }
      }

      const totalRendirMap = new Map<string, number>();
      (pedidosData ?? []).forEach((row: any) => {
        const key = row.fecha_entrega;
        if (!key) return;
        totalRendirMap.set(key, (totalRendirMap.get(key) ?? 0) + Number(row.monto_pagado ?? 0));
      });

      const egresosMap = new Map<string, number>();
      (egresosData ?? []).forEach((row: any) => {
        const key = row.fecha;
        if (!key) return;
        const gastado = getEgresoGastado(row);
        egresosMap.set(key, (egresosMap.get(key) ?? 0) + gastado);
      });
      const devolucionesMap = new Map<string, number>();
      (egresosData ?? []).forEach((row: any) => {
        const key = row.fecha;
        if (!key) return;
        if (!row.cadete_id) return;
        const entregado = Number(row.monto_entregado ?? row.monto ?? 0);
        const gastado = Number(row.monto ?? 0);
        const diferencia = entregado - gastado;
        if (diferencia > 0) {
          devolucionesMap.set(key, (devolucionesMap.get(key) ?? 0) + diferencia);
        }
      });

      const resumen = arqueos.map((arqueo) => {
        const cobrosPedidos = totalRendirMap.get(arqueo.fecha) ?? 0;
        const totalDevoluciones = devolucionesMap.get(arqueo.fecha) ?? 0;
        const totalCobrado = cobrosPedidos + totalDevoluciones;
        const totalEgresos = egresosMap.get(arqueo.fecha) ?? 0;
        const totalRendir = totalCobrado - totalEgresos;
        const totalCaja = calcularTotalConteos(arqueo.conteos ?? {});
        return {
          id: arqueo.id,
          fecha: arqueo.fecha,
          totalCobrado: cobrosPedidos,
          totalDevoluciones,
          totalEgresos,
          totalRendir,
          conteos: arqueo.conteos ?? {},
          totalCaja,
          diferencia: totalCaja - totalRendir,
        };
      });

      setHistorial(resumen);
    } catch (err) {
      console.error('Error cargando historial de arqueos:', err);
      showToast('Error al cargar historial de arqueos', 'error');
      setHistorial([]);
    } finally {
      setLoadingHistorial(false);
    }
  }, [calcularTotalConteos, showToast]);

  useEffect(() => {
    void cargarHistorial();
  }, [cargarHistorial, arqueoGuardado]);

  useEffect(() => {
    const channel = supabase
      .channel('arqueos-historial-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reventa_pedidos_dia' }, () => {
        void cargarHistorial();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reventa_egresos' }, () => {
        void cargarHistorial();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reventa_arqueos' }, () => {
        void cargarHistorial();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [cargarHistorial]);

  // Resetear detalle al cambiar de arqueo
  useEffect(() => {
    setSeccionAbierta(null);
    setDetallePedidos(null);
    setDetalleEgresos(null);
  }, [detalleArqueo?.id]);

  const abrirSeccion = useCallback(async (seccion: 'ingresos' | 'egresos', fecha: string) => {
    setSeccionAbierta((prev) => (prev === seccion ? null : seccion));

    if (seccion === 'ingresos' && detallePedidos === null) {
      setLoadingPedidos(true);
      try {
        const { data, error } = await (supabase as any)
          .from('reventa_pedidos_dia')
          .select('pedido_reventa, monto_pagado, cliente:reventa_clientes(nombre)')
          .eq('fecha_entrega', fecha)
          .gt('monto_pagado', 0)
          .order('monto_pagado', { ascending: false });
        if (error) throw error;
        setDetallePedidos(data ?? []);
      } catch {
        setDetallePedidos([]);
      } finally {
        setLoadingPedidos(false);
      }
    }

    if (seccion === 'egresos' && detalleEgresos === null) {
      setLoadingEgresos(true);
      try {
        let { data, error } = await (supabase as any)
          .from('reventa_egresos')
          .select('concepto, monto, monto_entregado, cadete_id, cadete:reventa_cadetes(nombre)')
          .eq('fecha', fecha)
          .order('monto', { ascending: false });
        if (error) {
          const msg = (error as any)?.message ?? '';
          if (msg.toLowerCase().includes('monto_entregado') || msg.toLowerCase().includes('reventa_cadetes')) {
            const retry = await (supabase as any)
              .from('reventa_egresos')
              .select('concepto, monto, cadete_id')
              .eq('fecha', fecha)
              .order('monto', { ascending: false });
            error = retry.error;
            data = retry.data;
          }
        }
        if (error) throw error;
        setDetalleEgresos(data ?? []);
      } catch {
        setDetalleEgresos([]);
      } finally {
        setLoadingEgresos(false);
      }
    }
  }, [detallePedidos, detalleEgresos]);

  const handleChangeFecha = (value: string) => {
    setFecha(value);
    if (searchParams.get('fecha')) {
      router.replace('/reventa?tab=arqueos');
    }
  };

  // Calcular total
  const calcularTotal = () => {
    return DENOMINACIONES.reduce((acc, denom) => {
      return acc + denom * (counts[denom] ?? 0);
    }, 0);
  };

  const total = calcularTotal();
  const diferencia = total - totalRendiciones;
  const arqueoBloqueado = sinMovimientos && !arqueoGuardado;
  const resumenCargando = loading;

  // Handler para cambiar cantidad
  const handleChangeCantidad = (denom: number, valor: string) => {
    const cleaned = parseNumberInput(valor);
    if (valor === '') {
      setCounts((prev) => ({ ...prev, [denom]: 0 }));
      return;
    }
    setCounts((prev) => ({
      ...prev,
      [denom]: cleaned < 0 ? 0 : Math.floor(cleaned),
    }));
  };

  // Guardar arqueo
  const handleGuardarArqueo = async () => {
    setSaving(true);
    try {
      if (arqueoGuardado) {
        // Actualizar
        const { error } = await (supabase as any)
          .from('reventa_arqueos')
          .update({
            conteos: counts,
          })
          .eq('id', arqueoGuardado.id);

        if (error) throw error;
      } else {
        // Crear
        const { error } = await (supabase as any).from('reventa_arqueos').insert({
          fecha,
          conteos: counts,
        });

        if (error) {
          const errorCode = (error as any)?.code;
          const errorMessage = (error as any)?.message ?? '';
          const isDuplicate = errorCode === '23505' || errorMessage.toLowerCase().includes('duplicate');
          if (isDuplicate) {
            const { error: updateError } = await (supabase as any)
              .from('reventa_arqueos')
              .update({ conteos: counts })
              .eq('fecha', fecha);
            if (updateError) throw updateError;
          } else {
            throw error;
          }
        }
      }

      showToast('Arqueo guardado exitosamente', 'success');
      await cargarArqueo();
    } catch (err) {
      console.error('Error guardando arqueo:', err);
      showToast('Error al guardar arqueo', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEliminarArqueo = async () => {
    if (!arqueoGuardado) return;
    setSaving(true);
    try {
      const { error } = await (supabase as any)
        .from('reventa_arqueos')
        .delete()
        .eq('id', arqueoGuardado.id);
      if (error) throw error;
      showToast('Arqueo eliminado.', 'success');
      setArqueoGuardado(null);
      setCounts({
        10: 0,
        20: 0,
        50: 0,
        100: 0,
        200: 0,
        500: 0,
        1000: 0,
        2000: 0,
        10000: 0,
        20000: 0,
      });
      setTotalRendiciones(0);
    } catch (err) {
      console.error('Error eliminando arqueo:', err);
      showToast('Error al eliminar arqueo', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
            Total rendido
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {resumenCargando ? '...' : formatCurrency(totalRendiciones)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            Cobros netos del día.
          </p>
        </div>
        <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
            Total en caja
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {resumenCargando ? '...' : formatCurrency(total)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            Conteo de efectivo actual.
          </p>
        </div>
        <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
            Diferencia
          </p>
          <p
            className={`mt-2 text-2xl font-semibold ${
              resumenCargando
                ? 'text-slate-500 dark:text-dark-text-secondary'
                : diferencia >= 0
                ? 'text-emerald-600 dark:text-emerald-300'
                : 'text-red-600 dark:text-red-300'
            }`}
          >
            {resumenCargando ? '...' : formatCurrency(diferencia)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            Caja vs. rendición.
          </p>
        </div>
        <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm dark:border-dark-border dark:bg-dark-card">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dark-text-secondary">
            Estado
          </p>
          <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
            {arqueoGuardado ? 'Arqueo realizado' : sinMovimientos ? 'Día sin movimientos' : 'Arqueo pendiente'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
            {arqueoGuardado ? 'Actualizado el cierre.' : 'Pendiente de guardar.'}
          </p>
        </div>
      </div>

      <div className="card space-y-4 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.5em] text-slate-500 dark:text-dark-text-secondary">
              Arqueo
            </p>
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
              Arqueo de caja
            </h2>
          </div>
          {arqueoGuardado ? (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-primary/15 bg-primary/5 px-4 py-2 text-sm font-semibold text-slate-900 dark:border-dark-border dark:bg-dark-bg dark:text-dark-text">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-900/30 dark:text-emerald-100">
                Arqueo realizado
              </span>
              <span>Total rendido: {resumenCargando ? '...' : formatCurrency(totalRendiciones)}</span>
              <span>Total en caja: {resumenCargando ? '...' : formatCurrency(total)}</span>
              <span
                className={
                  resumenCargando
                    ? 'text-slate-500 dark:text-dark-text-secondary'
                    : diferencia >= 0
                    ? 'text-green-600 dark:text-green-300'
                    : 'text-red-600 dark:text-red-300'
                }
              >
                Diferencia: {resumenCargando ? '...' : formatCurrency(diferencia)}
              </span>
            </div>
          ) : sinMovimientos ? (
            <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800 dark:border-blue-800/60 dark:bg-blue-900/30 dark:text-blue-100">
              Día sin movimientos
            </span>
          ) : (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-sm font-semibold text-slate-900 dark:border-amber-800/60 dark:bg-amber-900/30 dark:text-white">
              Arqueo pendiente
            </span>
          )}
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-900 dark:text-white">Fecha</label>
            <input
              type="date"
              className="input-field"
              value={fecha}
              onChange={(e) => handleChangeFecha(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
            Cargando arqueo...
          </p>
        ) : (
          <>
            <div
              className={`rounded-lg border border-primary/20 bg-white p-4 dark:border-dark-border dark:bg-dark-card ${
                arqueoBloqueado ? 'opacity-60' : ''
              }`}
            >
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
                Billetes
              </h3>
              <div className="grid gap-4 md:grid-cols-2">
                {DENOMINACIONES_COLUMNAS.map((colDenoms, columnIndex) => (
                  <div key={`col-${columnIndex}`} className="space-y-2">
                    <div className="grid grid-cols-[74px_110px_80px_100px] items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                      <span />
                      <span className="text-left">Billete</span>
                      <span className="text-left">Cantidad</span>
                      <span className="text-left">Subtotal</span>
                    </div>
                    {colDenoms.map((denom) => {
                      const cantidad = counts[denom] ?? 0;
                      const subtotal = denom * cantidad;
                      const imageSrc = BILLETE_IMAGENES[denom];

                      return (
                        <div
                          key={denom}
                          className="grid grid-cols-[74px_110px_80px_100px] items-center gap-2"
                        >
                          <div className="group flex items-center justify-center">
                            {imageSrc ? (
                              <Image
                                src={imageSrc}
                                alt={`Billete ${formatCurrency(denom)}`}
                                width={72}
                                height={30}
                                className="h-[30px] w-[72px] rounded-md bg-white object-contain shadow-sm transition duration-200 ease-out group-hover:scale-125 group-hover:shadow-lg dark:bg-dark-card"
                              />
                            ) : (
                              <div className="h-9 w-[72px] rounded-md border border-primary/20 bg-primary/5" />
                            )}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(denom)}
                          </div>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            className="input-field"
                            value={cantidad === 0 ? '' : formatNumberInput(cantidad)}
                            onChange={(e) => handleChangeCantidad(denom, e.target.value)}
                            disabled={arqueoBloqueado}
                          />
                          <div className="text-sm font-medium text-slate-900 dark:text-white">
                            {formatCurrency(subtotal)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="mt-3 border-t border-primary/20 pt-3 dark:border-dark-border">
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    Total en caja:
                  </span>
                  <span className="text-xl font-bold text-primary dark:text-primary-light">
                    {formatCurrency(total)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-600 dark:text-dark-text/70">
                  <span>Total a rendir</span>
                  <span>{formatCurrency(totalRendiciones)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-dark-text/70">Diferencia vs. Rendición</span>
                  <span className={`font-semibold ${diferencia >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                    {formatCurrency(diferencia)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              {arqueoGuardado && (
                <button
                  type="button"
                  className="btn-secondary text-sm border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-red-900/50 dark:text-red-400 dark:hover:border-red-700 dark:hover:bg-red-900/30 dark:hover:text-red-200"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={saving}
                >
                  Eliminar arqueo
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                onClick={() => setConfirmSaveOpen(true)}
                disabled={saving || arqueoBloqueado}
              >
                {saving ? 'Guardando...' : arqueoGuardado ? 'Actualizar arqueo' : 'Guardar arqueo'}
              </button>
            </div>
            {arqueoBloqueado && (
              <p className="mt-2 text-sm text-slate-600 dark:text-dark-text-secondary">
                Dia sin movimientos: no se puede registrar arqueo.
              </p>
            )}

            {confirmDeleteOpen && (
              <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-2xl dark:bg-dark-card">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                        Arqueo de caja
                      </p>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        Confirmar eliminación
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="rounded-md p-1 text-slate-900 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                    >
                      X
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-slate-600 dark:text-dark-text-secondary">
                    Esta acción elimina el arqueo del día seleccionado.
                  </p>
                  <div className="mt-5 flex justify-end gap-3">
                    <button
                      type="button"
                      className="btn-secondary text-sm"
                      onClick={() => setConfirmDeleteOpen(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn-danger btn-sm"
                      onClick={async () => {
                        setConfirmDeleteOpen(false);
                        await handleEliminarArqueo();
                      }}
                      disabled={saving}
                    >
                      Eliminar arqueo
                    </button>
                  </div>
                </div>
              </div>
            )}

            {confirmSaveOpen && (
              <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-2xl dark:bg-dark-card">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                        Arqueo de caja
                      </p>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        Confirmar guardado
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmSaveOpen(false)}
                      className="rounded-md p-1 text-slate-900 hover:bg-primary/10 dark:text-white dark:hover:bg-white/10"
                    >
                      X
                    </button>
                  </div>
                  <p className="mt-3 text-sm text-slate-600 dark:text-dark-text-secondary">
                    {arqueoGuardado ? 'Se actualizará el arqueo del día seleccionado.' : 'Se guardará el arqueo del día seleccionado.'}
                  </p>
                  <div className="mt-5 flex justify-end gap-3">
                    <button
                      type="button"
                      className="btn-secondary text-sm"
                      onClick={() => setConfirmSaveOpen(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn-primary text-sm"
                      onClick={async () => {
                        setConfirmSaveOpen(false);
                        await handleGuardarArqueo();
                      }}
                      disabled={saving}
                    >
                      {arqueoGuardado ? 'Actualizar arqueo' : 'Guardar arqueo'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {arqueoGuardado && (
              <div className="rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-900/20 dark:text-green-300">
                Arqueo guardado el {formatDateDisplay(arqueoGuardado.fecha)}
              </div>
            )}
          </>
        )}
      </div>

      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.4em] text-slate-500 dark:text-dark-text-secondary">
              Historial de arqueos
            </p>
            <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
              Arqueos registrados
            </h3>
          </div>
        </div>

        {loadingHistorial ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
            Cargando arqueos...
          </p>
        ) : historial.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-dark-text-secondary">
            No hay arqueos registrados.
          </p>
        ) : (
          <div className="space-y-2">
            {historial.map((row) => (
              <button
                key={row.id}
                type="button"
                className="w-full flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/15 bg-white p-3 text-sm text-left transition hover:border-primary/40 hover:bg-primary/5 dark:border-dark-border dark:bg-dark-card dark:hover:border-primary/40 dark:hover:bg-dark-hover"
                onClick={() => setDetalleArqueo(row)}
              >
                <div className="font-semibold text-slate-900 dark:text-white">
                  {formatDateDisplay(row.fecha)}
                </div>
                <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-dark-text-secondary">
                  <span>
                    Total a rendir: <strong className="text-slate-900 dark:text-white">{formatCurrency(row.totalRendir)}</strong>
                  </span>
                  <span>
                    Total en caja: <strong className="text-slate-900 dark:text-white">{formatCurrency(row.totalCaja)}</strong>
                  </span>
                  <span
                    className={
                      row.diferencia >= 0
                        ? 'text-green-600 dark:text-green-300'
                        : 'text-red-600 dark:text-red-300'
                    }
                  >
                    Diferencia: {formatCurrency(row.diferencia)}
                  </span>
                </div>
              </button>
            ))}
          </div>

        )}
      </div>

      {detalleArqueo && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl dark:bg-dark-card">
            <div className="flex items-start justify-between border-b border-primary/10 px-6 py-4 dark:border-dark-border">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                  Arqueo de caja
                </p>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {formatDateDisplay(detalleArqueo.fecha)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetalleArqueo(null)}
                className="rounded-md p-1 text-slate-500 hover:bg-primary/10 hover:text-slate-900 dark:text-dark-text-secondary dark:hover:bg-white/10 dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-6 py-5" style={{ maxHeight: 'calc(90vh - 80px)' }}>
              {/* Ingresos — clickeable */}
              <div className="rounded-lg border border-primary/10 bg-slate-50 dark:border-dark-border dark:bg-dark-bg">
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left transition hover:bg-primary/5 dark:hover:bg-white/5"
                  onClick={() => void abrirSeccion('ingresos', detalleArqueo.fecha)}
                >
                  <span className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">Ingresos</span>
                  <span className="text-xs text-slate-400">{seccionAbierta === 'ingresos' ? '▲' : '▼'}</span>
                </button>
                <div className="space-y-1 border-t border-primary/10 px-3 pb-3 pt-2 dark:border-dark-border">
                  <div className="flex justify-between text-sm text-slate-700 dark:text-dark-text">
                    <span>Cobros de pedidos</span>
                    <span className="font-medium text-slate-900 dark:text-white">{formatCurrency(detalleArqueo.totalCobrado)}</span>
                  </div>
                  {detalleArqueo.totalDevoluciones > 0 && (
                    <div className="flex justify-between text-sm text-slate-700 dark:text-dark-text">
                      <span>Devoluciones de cadetes</span>
                      <span className="font-medium text-slate-900 dark:text-white">{formatCurrency(detalleArqueo.totalDevoluciones)}</span>
                    </div>
                  )}
                </div>
                {seccionAbierta === 'ingresos' && (
                  <div className="border-t border-primary/10 px-3 pb-3 dark:border-dark-border">
                    {loadingPedidos ? (
                      <p className="py-2 text-xs text-slate-500 dark:text-dark-text-secondary">Cargando...</p>
                    ) : detallePedidos && detallePedidos.length > 0 ? (
                      <div className="mt-2 space-y-1">
                        {detallePedidos.map((p, i) => (
                          <div key={i} className="flex justify-between text-xs text-slate-600 dark:text-dark-text-secondary">
                            <span className="truncate pr-2">
                              {p.cliente?.nombre ?? 'Sin cliente'}
                              {p.pedido_reventa ? <span className="ml-1 text-slate-400">R{p.pedido_reventa}</span> : null}
                            </span>
                            <span className="shrink-0 font-medium text-slate-900 dark:text-white">{formatCurrency(p.monto_pagado)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="py-2 text-xs text-slate-500 dark:text-dark-text-secondary">Sin detalle.</p>
                    )}
                  </div>
                )}
              </div>

              {/* Egresos — clickeable */}
              {detalleArqueo.totalEgresos > 0 && (
                <div className="rounded-lg border border-primary/10 bg-slate-50 dark:border-dark-border dark:bg-dark-bg">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between px-3 py-2 text-left transition hover:bg-primary/5 dark:hover:bg-white/5"
                    onClick={() => void abrirSeccion('egresos', detalleArqueo.fecha)}
                  >
                    <span className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">Egresos</span>
                    <span className="text-xs text-slate-400">{seccionAbierta === 'egresos' ? '▲' : '▼'}</span>
                  </button>
                  <div className="border-t border-primary/10 px-3 pb-3 pt-2 dark:border-dark-border">
                    <div className="flex justify-between text-sm text-slate-700 dark:text-dark-text">
                      <span>Total egresos</span>
                      <span className="font-medium text-red-600 dark:text-red-400">− {formatCurrency(detalleArqueo.totalEgresos)}</span>
                    </div>
                  </div>
                  {seccionAbierta === 'egresos' && (
                    <div className="border-t border-primary/10 px-3 pb-3 dark:border-dark-border">
                      {loadingEgresos ? (
                        <p className="py-2 text-xs text-slate-500 dark:text-dark-text-secondary">Cargando...</p>
                      ) : detalleEgresos && detalleEgresos.length > 0 ? (
                        <div className="mt-2 space-y-1">
                          {detalleEgresos.map((e, i) => (
                            <div key={i} className="flex justify-between text-xs text-slate-600 dark:text-dark-text-secondary">
                              <span className="truncate pr-2">
                                {e.concepto || 'Sin concepto'}
                                {e.cadete?.nombre ? <span className="ml-1 text-slate-400">({e.cadete.nombre})</span> : null}
                              </span>
                              <span className="shrink-0 font-medium text-red-600 dark:text-red-400">− {formatCurrency(e.monto)}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="py-2 text-xs text-slate-500 dark:text-dark-text-secondary">Sin detalle.</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Total a rendir */}
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 dark:border-dark-border dark:bg-dark-bg">
                <div className="flex justify-between text-sm font-semibold">
                  <span className="text-slate-900 dark:text-white">Total a rendir</span>
                  <span className="text-primary dark:text-primary-light">{formatCurrency(detalleArqueo.totalRendir)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-dark-text-secondary">
                  = Cobros{detalleArqueo.totalDevoluciones > 0 ? ' + Devoluciones' : ''}{detalleArqueo.totalEgresos > 0 ? ' − Egresos' : ''}
                </p>
              </div>

              {/* Caja */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-dark-text-secondary">
                  Conteo de caja
                </p>
                <div className="rounded-lg border border-primary/10 bg-slate-50 p-3 dark:border-dark-border dark:bg-dark-bg">
                  <div className="space-y-1">
                    {DENOMINACIONES.filter((d) => (detalleArqueo.conteos[d] ?? 0) > 0).map((denom) => {
                      const cantidad = detalleArqueo.conteos[denom] ?? 0;
                      return (
                        <div key={denom} className="flex justify-between text-sm text-slate-700 dark:text-dark-text">
                          <span>{formatCurrency(denom)} × {cantidad}</span>
                          <span className="font-medium text-slate-900 dark:text-white">{formatCurrency(denom * cantidad)}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 border-t border-primary/10 pt-2 dark:border-dark-border">
                    <div className="flex justify-between text-sm font-semibold">
                      <span className="text-slate-900 dark:text-white">Total en caja</span>
                      <span className="text-slate-900 dark:text-white">{formatCurrency(detalleArqueo.totalCaja)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Diferencia */}
              <div className={`rounded-lg border p-3 ${detalleArqueo.diferencia >= 0 ? 'border-green-200 bg-green-50 dark:border-green-800/50 dark:bg-green-900/20' : 'border-red-200 bg-red-50 dark:border-red-800/50 dark:bg-red-900/20'}`}>
                <div className="flex justify-between text-sm font-semibold">
                  <span className="text-slate-900 dark:text-white">Diferencia (caja − rendición)</span>
                  <span className={detalleArqueo.diferencia >= 0 ? 'text-green-600 dark:text-green-300' : 'text-red-600 dark:text-red-300'}>
                    {formatCurrency(detalleArqueo.diferencia)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



