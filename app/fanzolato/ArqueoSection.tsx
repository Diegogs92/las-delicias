'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { Check, ChevronDown, ChevronRight, LogOut, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatNumberInput, parseNumberInput } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';
import type { FanzolotoTurno } from '@/types/database';

// ── Constantes ────────────────────────────────────────────────────────────────

const DENOMINACIONES = [10, 20, 50, 100, 200, 500, 1000, 2000, 10000, 20000] as const;
type Denom = (typeof DENOMINACIONES)[number];

const DENOMINACIONES_COLUMNAS: Denom[][] = [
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

const TURNOS: FanzolotoTurno[] = ['Mañana', 'Tarde'];

// ── Helpers ───────────────────────────────────────────────────────────────────

const formatFechaDisplay = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    .format(new Date(`${iso}T12:00:00`));

const todayLocal = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });

const getDateRange = (fechaStr: string) => ({
  start: new Date(`${fechaStr}T00:00:00-03:00`).toISOString(),
  end:   new Date(`${fechaStr}T23:59:59.999-03:00`).toISOString(),
});

// ── Tipos ─────────────────────────────────────────────────────────────────────

type ArqueoCounts = Partial<Record<Denom, number>>;

interface TurnoResumen {
  totalIngresos: number;
  totalEgresos: number;
  balance: number;
  arqueo: { id: string; conteos: ArqueoCounts } | null;
  loading: boolean;
}

interface HistorialRow {
  id: string;
  fecha: string;
  turno: FanzolotoTurno;
  conteos: ArqueoCounts;
  totalIngresos: number;
  totalEgresos: number;
  balance: number;
  totalCaja: number;
  diferencia: number;
  monto_enviado_cc: number | null;
  fondoInicial: number;
  enviadoMañanaMismoDia: number; // aporte de la Mañana al sobre (para el total del día en la Tarde)
}

interface Props {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  turnoSesion: FanzolotoTurno | null;
  isFanzolato?: boolean;
  isDeveloper?: boolean;
  onCierreTurno?: (turno: FanzolotoTurno) => void;
}

// ── Helpers de estado ─────────────────────────────────────────────────────────

const emptyTurno = (loading = false): TurnoResumen => ({
  totalIngresos: 0, totalEgresos: 0, balance: 0, arqueo: null, loading,
});

const emptyCounts = (): ArqueoCounts =>
  Object.fromEntries(DENOMINACIONES.map((d) => [d, 0])) as ArqueoCounts;

const calcularTotalCaja = (c: ArqueoCounts) =>
  DENOMINACIONES.reduce((acc, d) => acc + d * (c[d] ?? 0), 0);

// ── Componente ────────────────────────────────────────────────────────────────

