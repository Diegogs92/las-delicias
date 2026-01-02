'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { formatNumberInput, parseNumberInput, stripNonDigits } from '@/lib/format';

const STORAGE_KEY = 'lasdelicias-dev-orders';

type DevOrder = {
  id: string;
  clientName: string;
  items: string;
  notes: string;
  amount: number;
  createdAt: string;
};

const loadOrders = (): DevOrder[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as DevOrder[];
  } catch (error) {
    console.warn('No se pudieron cargar los datos del entorno de pruebas', error);
    return [];
  }
};

const persistOrders = (orders: DevOrder[]) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
};

export default function SandboxPage() {
  const [orders, setOrders] = useState<DevOrder[]>([]);
  const [form, setForm] = useState({ clientName: '', items: '', notes: '', amount: '' });

  useEffect(() => {
    setOrders(loadOrders());
  }, []);

  const summary = useMemo(() => {
    const totalAmount = orders.reduce((sum, order) => sum + order.amount, 0);
    const mostRecent = orders[0];
    return {
      totalAmount,
      totalOrders: orders.length,
      mostRecentClient: mostRecent ? mostRecent.clientName : null,
    };
  }, [orders]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedClient = form.clientName.trim();
    if (!trimmedClient) return;
    const amount = parseNumberInput(form.amount) || 0;
    const newOrder: DevOrder = {
      id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
      clientName: trimmedClient,
      items: form.items.trim(),
      notes: form.notes.trim(),
      amount,
      createdAt: new Date().toISOString(),
    };

    const updated = [newOrder, ...orders];
    setOrders(updated);
    persistOrders(updated);
    setForm({ clientName: '', items: '', notes: '', amount: '' });
  };

  const handleReset = () => {
    setOrders([]);
    persistOrders([]);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-[32px] border border-amber-400/60 bg-amber-50/80 p-6 text-amber-900 shadow-lg backdrop-blur dark:border-amber-300/60 dark:bg-amber-900/30">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-amber-600/70">Entorno de pruebas</p>
            <h1 className="mt-2 text-3xl font-semibold">Sandbox /dev (alias seguro)</h1>
            <p className="text-base text-amber-700/80">
              Todo lo que crees aquí se queda en tu navegador y nunca toca la base de datos real. Puedes experimentar con pedidos,
              notas y números sin riesgos ni efectos secundarios. Si quieres volver al sistema productivo, navega a otra ruta.
            </p>
          </div>
          <div className="rounded-2xl border border-dashed border-amber-600/60 px-5 py-3 text-xs font-semibold uppercase tracking-[0.4em] text-amber-700/90">
            /dev → sandbox/local
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-primary/15 bg-primary/5 p-5 text-center shadow-sm dark:border-primary/30 dark:bg-primary/10">
          <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/60">Órdenes simuladas</p>
          <p className="text-3xl font-bold text-primary-dark dark:text-white">{summary.totalOrders}</p>
          <p className="text-[11px] uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/50">datos locales</p>
        </div>
        <div className="rounded-3xl border border-primary/15 bg-primary/5 p-5 text-center shadow-sm dark:border-primary/30 dark:bg-primary/10">
          <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/60">Monto total</p>
          <p className="text-3xl font-bold text-primary-dark dark:text-white">
            ${summary.totalAmount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/50">sin impacto real</p>
        </div>
        <div className="rounded-3xl border border-primary/15 bg-primary/5 p-5 text-center shadow-sm dark:border-primary/30 dark:bg-primary/10">
          <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/60">Cliente más reciente</p>
          <p className="text-lg font-semibold text-primary-dark dark:text-white">
            {summary.mostRecentClient ?? 'Sin registros simulados'}
          </p>
        </div>
      </div>

      <section className="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <div className="rounded-3xl border border-border/80 bg-white/70 p-6 shadow-lg backdrop-blur dark:border-dark-border/80 dark:bg-dark-card/70">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/50">Crear orden</p>
              <h2 className="text-2xl font-semibold text-primary-dark dark:text-white">Formulario rápido</h2>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-full border border-rose-500/60 px-4 py-1 text-sm font-semibold text-rose-500 transition hover:bg-rose-500/10"
            >
              Limpiar datos
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold text-primary-dark dark:text-white">
              Cliente
              <input
                type="text"
                value={form.clientName}
                onChange={(event) => setForm((prev) => ({ ...prev, clientName: event.target.value }))}
                className="mt-1 w-full rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-primary-dark outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/40 dark:border-white/10 dark:bg-dark-bg dark:text-white"
                placeholder="Nombre completo"
              />
            </label>
            <label className="block text-sm font-semibold text-primary-dark dark:text-white">
              Items
              <textarea
                value={form.items}
                onChange={(event) => setForm((prev) => ({ ...prev, items: event.target.value }))}
                className="mt-1 h-20 w-full rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-primary-dark outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/40 dark:border-white/10 dark:bg-dark-bg dark:text-white"
                placeholder="Ej. 12 sándwiches de jamón"
              />
            </label>
            <label className="block text-sm font-semibold text-primary-dark dark:text-white">
              Monto estimado
              <input
                type="text"
                min={0}
                inputMode="numeric"
                pattern="[0-9]*"
                value={formatNumberInput(form.amount)}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, amount: stripNonDigits(event.target.value) }))
                }
                className="mt-1 w-full rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-primary-dark outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/40 dark:border-white/10 dark:bg-dark-bg dark:text-white"
                placeholder="Ej. 5000"
              />
            </label>
            <label className="block text-sm font-semibold text-primary-dark dark:text-white">
              Notas internas
              <input
                type="text"
                value={form.notes}
                onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
                className="mt-1 w-full rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-primary-dark outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/40 dark:border-white/10 dark:bg-dark-bg dark:text-white"
                placeholder="Ej. Pedir pan integral extra"
              />
            </label>
            <button
              type="submit"
              className="w-full rounded-2xl bg-gradient-to-r from-primary to-primary-dark px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:opacity-90"
            >
              Guardar en el entorno de pruebas
            </button>
          </form>
        </div>

        <div className="rounded-3xl border border-primary/20 bg-white/70 p-6 text-primary-dark shadow-lg backdrop-blur dark:border-primary/40 dark:bg-dark-card/60 dark:text-white lg:p-8">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold">Historial temporal</h2>
            <p className="text-xs uppercase tracking-[0.4em] text-primary-dark/60 dark:text-white/50">LocalStorage</p>
          </div>
          {orders.length === 0 ? (
            <p className="mt-4 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
              No hay registros todavía. Crea una orden y aparecerá aquí. Recuerda que son datos locales.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {orders.map((order) => (
                <li
                  key={order.id}
                  className="rounded-2xl border border-primary/15 bg-primary/5 p-4 shadow-sm transition hover:border-primary/60 dark:border-primary/30 dark:bg-primary/10"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-lg font-semibold text-primary-dark dark:text-white">{order.clientName}</p>
                    <span className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-white/60">Simulado</span>
                  </div>
                  <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">{order.items || 'Sin items detallados'}</p>
                  <div className="mt-2 flex items-center justify-between text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                    <span>Monto: ${order.amount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                    <span>{new Date(order.createdAt).toLocaleString('es-AR')}</span>
                  </div>
                  {order.notes && (
                    <p className="mt-2 rounded-2xl bg-white/80 px-3 py-1 text-xs font-medium text-primary-dark/70 shadow-inner dark:bg-dark-hover">
                      {order.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
