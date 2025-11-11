'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

const fetchListos = async () => {
  const { data, error } = await supabase
    .from('pedidos')
    .select('id, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro')
    .eq('estado_pedido', 'Listo para entregar')
    .order('fecha_retiro', { ascending: true })
    .order('hora_retiro', { ascending: true })
    .limit(4);

  if (error) {
    console.error('ListosFloatingCard error:', error);
    return [];
  }

  return (data as Pedido[]) ?? [];
};

export default function ListosFloatingCard() {
  const [listos, setListos] = useState<Pedido[]>([]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let mounted = true;
    void (async () => {
      if (!mounted) return;
      const records = await fetchListos();
      if (mounted) setListos(records);
    })();

    const interval = setInterval(async () => {
      const records = await fetchListos();
      if (mounted) setListos(records);
    }, 6000);

    const clock = setInterval(() => setNow(new Date()), 30_000);

    return () => {
      mounted = false;
      clearInterval(interval);
      clearInterval(clock);
    };
  }, []);

  const totalSandwiches = useMemo(
    () =>
      listos.reduce(
        (total, pedido) =>
          total + (pedido.sandwiches ?? []).reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0),
        0
      ),
    [listos]
  );

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-40 max-w-xs rounded-3xl bg-white/90 px-4 py-3 shadow-2xl transition-all duration-500 dark:bg-dark-card/90">
      <div className="pointer-events-auto space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-primary-dark/70 dark:text-dark-text-secondary">
          Listos para entregar
        </p>
        <p className="text-2xl font-black text-primary-dark dark:text-white">{listos.length} pedidos</p>
        <p className="text-sm text-primary-dark/70 dark:text-dark-text-secondary">
          {totalSandwiches.toLocaleString('es-AR')} sándwiches
        </p>
        <div className="space-y-1 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
          {listos.map((pedido) => (
            <div key={pedido.id} className="flex items-center justify-between">
              <span>{pedido.cliente?.apellido_nombre ?? 'Cliente'}</span>
              <span className="font-semibold">
                {formatHoraRetiroDisplay(pedido.hora_retiro) ?? '—'}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/40 dark:text-dark-text-secondary">
          actualizado {now.toLocaleTimeString('es-AR')}
        </p>
      </div>
    </div>
  );
}