export function ArqueoSection({ showToast, turnoSesion, isFanzolato, isDeveloper, onCierreTurno }: Props) {
  const [fecha, setFecha] = useState(todayLocal);
  const [turnos, setTurnos] = useState<Record<FanzolotoTurno, TurnoResumen>>({
    Mañana: emptyTurno(),
    Tarde:  emptyTurno(),
  });
  const [counts, setCounts] = useState<Record<FanzolotoTurno, ArqueoCounts>>({
    Mañana: emptyCounts(),
    Tarde:  emptyCounts(),
  });
  const [saving, setSaving]           = useState<FanzolotoTurno | null>(null);
  const [confirming, setConfirming]   = useState<FanzolotoTurno | null>(null);
  const [cierreModal, setCierreModal] = useState<FanzolotoTurno | null>(null);
  const [deletingId, setDeletingId]   = useState<string | null>(null);
  const [historial, setHistorial] = useState<HistorialRow[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filtroFecha, setFiltroFecha] = useState('');
  const [filtroTurno, setFiltroTurno] = useState<'todos' | 'Mañana' | 'Tarde'>('todos');
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [montoEnviadoCC, setMontoEnviadoCC] = useState<Record<FanzolotoTurno, string>>({
    Mañana: '', Tarde: '',
  });
  // Marca si el usuario editó el monto a mano; mientras sea false, se auto-calcula.
  const [montoCCTouched, setMontoCCTouched] = useState<Record<FanzolotoTurno, boolean>>({
    Mañana: false, Tarde: false,
  });
  const [fondoInicialMañana, setFondoInicialMañana] = useState<number | null>(null);

  // ── Cargar día ─────────────────────────────────────────────────────────────

  const cargarDia = useCallback(async (f: string) => {
    setTurnos({ Mañana: emptyTurno(true), Tarde: emptyTurno(true) });
    setMontoEnviadoCC({ Mañana: '', Tarde: '' });
    setMontoCCTouched({ Mañana: false, Tarde: false });

    try {
      const { start, end } = getDateRange(f);

      // Busca el último arqueo Tarde antes de la fecha actual para el fondo inicial
      const fechaAnterior = new Date(new Date(`${f}T12:00:00-03:00`).getTime() - 86400000)
        .toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });

      const [opsRes, arqueosRes] = await Promise.all([
        (supabase as any)
          .from('fanzolato_operaciones')
          .select('tipo, turno, importe, importe_redondeado, medio, medio2, importe2')
          .gte('created_at', start)
          .lte('created_at', end),
        (supabase as any)
          .from('fanzolato_arqueos')
          .select('id, turno, conteos')
          .eq('fecha', f),
      ]);

      if (opsRes.error) throw opsRes.error;
      if (arqueosRes.error) throw arqueosRes.error;

      // Fondo inicial: intenta leer monto_enviado_cc (requiere migración aplicada)
      try {
        const tardeAnteriorRes = await (supabase as any)
          .from('fanzolato_arqueos')
          .select('conteos, monto_enviado_cc')
          .eq('fecha', fechaAnterior)
          .eq('turno', 'Tarde')
          .maybeSingle();

        if (tardeAnteriorRes.data && !tardeAnteriorRes.error) {
          const ta = tardeAnteriorRes.data as any;
          const totalCajaTardeAnt = calcularTotalCaja(ta.conteos ?? {});
          const enviadoAnt = Number(ta.monto_enviado_cc ?? 0);
          setFondoInicialMañana(totalCajaTardeAnt - enviadoAnt);
        } else {
          setFondoInicialMañana(null);
        }
      } catch {
        setFondoInicialMañana(null);
      }

      // Cargar monto_enviado_cc de ambos turnos si la columna existe
      try {
        const arqueosCC = await (supabase as any)
          .from('fanzolato_arqueos')
          .select('turno, monto_enviado_cc')
          .eq('fecha', f);
        if (!arqueosCC.error) {
          const next = { Mañana: '', Tarde: '' } as Record<FanzolotoTurno, string>;
          const touched = { Mañana: false, Tarde: false } as Record<FanzolotoTurno, boolean>;
          (arqueosCC.data ?? []).forEach((a: any) => {
            const t = a.turno as FanzolotoTurno;
            if (next[t] !== undefined && a.monto_enviado_cc != null) {
              next[t] = String(a.monto_enviado_cc);
              touched[t] = true; // valor guardado: no auto-sobrescribir
            }
          });
          setMontoEnviadoCC(next);
          setMontoCCTouched(touched);
        }
      } catch {
        // columna aún no existe, ignorar
      }

      const result: Record<FanzolotoTurno, TurnoResumen> = {
        Mañana: emptyTurno(),
        Tarde:  emptyTurno(),
      };

      const CASH_MEDIOS = ['Efectivo', 'Pedidos Ya - Efectivo'];
      (opsRes.data ?? []).forEach((op: any) => {
        const t = op.turno as FanzolotoTurno;
        if (!result[t]) return;
        const total = Number(op.importe_redondeado ?? op.importe);
        if (op.tipo === 'ingreso') {
          result[t].totalIngresos += total;
          const imp2 = Number(op.importe2 ?? 0);
          const imp1 = total - imp2;
          if (CASH_MEDIOS.includes(op.medio)) result[t].balance += imp1;
          if (op.medio2 && CASH_MEDIOS.includes(op.medio2)) result[t].balance += imp2;
        } else {
          result[t].totalEgresos += total;
          result[t].balance -= total;
        }
      });

      (arqueosRes.data ?? []).forEach((a: any) => {
        const t = a.turno as FanzolotoTurno;
        if (result[t]) result[t].arqueo = { id: a.id, conteos: a.conteos ?? {} };
      });

      setTurnos(result);
      setCounts({
        Mañana: { ...emptyCounts(), ...(result.Mañana.arqueo?.conteos ?? {}) },
        Tarde:  { ...emptyCounts(), ...(result.Tarde.arqueo?.conteos  ?? {}) },
      });
    } catch {
      showToast('Error al cargar datos del arqueo', 'error');
      setTurnos({ Mañana: emptyTurno(), Tarde: emptyTurno() });
    }
  }, [showToast]);

  useEffect(() => { void cargarDia(fecha); }, [fecha, cargarDia]);

  // Auto-cálculo del monto a apartar para Casa Central: Total en caja − fondo inicial.
  // Solo para el turno que el usuario no editó a mano.
  useEffect(() => {
    setMontoEnviadoCC((prev) => {
      const next = { ...prev };
      const totalM = calcularTotalCaja(counts.Mañana);
      const fondoM = fondoInicialMañana ?? 0;

      if (!montoCCTouched.Mañana) {
        const sug = Math.max(0, totalM - fondoM);
        next.Mañana = sug > 0 ? String(sug) : '';
      }

      // Remanente de la Mañana = fondo inicial de la Tarde (usa el valor vigente de Mañana)
      const apartadoM = parseFloat(next.Mañana) || 0;
      const remanenteM = Math.max(0, totalM - apartadoM);

      if (!montoCCTouched.Tarde) {
        const totalT = calcularTotalCaja(counts.Tarde);
        const sug = Math.max(0, totalT - remanenteM);
        next.Tarde = sug > 0 ? String(sug) : '';
      }

      return next;
    });
  }, [counts, fondoInicialMañana, montoCCTouched]);

  // ── Historial ──────────────────────────────────────────────────────────────

  const cargarHistorial = useCallback(async () => {
    setLoadingHist(true);
    try {
      const { data: arqueos, error } = await (supabase as any)
        .from('fanzolato_arqueos')
        .select('id, fecha, turno, conteos, monto_enviado_cc')
        .order('fecha', { ascending: false })
        .order('turno', { ascending: true })
        .limit(60);
      if (error) throw error;
      if (!arqueos?.length) { setHistorial([]); return; }

      const fechasUnicas = [...new Set((arqueos as any[]).map((a: any) => a.fecha as string))];
      const opsResultados = await Promise.all(
        fechasUnicas.map((f) => {
          const { start, end } = getDateRange(f);
          return (supabase as any)
            .from('fanzolato_operaciones')
            .select('tipo, turno, importe, importe_redondeado, created_at, medio, medio2, importe2')
            .gte('created_at', start)
            .lte('created_at', end);
        })
      );

      const CASH_MEDIOS_H = ['Efectivo', 'Pedidos Ya - Efectivo'];
      const mapa = new Map<string, { ingresos: number; egresos: number; balanceEfectivo: number }>();
      opsResultados.forEach((res: any, i: number) => {
        const f = fechasUnicas[i];
        (res.data ?? []).forEach((op: any) => {
          const key = `${f}|${op.turno}`;
          const cur = mapa.get(key) ?? { ingresos: 0, egresos: 0, balanceEfectivo: 0 };
          const total = Number(op.importe_redondeado ?? op.importe);
          if (op.tipo === 'ingreso') {
            cur.ingresos += total;
            const imp2 = Number(op.importe2 ?? 0);
            const imp1 = total - imp2;
            if (CASH_MEDIOS_H.includes(op.medio)) cur.balanceEfectivo += imp1;
            if (op.medio2 && CASH_MEDIOS_H.includes(op.medio2)) cur.balanceEfectivo += imp2;
          } else {
            cur.egresos += total;
            cur.balanceEfectivo -= total;
          }
          mapa.set(key, cur);
        });
      });

      // Mapa fecha → remanente de la Tarde (fondo para la Mañana del día siguiente)
      const fondoMapHist = new Map<string, number>();
      // Mapa fecha → remanente de la Mañana (fondo con el que arranca la Tarde del mismo día)
      const remanenteMañanaMap = new Map<string, number>();
      // Mapa fecha → aporte de la Mañana al sobre (para el total del día en la Tarde)
      const enviadoMañanaMap = new Map<string, number>();
      (arqueos as any[]).forEach((a: any) => {
        if (a.turno === 'Tarde') {
          const totalCajaTarde = calcularTotalCaja(a.conteos ?? {});
          const enviado = Number(a.monto_enviado_cc ?? 0);
          fondoMapHist.set(a.fecha, totalCajaTarde - enviado);
        } else if (a.turno === 'Mañana') {
          const totalCajaMañana = calcularTotalCaja(a.conteos ?? {});
          const enviado = Number(a.monto_enviado_cc ?? 0);
          remanenteMañanaMap.set(a.fecha, Math.max(0, totalCajaMañana - enviado));
          enviadoMañanaMap.set(a.fecha, enviado);
        }
      });
      const getPrevDate = (f: string) => {
        const d = new Date(`${f}T12:00:00-03:00`);
        d.setDate(d.getDate() - 1);
        return d.toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
      };

      const rows: HistorialRow[] = (arqueos as any[]).map((a: any) => {
        const ops = mapa.get(`${a.fecha}|${a.turno}`) ?? { ingresos: 0, egresos: 0, balanceEfectivo: 0 };
        const balance  = ops.balanceEfectivo;
        const totalCaja = calcularTotalCaja(a.conteos ?? {});
        const fondoInicial = a.turno === 'Mañana'
          ? (fondoMapHist.get(getPrevDate(a.fecha)) ?? 0)
          : (remanenteMañanaMap.get(a.fecha) ?? 0);
        return {
          id: a.id, fecha: a.fecha, turno: a.turno,
          conteos: a.conteos ?? {}, totalIngresos: ops.ingresos,
          totalEgresos: ops.egresos, balance,
          totalCaja, diferencia: (totalCaja - fondoInicial) - balance,
          monto_enviado_cc: a.monto_enviado_cc != null ? Number(a.monto_enviado_cc) : null,
          fondoInicial,
          enviadoMañanaMismoDia: enviadoMañanaMap.get(a.fecha) ?? 0,
        };
      });

      setHistorial(rows);
    } catch {
      showToast('Error al cargar historial de arqueos', 'error');
    } finally {
      setLoadingHist(false);
    }
  }, [showToast]);

  useEffect(() => { void cargarHistorial(); }, [cargarHistorial]);

  // ── Guardar ────────────────────────────────────────────────────────────────

  const guardarArqueo = async (turno: FanzolotoTurno): Promise<boolean> => {
    setSaving(turno);
    setConfirming(null);
    try {
      const conteos = counts[turno];
      const existing = turnos[turno].arqueo;

      const montoTurno = montoEnviadoCC[turno];
      const monto_enviado_cc = montoTurno
        ? parseFloat(montoTurno) || null
        : undefined;

      // No se puede enviar al sobre de Casa Central más que el efectivo contado en caja.
      if (monto_enviado_cc != null) {
        const totalCajaTurno = calcularTotalCaja(conteos);
        if (monto_enviado_cc > totalCajaTurno) {
          showToast(
            `No podés enviar más de ${formatCurrency(totalCajaTurno)} (Total en caja) a Casa Central`,
            'error',
          );
          setSaving(null);
          return false;
        }
      }

      if (existing) {
        const update: Record<string, unknown> = { conteos, updated_at: new Date().toISOString() };
        if (monto_enviado_cc !== undefined) update.monto_enviado_cc = monto_enviado_cc;
        const { error } = await (supabase as any)
          .from('fanzolato_arqueos')
          .update(update)
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const insert: Record<string, unknown> = { fecha, turno, conteos };
        if (monto_enviado_cc !== undefined) insert.monto_enviado_cc = monto_enviado_cc;
        const { error } = await (supabase as any)
          .from('fanzolato_arqueos')
          .insert(insert);
        if (error) throw error;
      }

      showToast('Arqueo guardado', 'success');
      await Promise.all([cargarDia(fecha), cargarHistorial()]);
      return true;
    } catch {
      showToast('Error al guardar arqueo', 'error');
      return false;
    } finally {
      setSaving(null);
    }
  };

  const eliminarArqueo = async (id: string) => {
    try {
      const { error } = await (supabase as any)
        .from('fanzolato_arqueos')
        .delete()
        .eq('id', id);
      if (error) throw error;
      showToast('Arqueo eliminado', 'success');
      await Promise.all([cargarDia(fecha), cargarHistorial()]);
    } catch {
      showToast('Error al eliminar arqueo', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmarCierre = async () => {
    if (!cierreModal) return;
    const turno = cierreModal;
    setCierreModal(null);
    const ok = await guardarArqueo(turno);
    if (ok) onCierreTurno?.(turno);
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 p-6">

      {/* Selector de fecha */}
      <div className="flex items-center gap-3">
        <label className="text-xs font-bold text-zinc-400">Fecha</label>
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        />
        <span className="text-sm text-zinc-500">{formatFechaDisplay(fecha)}</span>
      </div>

      {/* Cards de turnos */}
      <div className="space-y-8">
        {(turnoSesion ? [turnoSesion] : TURNOS).map((turno, idx) => {
          const td       = turnos[turno];
          const cts      = counts[turno];
          const totalCaja = calcularTotalCaja(cts);
          // Remanente que la Mañana deja para la Tarde (fondo con el que arranca la Tarde)
          const totalCajaMañana = calcularTotalCaja(counts.Mañana);
          const enviadoMañana = parseFloat(montoEnviadoCC.Mañana) || 0;
          const remanenteMañana = Math.max(0, totalCajaMañana - enviadoMañana);
          const fondoInicial = turno === 'Mañana' ? (fondoInicialMañana ?? 0) : remanenteMañana;
          const diferencia = (totalCaja - fondoInicial) - td.balance;
          const excedeCajaCC = (parseFloat(montoEnviadoCC[turno]) || 0) > totalCaja;
          const isDone    = !!td.arqueo;
          const isSaving  = saving === turno;
          const accent    = turno === 'Mañana' ? 'sky' : 'violet';

          return (
            <div key={turno}>
              {idx > 0 && (
                <div className="mb-8 flex items-center gap-4">
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
                  <span className="rounded-full border border-zinc-200 bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-400 dark:border-zinc-700 dark:bg-zinc-800">
                    Turno Tarde
                  </span>
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
                </div>
              )}
            <div
              className={`overflow-hidden rounded-lg border-2 bg-white dark:bg-zinc-900 ${
                isDone
                  ? turno === 'Mañana'
                    ? 'border-sky-300 dark:border-sky-700/50'
                    : 'border-violet-300 dark:border-violet-700/50'
                  : 'border-zinc-200 dark:border-zinc-700'
              }`}
            >
              {/* Card header */}
              <div className={`flex items-center justify-between px-5 py-4 ${
                turno === 'Mañana'
                  ? 'bg-sky-50 dark:bg-sky-900/20'
                  : 'bg-violet-50 dark:bg-violet-900/20'
              }`}>
                <div className="flex items-center gap-3">
                  <span className={`text-xl font-bold ${
                    turno === 'Mañana'
                      ? 'text-sky-700 dark:text-sky-300'
                      : 'text-violet-700 dark:text-violet-300'
                  }`}>
                    Turno {turno}
                  </span>
                  {isDone && (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                      <Check className="h-3 w-3" /> Realizado
                    </span>
                  )}
                  {!isDone && (td.totalIngresos > 0 || td.totalEgresos > 0) && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                      Pendiente
                    </span>
                  )}
                </div>
              </div>

              {td.loading ? (
                <div className="flex items-center justify-center py-10 text-zinc-400">Cargando...</div>
              ) : (
                <div className="p-5 space-y-5">
                  {/* Totales del turno */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-700 dark:bg-zinc-800">
                      <p className="text-[10px] font-bold text-zinc-400">Ingresos</p>
                      <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(td.totalIngresos)}
                      </p>
                    </div>
                    <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-700 dark:bg-zinc-800">
                      <p className="text-[10px] font-bold text-zinc-400">Egresos</p>
                      <p className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
                        {formatCurrency(td.totalEgresos)}
                      </p>
                    </div>
                    <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-zinc-700 dark:bg-zinc-800">
                      <p className="text-[10px] font-bold text-zinc-400">Efectivo</p>
                      <p className={`mt-1 text-xl font-bold ${
                        td.balance >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-orange-600 dark:text-orange-400'
                      }`}>
                        {formatCurrency(td.balance)}
                      </p>
                    </div>
                  </div>

                  {/* Conteo de billetes — mismo layout que reventa */}
                  <div className="rounded-lg border border-primary/20 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
                    <h3 className="mb-2 text-xs font-semibold tracking-[0.4em] text-zinc-500 dark:text-zinc-400">
                      Billetes
                    </h3>
                    <div className="grid gap-4 md:grid-cols-2">
                      {DENOMINACIONES_COLUMNAS.map((col, ci) => (
                        <div key={ci} className="space-y-2">
                          <div className="grid grid-cols-[74px_110px_80px_100px] items-center gap-2 text-[10px] font-semibold tracking-[0.3em] text-zinc-500 dark:text-zinc-400">
                            <span />
                            <span className="text-left">Billete</span>
                            <span className="text-left">Cantidad</span>
                            <span className="text-left">Subtotal</span>
                          </div>
                          {col.map((denom) => {
                            const cantidad = cts[denom] ?? 0;
                            const subtotal = denom * cantidad;
                            return (
                              <div key={denom} className="grid grid-cols-[74px_110px_80px_100px] items-center gap-2">
                                <div className="group flex items-center justify-center">
                                  <Image
                                    src={BILLETE_IMAGENES[denom]}
                                    alt={`Billete ${formatCurrency(denom)}`}
                                    width={72}
                                    height={30}
                                    className="h-[30px] w-[72px] rounded-md bg-white object-contain shadow-sm transition duration-200 ease-out group-hover:scale-125 group-hover:shadow-lg dark:bg-zinc-900"
                                  />
                                </div>
                                <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                                  {formatCurrency(denom)}
                                </div>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  className="input-field"
                                  value={cantidad === 0 ? '' : formatNumberInput(cantidad)}
                                  onChange={(e) => {
                                    const cleaned = parseNumberInput(e.target.value);
                                    const v = e.target.value === '' ? 0 : (cleaned < 0 ? 0 : Math.floor(cleaned));
                                    setCounts((prev) => ({ ...prev, [turno]: { ...prev[turno], [denom]: v } }));
                                  }}
                                />
                                <div className="text-sm font-medium text-zinc-900 dark:text-white">
                                  {formatCurrency(subtotal)}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    {/* Total + diferencia dentro del mismo card */}
                    <div className="mt-3 border-t border-primary/20 pt-3 dark:border-zinc-700">
                      <div className="flex items-center justify-between">
                        <span className="text-base font-bold text-zinc-900 dark:text-white">Total en caja:</span>
                        <span className="text-xl font-bold text-primary dark:text-primary-light">{formatCurrency(totalCaja)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                        <span>Efectivo esperado</span>
                        <span>{formatCurrency(td.balance)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span className="text-zinc-600 dark:text-zinc-400">Diferencia vs. Efectivo</span>
                        <span className={`font-semibold ${
                          Math.abs(diferencia) < 0.01
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : diferencia > 0
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-red-600 dark:text-red-400'
                        }`}>
                          {diferencia >= 0 ? '+' : ''}{formatCurrency(diferencia)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Aviso: la Tarde necesita el arqueo de la Mañana para su fondo inicial */}
                  {turno === 'Tarde' && !turnos.Mañana.arqueo && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700/50 dark:bg-amber-900/20">
                      <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
                        Falta el arqueo del turno Mañana
                      </p>
                      <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-500">
                        Sin el arqueo de la Mañana, el fondo inicial de la Tarde se toma como $0 y la diferencia puede salir mal. Cargá primero el arqueo de la Mañana.
                      </p>
                    </div>
                  )}

                  {/* Fondo inicial del turno */}
                  {turno === 'Mañana' && fondoInicialMañana !== null && fondoInicialMañana > 0 && (
                    <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-3 dark:border-sky-700/40 dark:bg-sky-900/20">
                      <p className="text-xs font-bold text-sky-600 dark:text-sky-400">Fondo inicial del turno</p>
                      <p className="mt-1 text-xl font-bold text-sky-700 dark:text-sky-300">{formatCurrency(fondoInicialMañana)}</p>
                      <p className="mt-0.5 text-xs text-sky-500 dark:text-sky-500">Remanente del turno Tarde del día anterior</p>
                    </div>
                  )}
                  {turno === 'Tarde' && remanenteMañana > 0 && (
                    <div className="rounded-md border border-violet-200 bg-violet-50 px-4 py-3 dark:border-violet-700/40 dark:bg-violet-900/20">
                      <p className="text-xs font-bold text-violet-600 dark:text-violet-400">Fondo inicial del turno</p>
                      <p className="mt-1 text-xl font-bold text-violet-700 dark:text-violet-300">{formatCurrency(remanenteMañana)}</p>
                      <p className="mt-0.5 text-xs text-violet-500 dark:text-violet-500">Remanente del turno Mañana de hoy</p>
                    </div>
                  )}

                  {/* Envío al sobre de Casa Central (ambos turnos) */}
                  {(() => {
                    const montoCC = parseFloat(montoEnviadoCC[turno]) || 0;
                    const excedeCaja = excedeCajaCC;
                    const esMañana = turno === 'Mañana';
                    const sugerido = Math.max(0, totalCaja - fondoInicial);
                    const isTouched = montoCCTouched[turno];
                    // Colores por turno para mantener la identidad visual de la card
                    const c = esMañana
                      ? {
                          box: 'border-sky-200 bg-sky-50 dark:border-sky-700/40 dark:bg-sky-900/20',
                          title: 'text-sky-600 dark:text-sky-400',
                          border: 'border-sky-200 focus:border-sky-500 dark:border-sky-700',
                        }
                      : {
                          box: 'border-violet-200 bg-violet-50 dark:border-violet-700/40 dark:bg-violet-900/20',
                          title: 'text-violet-600 dark:text-violet-400',
                          border: 'border-violet-200 focus:border-violet-500 dark:border-violet-700',
                        };
                    const tituloBloque = esMañana
                      ? 'Apartar para el sobre de Casa Central'
                      : 'Enviar sobre a Casa Central';
                    const labelRemanente = esMañana
                      ? 'Fondo para turno Tarde:'
                      : 'Fondo para turno Mañana (día siguiente):';
                    return (
                    <div className={`rounded-md border p-4 space-y-3 ${c.box}`}>
                      <p className={`text-xs font-bold ${c.title}`}>{tituloBloque}</p>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg font-bold text-zinc-400">$</span>
                        <input
                          type="number"
                          min="0"
                          max={totalCaja}
                          step="1"
                          placeholder="0"
                          value={montoEnviadoCC[turno]}
                          onChange={(e) => {
                            setMontoEnviadoCC((prev) => ({ ...prev, [turno]: e.target.value }));
                            setMontoCCTouched((prev) => ({ ...prev, [turno]: true }));
                          }}
                          className={`h-11 w-full rounded-xl border-2 bg-white pl-9 pr-4 text-sm font-bold text-zinc-800 focus:outline-none dark:bg-zinc-900 dark:text-zinc-100 ${
                            excedeCaja
                              ? 'border-rose-400 focus:border-rose-500 dark:border-rose-600'
                              : c.border
                          }`}
                        />
                      </div>
                      {/* Sugerencia automática: Total en caja − fondo inicial */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Sugerido (Total en caja − fondo inicial): <span className="font-semibold text-zinc-700 dark:text-zinc-300">{formatCurrency(sugerido)}</span>
                        </span>
                        {isTouched && (
                          <button
                            type="button"
                            onClick={() => {
                              setMontoEnviadoCC((prev) => ({ ...prev, [turno]: sugerido > 0 ? String(sugerido) : '' }));
                              setMontoCCTouched((prev) => ({ ...prev, [turno]: false }));
                            }}
                            className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              esMañana
                                ? 'border-sky-300 text-sky-700 hover:bg-sky-100 dark:border-sky-700 dark:text-sky-300 dark:hover:bg-sky-900/30'
                                : 'border-violet-300 text-violet-700 hover:bg-violet-100 dark:border-violet-700 dark:text-violet-300 dark:hover:bg-violet-900/30'
                            }`}
                          >
                            Usar sugerido
                          </button>
                        )}
                      </div>
                      {excedeCaja && (
                        <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                          No podés enviar más de {formatCurrency(totalCaja)} (Total en caja).
                        </p>
                      )}
                      {montoCC > 0 && !excedeCaja && (
                        <div className="flex items-center justify-between rounded-xl bg-white px-4 py-2.5 dark:bg-zinc-800">
                          <span className="text-sm text-zinc-600 dark:text-zinc-400">{labelRemanente}</span>
                          <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(Math.max(0, totalCaja - montoCC))}
                          </span>
                        </div>
                      )}
                      {/* En la Tarde: desglose del sobre (mañana + tarde = total a enviar) */}
                      {!esMañana && (montoCC > 0 || enviadoMañana > 0) && (
                        <div className="space-y-1.5 rounded-xl bg-white px-4 py-3 dark:bg-zinc-800">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-zinc-600 dark:text-zinc-400">Guardado en el sobre a la mañana:</span>
                            <span className="font-semibold text-zinc-700 dark:text-zinc-300">{formatCurrency(enviadoMañana)}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-zinc-600 dark:text-zinc-400">Se guarda ahora (tarde):</span>
                            <span className="font-semibold text-zinc-700 dark:text-zinc-300">{formatCurrency(montoCC)}</span>
                          </div>
                          <div className="flex items-center justify-between border-t border-zinc-200 pt-1.5 dark:border-zinc-700">
                            <span className="text-sm font-bold text-zinc-800 dark:text-zinc-100">Total a enviar a Casa Central:</span>
                            <span className="text-base font-bold text-violet-700 dark:text-violet-300">
                              {formatCurrency(enviadoMañana + montoCC)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                    );
                  })()}

                  {/* Botón guardar */}
                  {isFanzolato ? (
                    <button
                      type="button"
                      onClick={() => setCierreModal(turno)}
                      disabled={isSaving || excedeCajaCC || (td.totalIngresos === 0 && td.totalEgresos === 0 && !isDone)}
                      className={`flex w-full items-center justify-center gap-2 rounded-md py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        turno === 'Mañana'
                          ? 'bg-sky-600 hover:bg-sky-700 active:scale-[0.98]'
                          : 'bg-violet-600 hover:bg-violet-700 active:scale-[0.98]'
                      }`}
                    >
                      <LogOut className="h-4 w-4" />
                      {isSaving ? 'Guardando...' : 'Guardar y cerrar turno'}
                    </button>
                  ) : confirming === turno ? (
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setConfirming(null)}
                        className="flex-1 rounded-md border-2 border-zinc-200 py-3 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => guardarArqueo(turno)}
                        disabled={isSaving || excedeCajaCC}
                        className={`flex-1 rounded-md py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          turno === 'Mañana'
                            ? 'bg-sky-600 hover:bg-sky-700'
                            : 'bg-violet-600 hover:bg-violet-700'
                        }`}
                      >
                        {isSaving ? 'Guardando...' : 'Confirmar'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirming(turno)}
                      disabled={isSaving || excedeCajaCC || (td.totalIngresos === 0 && td.totalEgresos === 0 && !isDone)}
                      className={`w-full rounded-md py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        turno === 'Mañana'
                          ? 'bg-sky-600 hover:bg-sky-700 active:scale-[0.98]'
                          : 'bg-violet-600 hover:bg-violet-700 active:scale-[0.98]'
                      }`}
                    >
                      Guardar arqueo
                    </button>
                  )}
                  {isDeveloper && isDone && td.arqueo && (
                    <button
                      type="button"
                      onClick={() => setDeletingId(td.arqueo!.id)}
                      className="flex w-full items-center justify-center gap-2 rounded-md border-2 border-rose-200 py-2.5 text-sm font-bold text-rose-600 transition hover:bg-rose-50 dark:border-rose-800/50 dark:text-rose-400 dark:hover:bg-rose-900/20"
                    >
                      <Trash2 className="h-4 w-4" />
                      Eliminar arqueo
                    </button>
                  )}
                  {td.totalIngresos === 0 && td.totalEgresos === 0 && !isDone && (
                    <p className="text-center text-xs text-zinc-400">
                      Sin operaciones en este turno
                    </p>
                  )}
                </div>
              )}
            </div>
            </div>
          );
        })}
      </div>

      {/* Modal confirmación cierre de turno (solo fanzolato) */}
      {cierreModal && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-8 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              <div className="mb-5 flex items-center justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
                  <LogOut className="h-8 w-8 text-amber-600 dark:text-amber-400" />
                </div>
              </div>
              <h2 className="text-center text-xl font-bold text-zinc-900 dark:text-white">
                Cerrar turno {cierreModal}
              </h2>
              <p className="mt-2 text-center text-sm text-zinc-500 dark:text-zinc-400">
                ¿Seguro que deseas guardar el arqueo de caja y cerrar el turno?
              </p>
              <p className="mt-1 text-center text-xs text-zinc-400 dark:text-zinc-500">
                Tu sesión se cerrará y no podrás volver a ingresar hasta mañana.
              </p>
              <div className="mt-6 flex gap-3">
                <button
                  type="button"
                  onClick={() => setCierreModal(null)}
                  disabled={saving === cierreModal}
                  className="flex-1 rounded-md border-2 border-zinc-200 py-3 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarCierre}
                  disabled={saving === cierreModal}
                  className="flex-1 rounded-md bg-amber-500 py-3 text-sm font-bold text-white transition hover:bg-amber-600 active:scale-[0.98] disabled:opacity-60"
                >
                  {saving === cierreModal ? 'Guardando...' : 'Sí, cerrar turno'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal confirmación eliminar arqueo (solo developer) */}
      {deletingId && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-lg border border-zinc-200 bg-white p-8 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
              <div className="mb-5 flex items-center justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/30">
                  <Trash2 className="h-8 w-8 text-rose-600 dark:text-rose-400" />
                </div>
              </div>
              <h2 className="text-center text-xl font-bold text-zinc-900 dark:text-white">Eliminar arqueo</h2>
              <p className="mt-2 text-center text-sm text-zinc-500 dark:text-zinc-400">
                ¿Seguro que deseas eliminar este arqueo? Esta acción no se puede deshacer.
              </p>
              <div className="mt-6 flex gap-3">
                <button
                  type="button"
                  onClick={() => setDeletingId(null)}
                  className="flex-1 rounded-md border-2 border-zinc-200 py-3 text-sm font-bold text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => eliminarArqueo(deletingId)}
                  className="flex-1 rounded-md bg-rose-600 py-3 text-sm font-bold text-white transition hover:bg-rose-700 active:scale-[0.98]"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Historial */}
      <div>
        <h2 className="mb-3 text-sm font-bold text-zinc-400">
          Historial de arqueos
        </h2>

        {/* Filtros */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={filtroFecha}
            onChange={(e) => { setFiltroFecha(e.target.value); setSeleccionados(new Set()); }}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-700 focus:border-primary focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          />
          {filtroFecha && (
            <button
              type="button"
              onClick={() => { setFiltroFecha(''); setSeleccionados(new Set()); }}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
            >
              Todos los días
            </button>
          )}
          <div className="flex rounded-xl border border-zinc-200 bg-white overflow-hidden dark:border-zinc-700 dark:bg-zinc-900">
            {(['todos', 'Mañana', 'Tarde'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => { setFiltroTurno(t); setSeleccionados(new Set()); }}
                className={`px-3 py-1.5 text-xs font-semibold transition ${
                  filtroTurno === t
                    ? 'bg-primary text-white'
                    : 'text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                {t === 'todos' ? 'Todos' : t}
              </button>
            ))}
          </div>
          {seleccionados.size > 0 && (
            <button
              type="button"
              onClick={() => setSeleccionados(new Set())}
              className="ml-auto rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
            >
              Deseleccionar todo
            </button>
          )}
        </div>

        {/* Resumen de seleccionados */}
        {seleccionados.size > 0 && (() => {
          const filas = historial.filter((r) => seleccionados.has(r.id));
          const sumCaja = filas.reduce((a, r) => a + r.totalCaja, 0);
          const sumDif  = filas.reduce((a, r) => a + r.diferencia, 0);
          const sumIng  = filas.reduce((a, r) => a + r.totalIngresos, 0);
          const sumEgr  = filas.reduce((a, r) => a + r.totalEgresos, 0);
          return (
            <div className="mb-3 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 dark:bg-primary/10">
              <p className="mb-2 text-xs font-bold text-primary">
                {seleccionados.size} arqueo{seleccionados.size > 1 ? 's' : ''} seleccionado{seleccionados.size > 1 ? 's' : ''}
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
                <div><span className="text-zinc-500">Caja total</span><p className="font-bold text-zinc-800 dark:text-zinc-100">{formatCurrency(sumCaja)}</p></div>
                <div><span className="text-zinc-500">Ingresos</span><p className="font-bold text-emerald-600">{formatCurrency(sumIng)}</p></div>
                <div><span className="text-zinc-500">Egresos</span><p className="font-bold text-rose-600">{formatCurrency(sumEgr)}</p></div>
                <div><span className="text-zinc-500">Diferencia</span><p className={`font-bold ${sumDif >= 0 ? 'text-blue-600' : 'text-rose-600'}`}>{sumDif >= 0 ? '+' : ''}{formatCurrency(sumDif)}</p></div>
              </div>
            </div>
          );
        })()}

        {loadingHist ? (
          <div className="flex justify-center py-8 text-zinc-400">Cargando...</div>
        ) : historial.filter((r) =>
            (!filtroFecha || r.fecha === filtroFecha) &&
            (filtroTurno === 'todos' || r.turno === filtroTurno)
          ).length === 0 ? (
          <div className="rounded-md border-2 border-dashed border-zinc-200 py-10 text-center text-sm text-zinc-400 dark:border-zinc-700">
            Sin arqueos registrados
          </div>
        ) : (
          <div className="space-y-2">
            {historial
              .filter((r) =>
                (!filtroFecha || r.fecha === filtroFecha) &&
                (filtroTurno === 'todos' || r.turno === filtroTurno)
              )
              .map((row) => {
              const isOpen     = expandedId === row.id;
              const isSelected = seleccionados.has(row.id);
              const diff       = row.diferencia;
              const toggleSeleccion = (e: React.MouseEvent) => {
                e.stopPropagation();
                setSeleccionados((prev) => {
                  const next = new Set(prev);
                  if (next.has(row.id)) next.delete(row.id); else next.add(row.id);
                  return next;
                });
              };
              return (
                <div
                  className={`overflow-hidden rounded-md border transition ${
                    isSelected
                      ? 'border-primary/50 bg-primary/5 dark:bg-primary/10'
                      : 'border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : row.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  >
                    <span
                      role="checkbox"
                      aria-checked={isSelected}
                      onClick={toggleSeleccion}
                      className={`shrink-0 flex h-4 w-4 items-center justify-center rounded border transition ${
                        isSelected
                          ? 'border-primary bg-primary text-white'
                          : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-zinc-800'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      row.turno === 'Mañana'
                        ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400'
                        : 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400'
                    }`}>
                      {row.turno}
                    </span>
                    <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                      {formatFechaDisplay(row.fecha)}
                    </span>
                    <span className="ml-auto text-sm font-semibold text-zinc-500">
                      Caja: {formatCurrency(row.totalCaja)}
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                      Math.abs(diff) < 0.01
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                        : diff > 0
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
                    }`}>
                      {diff >= 0 ? '+' : ''}{formatCurrency(diff)}
                    </span>
                    {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />}
                  </button>

                  {isOpen && (
                    <div className="border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
                      <div className="grid grid-cols-3 gap-3 mb-3">
                        <div className="text-center">
                          <p className="text-[10px] font-bold text-zinc-400">Ingresos</p>
                          <p className="text-sm font-bold text-emerald-600">{formatCurrency(row.totalIngresos)}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-bold text-zinc-400">Egresos</p>
                          <p className="text-sm font-bold text-rose-600">{formatCurrency(row.totalEgresos)}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-bold text-zinc-400">Efectivo esperado</p>
                          <p className={`text-sm font-bold ${row.balance >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>
                            {formatCurrency(row.balance)}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        {DENOMINACIONES.filter((d) => (row.conteos[d] ?? 0) > 0).map((d) => (
                          <div key={d} className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
                            <span>{formatCurrency(d)} × {row.conteos[d]}</span>
                            <span className="font-semibold">{formatCurrency(d * (row.conteos[d] ?? 0))}</span>
                          </div>
                        ))}
                        {DENOMINACIONES.every((d) => !(row.conteos[d] ?? 0)) && (
                          <p className="text-xs text-zinc-400">Sin conteo de billetes</p>
                        )}
                      </div>
                      {row.fondoInicial > 0 && (
                        <div className="mt-3 flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800/50">
                          <span className="text-zinc-600 dark:text-zinc-400">
                            Fondo inicial ({row.turno === 'Mañana' ? 'remanente Tarde día anterior' : 'remanente Mañana de hoy'})
                          </span>
                          <span className="font-bold text-zinc-700 dark:text-zinc-300">{formatCurrency(row.fondoInicial)}</span>
                        </div>
                      )}
                      {row.turno === 'Mañana' && row.monto_enviado_cc != null && (
                        <div className="mt-3 space-y-1 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 dark:border-sky-700/40 dark:bg-sky-900/20">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-zinc-400">Apartado para el sobre (Casa Central)</span>
                            <span className="font-bold text-sky-700 dark:text-sky-300">{formatCurrency(row.monto_enviado_cc)}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-zinc-400">Remanente para turno Tarde</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(Math.max(0, row.totalCaja - row.monto_enviado_cc))}</span>
                          </div>
                        </div>
                      )}
                      {row.turno === 'Tarde' && row.monto_enviado_cc != null && (
                        <div className="mt-3 space-y-1 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 dark:border-violet-700/40 dark:bg-violet-900/20">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-zinc-400">Enviado a Casa Central (este turno)</span>
                            <span className="font-bold text-violet-700 dark:text-violet-300">{formatCurrency(row.monto_enviado_cc)}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-zinc-400">Total del sobre enviado (mañana + tarde)</span>
                            <span className="font-bold text-violet-700 dark:text-violet-300">{formatCurrency(row.enviadoMañanaMismoDia + row.monto_enviado_cc)}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-zinc-600 dark:text-zinc-400">Remanente para turno Mañana</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(Math.max(0, row.totalCaja - row.monto_enviado_cc))}</span>
                          </div>
                        </div>
                      )}
                      {isDeveloper && (
                        <button
                          type="button"
                          onClick={() => setDeletingId(row.id)}
                          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50 dark:border-rose-800/50 dark:text-rose-400 dark:hover:bg-rose-900/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Eliminar arqueo
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
