'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';

const fetchListos = async () => {
  const { data, error } = await supabase
    .from('pedidos')
    .select('id, codigo, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro, sandwiches(*)')
    .eq('estado_pedido', 'Listo para entregar')
    .order('fecha_retiro', { ascending: true })
    .order('hora_retiro', { ascending: true });

  if (error) {
    console.error('ListosFloatingCard error:', error);
    return [];
  }

  return (data as Pedido[]) ?? [];
};

export default function ListosFloatingCard() {
  const pathname = usePathname();
  const [listos, setListos] = useState<Pedido[]>([]);
  const [expanded, setExpanded] = useState(true);
  const mountedRef = useRef(false);

  const refreshListos = useCallback(async () => {
    const records = await fetchListos();
    if (mountedRef.current) {
      setListos(records);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refreshListos();

    const interval = setInterval(() => {
      void refreshListos();
    }, 6000);

    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [refreshListos]);

  useEffect(() => {
    const shouldRefresh = (payload: RealtimePostgresChangesPayload<Pedido>) => {
      const nuevo = payload.new as Pedido | null;
      const anterior = payload.old as Pedido | null;
      const nuevoListo = nuevo?.estado_pedido === 'Listo para entregar';
      const anteriorListo = anterior?.estado_pedido === 'Listo para entregar';
      return nuevoListo || anteriorListo;
    };

    const channel = supabase
      .channel('listos-floating-card')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          if (shouldRefresh(payload as RealtimePostgresChangesPayload<Pedido>)) {
            void refreshListos();
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshListos]);

  const totalSandwiches = useMemo(
    () =>
      listos.reduce(
        (total, pedido) =>
          total + (pedido.sandwiches ?? []).reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0),
        0
      ),
    [listos]
  );

  // No mostrar en las páginas de cocina
  const shouldHide = pathname === '/cocina' || pathname === '/pedidos-en-espera';
  
  if (shouldHide) {
    return null;
  }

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
          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1 text-sm text-primary-dark/80 dark:text-dark-text-secondary">
            {listos.map((pedido) => {
              const cantidadTotal = (pedido.sandwiches ?? []).reduce(
                (sum, item) => sum + (Number(item.cantidad) || 0),
                0
              );

              return (
                <div key={pedido.id} className="flex flex-col gap-1 border-b border-primary/10 pb-2 last:border-none last:pb-0">
                  <p className="text-xs uppercase tracking-[0.3em] text-primary-dark/60 dark:text-dark-text-secondary">
                    Pedido {formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))}
                  </p>
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{pedido.cliente?.apellido_nombre ?? 'Cliente'}</span>
                    <span>{cantidadTotal.toLocaleString('es-AR')} unidades</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
