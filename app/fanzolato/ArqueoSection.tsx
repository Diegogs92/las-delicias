'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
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

const formatMoneda = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(n);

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
}

interface Props {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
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

export function ArqueoSection({ showToast }: Props) {
  const [fecha, setFecha] = useState(todayLocal);
  const [turnos, setTurnos] = useState<Record<FanzolotoTurno, TurnoResumen>>({
    Mañana: emptyTurno(),
    Tarde:  emptyTurno(),
  });
  const [counts, setCounts] = useState<Record<FanzolotoTurno, ArqueoCounts>>({
    Mañana: emptyCounts(),
    Tarde:  emptyCounts(),
  });
  const [saving, setSaving]       = useState<FanzolotoTurno | null>(null);
  const [confirming, setConfirming] = useState<FanzolotoTurno | null>(null);
  const [historial, setHistorial] = useState<HistorialRow[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // ── Cargar día ─────────────────────────────────────────────────────────────

  const cargarDia = useCallback(async (f: string) => {
    setTurnos({ Mañana: emptyTurno(true), Tarde: emptyTurno(true) });

    try {
      const { start, end } = getDateRange(f);

      const [opsRes, arqueosRes] = await Promise.all([
        (supabase as any)
          .from('fanzolato_operaciones')
          .select('tipo, turno, importe')
          .gte('created_at', start)
          .lte('created_at', end),
        (supabase as any)
          .from('fanzolato_arqueos')
          .select('id, turno, conteos')
          .eq('fecha', f),
      ]);

      if (opsRes.error) throw opsRes.error;
      if (arqueosRes.error) throw arqueosRes.error;

      const result: Record<FanzolotoTurno, TurnoResumen> = {
        Mañana: emptyTurno(),
        Tarde:  emptyTurno(),
      };

      (opsRes.data ?? []).forEach((op: any) => {
        const t = op.turno as FanzolotoTurno;
        if (!result[t]) return;
        if (op.tipo === 'ingreso') result[t].totalIngresos += Number(op.importe);
        else                       result[t].totalEgresos  += Number(op.importe);
      });
      TURNOS.forEach((t) => { result[t].balance = result[t].totalIngresos - result[t].totalEgresos; });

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

  // ── Historial ──────────────────────────────────────────────────────────────

  const cargarHistorial = useCallback(async () => {
    setLoadingHist(true);
    try {
      const { data: arqueos, error } = await (supabase as any)
        .from('fanzolato_arqueos')
        .select('id, fecha, turno, conteos')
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
            .select('tipo, turno, importe, created_at')
            .gte('created_at', start)
            .lte('created_at', end);
        })
      );

      const mapa = new Map<string, { ingresos: number; egresos: number }>();
      opsResultados.forEach((res: any, i: number) => {
        const f = fechasUnicas[i];
        (res.data ?? []).forEach((op: any) => {
          const key = `${f}|${op.turno}`;
          const cur = mapa.get(key) ?? { ingresos: 0, egresos: 0 };
          if (op.tipo === 'ingreso') cur.ingresos += Number(op.importe);
          else cur.egresos += Number(op.importe);
          mapa.set(key, cur);
        });
      });

      const rows: HistorialRow[] = (arqueos as any[]).map((a: any) => {
        const ops = mapa.get(`${a.fecha}|${a.turno}`) ?? { ingresos: 0, egresos: 0 };
        const balance  = ops.ingresos - ops.egresos;
        const totalCaja = calcularTotalCaja(a.conteos ?? {});
        return {
          id: a.id, fecha: a.fecha, turno: a.turno,
          conteos: a.conteos ?? {}, totalIngresos: ops.ingresos,
          totalEgresos: ops.egresos, balance,
          totalCaja, diferencia: totalCaja - balance,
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

  const guardarArqueo = async (turno: FanzolotoTurno) => {
    setSaving(turno);
    setConfirming(null);
    try {
      const conteos = counts[turno];
      const existing = turnos[turno].arqueo;

      if (existing) {
        const { error } = await (supabase as any)
          .from('fanzolato_arqueos')
          .update({ conteos, updated_at: new Date().toISOString() })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any)
          .from('fanzolato_arqueos')
          .insert({ fecha, turno, conteos });
        if (error) throw error;
      }

      showToast('Arqueo guardado', 'success');
      await Promise.all([cargarDia(fecha), cargarHistorial()]);
    } catch {
      showToast('Error al guardar arqueo', 'error');
    } finally {
      setSaving(null);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 p-6">

      {/* Selector de fecha */}
      <div className="flex items-center gap-3">
        <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Fecha</label>
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        />
        <span className="text-sm text-slate-500">{formatFechaDisplay(fecha)}</span>
      </div>

      {/* Cards de turnos */}
      <div className="space-y-8">
        {TURNOS.map((turno, idx) => {
          const td       = turnos[turno];
          const cts      = counts[turno];
          const totalCaja = calcularTotalCaja(cts);
          const diferencia = totalCaja - td.balance;
          const isDone    = !!td.arqueo;
          const isSaving  = saving === turno;
          const accent    = turno === 'Mañana' ? 'sky' : 'violet';

          return (
            <div key={turno}>
              {idx > 0 && (
                <div className="mb-8 flex items-center gap-4">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                  <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-widest text-slate-400 dark:border-slate-700 dark:bg-slate-800">
                    Turno Tarde
                  </span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                </div>
              )}
            <div
              className={`overflow-hidden rounded-3xl border-2 bg-white dark:bg-slate-900 ${
                isDone
                  ? turno === 'Mañana'
                    ? 'border-sky-300 dark:border-sky-700/50'
                    : 'border-violet-300 dark:border-violet-700/50'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              {/* Card header */}
              <div className={`flex items-center justify-between px-5 py-4 ${
                turno === 'Mañana'
                  ? 'bg-sky-50 dark:bg-sky-900/20'
                  : 'bg-violet-50 dark:bg-violet-900/20'
              }`}>
                <div className="flex items-center gap-3">
                  <span className={`text-xl font-black ${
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
                <div className="flex items-center justify-center py-10 text-slate-400">Cargando...</div>
              ) : (
                <div className="p-5 space-y-5">
                  {/* Totales del turno */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-700 dark:bg-slate-800">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Ingresos</p>
                      <p className="mt-1 text-sm font-black text-emerald-600 dark:text-emerald-400">
                        {formatMoneda(td.totalIngresos)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-700 dark:bg-slate-800">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Egresos</p>
                      <p className="mt-1 text-sm font-black text-rose-600 dark:text-rose-400">
                        {formatMoneda(td.totalEgresos)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-700 dark:bg-slate-800">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Balance</p>
                      <p className={`mt-1 text-sm font-black ${
                        td.balance >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-orange-600 dark:text-orange-400'
                      }`}>
                        {formatMoneda(td.balance)}
                      </p>
                    </div>
                  </div>

                  {/* Conteo de billetes */}
                  <div>
                    <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">
                      Conteo de billetes
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {DENOMINACIONES_COLUMNAS.map((col, ci) => (
                        <div key={ci} className="space-y-2">
                          {col.map((denom) => (
                            <div key={denom} className="flex items-center gap-3">
                              <div className="h-8 w-14 shrink-0 overflow-hidden rounded-md">
                                <Image
                                  src={BILLETE_IMAGENES[denom]}
                                  alt={`$${denom}`}
                                  width={56}
                                  height={32}
                                  className="h-full w-full object-cover"
                                  unoptimized
                                />
                              </div>
                              <span className="w-16 shrink-0 text-right text-xs font-bold text-slate-600 dark:text-slate-300">
                                {formatMoneda(denom)}
                              </span>
                              <span className="text-xs text-slate-400">×</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={cts[denom] ?? 0}
                                onChange={(e) => {
                                  const v = Math.max(0, parseInt(e.target.value, 10) || 0);
                                  setCounts((prev) => ({
                                    ...prev,
                                    [turno]: { ...prev[turno], [denom]: v },
                                  }));
                                }}
                                className="h-9 w-20 rounded-xl border border-slate-200 bg-white text-center text-sm font-bold text-slate-800 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                              <span className="min-w-[80px] text-right text-xs font-semibold text-slate-500 dark:text-slate-400">
                                = {formatMoneda(denom * (cts[denom] ?? 0))}
                              </span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Resumen de diferencia */}
                  <div className={`rounded-2xl border-2 p-4 ${
                    Math.abs(diferencia) < 0.01
                      ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-700/50 dark:bg-emerald-900/20'
                      : Math.abs(diferencia) <= 500
                        ? 'border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-900/20'
                        : 'border-rose-300 bg-rose-50 dark:border-rose-700/50 dark:bg-rose-900/20'
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-6 text-sm">
                          <span className="text-slate-500 dark:text-slate-400">Total en caja</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{formatMoneda(totalCaja)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-6 text-sm">
                          <span className="text-slate-500 dark:text-slate-400">Balance esperado</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{formatMoneda(td.balance)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-6 border-t border-current/10 pt-2 text-sm">
                          <span className="font-bold text-slate-700 dark:text-slate-200">Diferencia</span>
                          <span className={`text-lg font-black ${
                            Math.abs(diferencia) < 0.01
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : diferencia > 0
                                ? 'text-blue-700 dark:text-blue-400'
                                : 'text-rose-700 dark:text-rose-400'
                          }`}>
                            {diferencia >= 0 ? '+' : ''}{formatMoneda(diferencia)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Botón guardar */}
                  {confirming === turno ? (
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setConfirming(null)}
                        className="flex-1 rounded-2xl border-2 border-slate-200 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => guardarArqueo(turno)}
                        disabled={isSaving}
                        className={`flex-1 rounded-2xl py-3 text-sm font-bold text-white transition ${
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
                      disabled={isSaving || (td.totalIngresos === 0 && td.totalEgresos === 0 && !isDone)}
                      className={`w-full rounded-2xl py-3 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        turno === 'Mañana'
                          ? 'bg-sky-600 hover:bg-sky-700 active:scale-[0.98]'
                          : 'bg-violet-600 hover:bg-violet-700 active:scale-[0.98]'
                      }`}
                    >
                      {isDone ? 'Actualizar arqueo' : 'Guardar arqueo'}
                    </button>
                  )}
                  {td.totalIngresos === 0 && td.totalEgresos === 0 && !isDone && (
                    <p className="text-center text-xs text-slate-400">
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

      {/* Historial */}
      <div>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-slate-400">
          Historial de arqueos
        </h2>
        {loadingHist ? (
          <div className="flex justify-center py-8 text-slate-400">Cargando...</div>
        ) : historial.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 py-10 text-center text-sm text-slate-400 dark:border-slate-700">
            Sin arqueos registrados
          </div>
        ) : (
          <div className="space-y-2">
            {historial.map((row) => {
              const isOpen = expandedId === row.id;
              const diff   = row.diferencia;
              const turnoColor = row.turno === 'Mañana' ? 'sky' : 'violet';
              return (
                <div
                  key={row.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : row.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      row.turno === 'Mañana'
                        ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400'
                        : 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400'
                    }`}>
                      {row.turno}
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {formatFechaDisplay(row.fecha)}
                    </span>
                    <span className="ml-auto text-sm font-semibold text-slate-500">
                      Caja: {formatMoneda(row.totalCaja)}
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                      Math.abs(diff) < 0.01
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                        : diff > 0
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
                    }`}>
                      {diff >= 0 ? '+' : ''}{formatMoneda(diff)}
                    </span>
                    {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                      <div className="grid grid-cols-3 gap-3 mb-3">
                        <div className="text-center">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Ingresos</p>
                          <p className="text-sm font-black text-emerald-600">{formatMoneda(row.totalIngresos)}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Egresos</p>
                          <p className="text-sm font-black text-rose-600">{formatMoneda(row.totalEgresos)}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Balance</p>
                          <p className={`text-sm font-black ${row.balance >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>
                            {formatMoneda(row.balance)}
                          </p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        {DENOMINACIONES.filter((d) => (row.conteos[d] ?? 0) > 0).map((d) => (
                          <div key={d} className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                            <span>{formatMoneda(d)} × {row.conteos[d]}</span>
                            <span className="font-semibold">{formatMoneda(d * (row.conteos[d] ?? 0))}</span>
                          </div>
                        ))}
                        {DENOMINACIONES.every((d) => !(row.conteos[d] ?? 0)) && (
                          <p className="text-xs text-slate-400">Sin conteo de billetes</p>
                        )}
                      </div>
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
