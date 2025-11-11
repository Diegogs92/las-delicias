'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { AlarmClock, ChefHat, Timer, User, Sandwich, Tv, CheckCircle } from 'lucide-react';
import type { Pedido } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';
import { subscribeListaEsperaRefresh } from '@/lib/listaEsperaEvents';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';

const STATUS_COLORS = [
  { max: 10, label: '0-10 min', className: 'bg-emerald-500', text: 'text-emerald-100' },
  { max: 20, label: '10-20 min', className: 'bg-amber-500', text: 'text-amber-100' },
  { max: 30, label: '20-30 min', className: 'bg-orange-500', text: 'text-orange-100' },
  { max: Infinity, label: '+30 min', className: 'bg-rose-500', text: 'text-rose-100' },
];

const WAITLIST_REMOVAL_ANIMATION_MS = 420;
const WAITLIST_HIGHLIGHT_ANIMATION_MS = 1100;

const formatTime = (value?: string | null) => {
  if (!value) return 'Sin horario';
  const display = formatHoraRetiroDisplay(value);
  return display || value.substring(0, 5);
};

const formatFechaBonita = (fecha?: string | null) => {
  if (!fecha) return 'Sin fecha';
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return fecha;
  }
};

const contarSandwiches = (pedido: Pedido) =>
  (pedido.sandwiches ?? []).reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0);

const calcularMinutosEnEspera = (pedido: Pedido, referenceDate: Date) => {
  const base =
    pedido.updated_at ??
    pedido.created_at ??
    pedido.fecha_pago_sena ??
    new Date().toISOString();
  const fechaBase = new Date(base);
  const ahora = referenceDate;
  return Math.max(0, Math.round((ahora.getTime() - fechaBase.getTime()) / 60000));
};

const getStatusBadge = (minutes: number) =>
  STATUS_COLORS.find((status) => minutes <= status.max) ?? STATUS_COLORS.at(-1)!;

