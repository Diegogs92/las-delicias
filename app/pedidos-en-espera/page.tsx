'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AlarmClock, ChefHat, RefreshCw, Timer, User } from 'lucide-react';
import type { Pedido } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

const STATUS_COLORS = [
  { max: 10, label: '0-10 min', className: 'bg-emerald-500', text: 'text-emerald-100' },
  { max: 20, label: '10-20 min', className: 'bg-amber-500', text: 'text-amber-100' },
  { max: 30, label: '20-30 min', className: 'bg-orange-500', text: 'text-orange-100' },
  { max: Infinity, label: '+30 min', className: 'bg-rose-500', text: 'text-rose-100' },
];

const formatTime = (value?: string | null) => {
  if (!value) return 'Sin horario';
  const display = formatHoraRetiroDisplay(value);
  return display || value.substring(0, 5);
};

const calcularMinutosRestantes = (pedido: Pedido) => {
  if (!pedido.fecha_retiro) return null;
  const hora = pedido.hora_retiro?.substring(0, 5) || '23:59';
  const fechaHora = new Date(`${pedido.fecha_retiro}T${hora}:00`);
  const ahora = new Date();
  const diff = fechaHora.getTime() - ahora.getTime();
  return Math.round(diff / 60000);
};

const getStatusBadge = (minutes: number | null) => {
  if (minutes === null) return STATUS_COLORS[0];
  const elapsed = Math.max(0, -minutes);
  return STATUS_COLORS.find((status) => elapsed <= status.max) ?? STATUS_COLORS.at(-1)!;
};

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
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPedidos = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('pedidos')
        .select('*, cliente:clientes(apellido_nombre)')
        .eq('en_espera', true)
        .neq('estado_pedido', 'Entregado')
        .order('fecha_retiro', { ascending: true })
        .order('hora_retiro', { ascending: true });

      if (error) {
        console.error('Error fetching pedidos en espera:', error);
        return;
      }

      setPedidos((data as Pedido[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPedidos();
    const intervalo = setInterval(() => void fetchPedidos(), 60_000);
    return () => clearInterval(intervalo);
  }, [fetchPedidos]);

  const nowString = new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date());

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
                Órdenes pendientes: {pedidos.length}
              </p>
            </div>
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
              <button
                type="button"
                onClick={() => void fetchPedidos()}
                className="inline-flex items-center gap-2 rounded-full bg-primary text-white px-4 py-2 text-sm font-semibold shadow hover:bg-primary-dark"
                disabled={loading}
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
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

        {pedidos.length === 0 ? (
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
            {pedidos.map((pedido) => {
              const minutos = calcularMinutosRestantes(pedido);
              const badge = getStatusBadge(minutos);
              const elapsedLabel =
                minutos === null
                  ? 'Sin horario'
                  : minutos >= 0
                    ? `${Math.abs(minutos)} min`
                    : `${Math.abs(minutos)} min`;

              return (
                <article
                  key={pedido.id}
                  className="rounded-3xl border border-primary/20 bg-white/95 p-5 shadow-xl transition hover:shadow-2xl dark:border-dark-border dark:bg-dark-card"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-primary-dark/60 dark:text-dark-text-secondary">
                        Pedido
                      </p>
                      <h2 className="text-3xl font-extrabold text-primary-dark dark:text-white">
                        #{pedido.codigo ?? pedido.id.slice(0, 4).toUpperCase()}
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
                      {elapsedLabel}
                    </div>
                  </div>
                  <div className="mt-3 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    <p>{formatFecha(pedido.fecha_retiro)}</p>
                    <p>Turno: {formatTime(pedido.hora_retiro)}</p>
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
    </div>
  );
}
