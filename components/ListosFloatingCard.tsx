'use client';

'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

const fetchListos = async () => {
  const { data, error } = await supabase
    .from('pedidos')
    .select('id, codigo, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro, sandwiches(*)')
    .eq('estado_pedido', 'Listo para entregar')
    .order('fecha_retiro', { ascending: true })
    .order('hora_retiro', { ascending: true })
    .limit(5);

  if (error) {
    console.error('ListosFloatingCard error:', error);
    return [];
  }

  return (data as Pedido[]) ?? [];
};

export default function ListosFloatingCard() {
  const [listos, setListos] = useState<Pedido[]>([]);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    let mounted = true;

    const refresh = async () => {
      const records = await fetchListos();
      if (mounted) setListos(records);
    };

    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, 6000);

    return () => {
      mounted = false;
      clearInterval(interval);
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
    <div className="pointer-events-none fixed left-4 top-1/2 z-40 flex -translate-y-1/2 flex-col gap-2">
      <div
        className="pointer-events-auto w-64 rounded-3xl border border-white/40 bg-white/90 px-3 py-2 shadow-2xl transition-all duration-500 dark:border-white/10 dark:bg-dark-card/90"
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-primary-dark/70 dark:text-dark-text-secondary">
            Listos para entregar
          </p>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-full border border-primary/20 px-2 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.4em] text-primary-dark shadow-sm"
          >
            {expanded ? 'Cerrar' : 'Abrir'}
          </button>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <p className="text-2xl font-black text-primary-dark dark:text-white">{listos.length} pedidos</p>
          <p className="text-sm text-primary-dark/60 dark:text-dark-text-secondary">
            {totalSandwiches.toLocaleString('es-AR')} sándwiches
          </p>
        </div>
        {expanded && (
          <div className="mt-3 space-y-1 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
            {listos.map((pedido) => (
              <div key={pedido.id} className="flex items-center justify-between">
                <span>{pedido.cliente?.apellido_nombre ?? 'Cliente'}</span>
                <span className="font-semibold">
                  {formatHoraRetiroDisplay(pedido.hora_retiro) ?? '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