const formatFecha = (fecha?: string | null) => {
  if (!fecha) return 'Sin fecha';
  try {
    return new Date(`${fecha}T00:00:00`).toLocaleDateString('es-AR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return fecha;
  }
};

export default function PedidosEnEsperaPage() {
  const searchParams = useSearchParams();
  const vistaActual = searchParams.get('vista')?.toLowerCase();
  const esVistaTv = vistaActual === 'tv';
  const [rawPedidos, setRawPedidos] = useState<Pedido[]>([]);
  const [displayedPedidos, setDisplayedPedidos] = useState<Pedido[]>([]);
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());
  const [listos, setListos] = useState<Pedido[]>([]);
  const [listosLoading, setListosLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const removalTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const highlightTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const fetchPedidos = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, cliente:clientes(apellido_nombre), sandwiches(*)')
        .eq('en_espera', true)
        .neq('estado_pedido', 'Entregado')
        .order('updated_at', { ascending: true });

      if (error) {
        console.error('Error fetching pedidos en espera:', error);
        return;
      }

      const next = (data as Pedido[]) ?? [];
      setRawPedidos(next);
      setDisplayedPedidos((prev) => {
        if (prev.length === 0) {
          return next;
        }
        const prevIds = new Set(prev.map((p) => p.id));
        const nextIds = new Set(next.map((p) => p.id));
        const removed = prev.filter((p) => !nextIds.has(p.id)).map((p) => p.id);
        const added = next.filter((p) => !prevIds.has(p.id)).map((p) => p.id);

        if (removed.length > 0) {
          setRemovingIds(new Set(removed));
          if (removalTimeoutRef.current) clearTimeout(removalTimeoutRef.current);
          removalTimeoutRef.current = setTimeout(() => {
            setRemovingIds(new Set());
            setDisplayedPedidos(next);
          }, WAITLIST_REMOVAL_ANIMATION_MS);
          return prev;
        }

        if (added.length > 0) {
          setHighlightIds(new Set(added));
          if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
          highlightTimeoutRef.current = setTimeout(() => setHighlightIds(new Set()), WAITLIST_HIGHLIGHT_ANIMATION_MS);
        }

        return next;
      });
    } catch (error) {
      console.error('Error general pedidos en espera:', error);
    }
  }, []);

  const fetchListos = useCallback(async () => {
    setListosLoading(true);
    try {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, cliente:clientes(apellido_nombre), sandwiches(*)')
        .eq('estado_pedido', 'Listo para entregar')
        .order('fecha_retiro', { ascending: true })
        .order('hora_retiro', { ascending: true });

      if (error) {
        console.error('Error fetching listos para entregar:', error);
        return;
      }

      setListos((data as Pedido[]) ?? []);
    } catch (err) {
      console.error('Error fetching listos para entregar:', err);
    } finally {
      setListosLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPedidos();
    void fetchListos();
    const clockInterval = setInterval(() => setNow(new Date()), 30_000);
    const refreshInterval = setInterval(() => {
      void fetchPedidos();
      void fetchListos();
    }, 4000);
    return () => {
      clearInterval(clockInterval);
      clearInterval(refreshInterval);
    };
  }, [fetchPedidos, fetchListos]);

  useEffect(() => {
    return () => {
      if (removalTimeoutRef.current) clearTimeout(removalTimeoutRef.current);
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const shouldRefetch = (payload: RealtimePostgresChangesPayload<Pedido>) => {
      const nuevo = payload.new as Pedido | null;
      const anterior = payload.old as Pedido | null;
      return Boolean(nuevo?.en_espera) || Boolean(anterior?.en_espera);
    };

    const channel = supabase
      .channel('pedidos-en-espera-kds')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          if (shouldRefetch(payload as RealtimePostgresChangesPayload<Pedido>)) {
            void fetchPedidos();
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPedidos]);

  useEffect(() => {
    return subscribeListaEsperaRefresh(() => {
      void fetchPedidos();
    });
  }, [fetchPedidos]);

  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) {
        void fetchPedidos();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetchPedidos]);

  const nowString = useMemo(
    () =>
      new Intl.DateTimeFormat('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(now),
    [now]
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-light/20 via-white to-primary-light/10 dark:from-dark-bg dark:via-dark-card dark:to-dark-bg px-4 py-6 text-primary-dark dark:text-white">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <header className="rounded-3xl bg-white/90 p-6 shadow-xl dark:bg-dark-card">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm uppercase tracking-widest text-primary-dark/70 dark:text-dark-text-secondary">
                Cocina
              </p>
              <h1 className="text-4xl font-extrabold tracking-tight text-primary-dark dark:text-white">
                Pedidos en espera
              </h1>
              <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary mt-1">
                Órdenes pendientes: {rawPedidos.length}
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 text-right sm:w-auto sm:items-end">
              <div className="flex flex-col items-end gap-2 text-right">
                <p className="text-3xl font-bold">{nowString}</p>
                <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                  {new Date().toLocaleDateString('es-AR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              </div>
              {!esVistaTv && (
                <Link
                  href="/pedidos-en-espera?vista=tv"
                  target="_blank"
                  rel="noopener noreferrer"
                  prefetch={false}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-white hover:text-emerald-600 dark:border-emerald-900/40 dark:bg-emerald-900/30 dark:text-emerald-200 sm:w-auto"
                >
                  <Tv className="h-4 w-4" />
                  Ir a vista de TV
                </Link>
              )}
            </div>
          </div>
        </header>

        <section className="rounded-3xl bg-white/95 p-4 shadow-lg dark:bg-dark-card">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              {STATUS_COLORS.map((status) => (
                <div key={status.label} className="flex items-center gap-2 text-sm font-medium">
                  <span className={`h-4 w-4 rounded-full ${status.className}`} />
                  <span className="text-primary-dark dark:text-dark-text">{status.label}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              <Timer className="h-4 w-4" />
              El color indica cuántos minutos lleva esperando cada pedido.
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-3xl border border-emerald-200 bg-white/95 p-4 shadow-xl dark:border-emerald-900/30 dark:bg-dark-card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CheckCircle className="h-6 w-6 text-emerald-600" />
              <div>
                <h2 className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">Listos para entregar</h2>
                <p className="text-xs uppercase tracking-[0.3em] text-emerald-700/70">Cola de retiro</p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-600/10 px-4 py-1 text-base font-semibold text-emerald-700">
              {listosLoading ? 'Cargando...' : `${listos.length} pedido${listos.length === 1 ? '' : 's'}`}
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {listosLoading ? (
              <p className="rounded-2xl border border-dashed border-emerald-300 px-4 py-6 text-center text-sm text-emerald-700 dark:text-emerald-200">
                Cargando pedidos listos para entrega…
              </p>
            ) : listos.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-emerald-300 px-4 py-6 text-center text-sm text-emerald-700 dark:text-emerald-200">
                Aún no hay pedidos listos esperando retiro.
              </p>
            ) : (
              listos.map((pedido) => (
                <div
                  key={pedido.id}
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 shadow-sm dark:border-emerald-900/40 dark:bg-emerald-900/20"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-lg font-bold">
                      {formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`)}
                    </p>
                    <span className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
                      {formatHoraRetiroDisplay(pedido.hora_retiro) ?? 'Sin horario'}
                    </span>
                  </div>
                  <p className="text-base text-emerald-800/80">
                    {pedido.cliente?.apellido_nombre ?? 'Cliente sin nombre'}
                  </p>
                  <p className="text-sm text-emerald-800/70">
                    {formatFechaBonita(pedido.fecha_retiro)} • {contarSandwiches(pedido)} sándwiches
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        {displayedPedidos.length === 0 ? (
          <div className="rounded-3xl bg-white/90 p-10 text-center shadow-lg dark:bg-dark-card">
            <ChefHat className="mx-auto h-16 w-16 text-primary dark:text-dark-accent" />
            <h2 className="mt-4 text-2xl font-bold text-primary-dark dark:text-white">
              No hay pedidos en lista de espera
            </h2>
            <p className="mt-2 text-primary-dark/70 dark:text-dark-text-secondary">
              Cuando llegue un cliente antes de que su pedido esté listo, aparecerá aquí.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {displayedPedidos.map((pedido) => {
              const minutos = calcularMinutosEnEspera(pedido, now);
              const badge = getStatusBadge(minutos);
              const totalSandwiches = (pedido.sandwiches ?? []).reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0);

              return (
                <article
                  key={pedido.id}
                  className={`rounded-3xl border border-primary/20 bg-white/95 p-5 shadow-xl transition dark:border-dark-border dark:bg-dark-card ${
                    removingIds.has(pedido.id)
                      ? 'animate-fade-out opacity-0'
                      : highlightIds.has(pedido.id)
                        ? 'animate-green-pulse'
                        : 'hover:shadow-2xl'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                        Pedido
                      </p>
                      <h2 className="text-3xl font-extrabold text-primary-dark dark:text-white">
                        {formatCodigoDisplay(pedido.codigo, `#${pedido.id.slice(0, 4).toUpperCase()}`)}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                        <User className="h-4 w-4" />
                        {pedido.cliente?.apellido_nombre ?? 'Cliente sin nombre'}
                      </p>
                    </div>
                    <div
                      className={`flex flex-col items-center rounded-2xl px-3 py-2 text-xs font-semibold text-white ${badge.className}`}
                    >
                      <AlarmClock className="mb-1 h-4 w-4" />
                      {`${minutos} min`}
                    </div>
                  </div>
                  <div className="mt-3 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    <p>{formatFecha(pedido.fecha_retiro)}</p>
                    <p>Turno: {formatTime(pedido.hora_retiro)}</p>
                  </div>
                  <div className="mt-4 flex items-center gap-3 rounded-2xl bg-primary-light/30 px-4 py-3 text-primary-dark dark:bg-dark-hover dark:text-white">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/80 text-primary dark:bg-dark-card">
                      <Sandwich className="h-7 w-7" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                        Total sándwiches
                      </p>
                      <p className="text-4xl font-black leading-tight">{totalSandwiches.toLocaleString('es-AR')}</p>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2 rounded-2xl bg-primary-light/20 p-3 dark:bg-dark-hover">
                    {(pedido.sandwiches ?? []).map((item) => (
                      <div
                        key={`${pedido.id}-${item.variedad}-${item.tipo_pan}`}
                        className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2 text-sm font-semibold text-primary-dark dark:bg-dark-card dark:text-dark-text"
                      >
                        <span>
                          {item.variedad}
                          {item.tipo_pan ? ` · ${item.tipo_pan}` : ''}
                        </span>
                        <span className="text-primary">
                          x{item.cantidad}
                        </span>
                      </div>
                    ))}
                    {(pedido.sandwiches?.length ?? 0) === 0 && (
                      <p className="rounded-xl bg-white/80 px-3 py-2 text-sm text-primary-dark/70 dark:bg-dark-card dark:text-dark-text">
                        Sin variedades cargadas
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      <style jsx global>{`
        @keyframes kds-fade-out {
          0% {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0px);
          }
          45% {
            opacity: 0.85;
            transform: translateY(-4px) scale(0.995);
            filter: blur(0px);
          }
          100% {
            opacity: 0;
            transform: translateY(16px) scale(0.96);
            filter: blur(6px);
          }
        }
        @keyframes kds-green-pulse {
          0% {
            box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.4);
            transform: translateZ(0) scale(0.985);
          }
          55% {
            box-shadow: 0 20px 25px -15px rgba(16, 185, 129, 0.35);
            transform: translateZ(0) scale(1.02);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
            transform: translateZ(0) scale(1);
          }
        }
        .animate-fade-out {
          animation: kds-fade-out 0.42s cubic-bezier(0.2, 0.8, 0.4, 1) forwards;
        }
        .animate-green-pulse {
          animation: kds-green-pulse 1.1s cubic-bezier(0.25, 0.8, 0.25, 1);
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-fade-out,
          .animate-green-pulse {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
