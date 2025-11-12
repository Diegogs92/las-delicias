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
    .select('id, codigo, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro, sandwiches(*), created_at')
    .eq('estado_pedido', 'Listo para entregar')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('ListosFloatingCard error:', error);
    return [];
  }

  return (data as Pedido[]) ?? [];
};

export default function ListosFloatingCard() {
  const pathname = usePathname();
  const [listos, setListos] = useState<Pedido[]>([]);
  const [expanded, setExpanded] = useState(false);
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

  if (listos.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed bottom-6 left-6 z-40">
      {expanded ? (
        <div
          className="pointer-events-auto w-72 rounded-3xl border border-white/40 bg-white/95 px-4 py-3 shadow-2xl backdrop-blur-xl transition-all duration-300 dark:border-white/10 dark:bg-dark-card/95"
        >
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-primary/80 dark:text-white/70">
              Listos para entregar
            </p>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.3em] text-primary transition hover:bg-primary/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
            >
              ✕
            </button>
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <p className="text-3xl font-black text-primary dark:text-white">{listos.length}</p>
            <div className="flex flex-col text-xs text-primary-dark/70 dark:text-white/60">
              <span className="font-semibold">{listos.length === 1 ? 'pedido' : 'pedidos'}</span>
              <span>{totalSandwiches.toLocaleString('es-AR')} sándwiches</span>
            </div>
          </div>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {listos.map((pedido) => {
              const cantidadTotal = (pedido.sandwiches ?? []).reduce(
                (sum, item) => sum + (Number(item.cantidad) || 0),
                0
              );

              return (
                <div key={pedido.id} className="flex flex-col gap-1 rounded-xl border border-primary/10 bg-primary/5 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-primary/70 dark:text-white/60">
                    Pedido {formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-primary-dark dark:text-white">{pedido.cliente?.apellido_nombre ?? 'Cliente'}</span>
                    <span className="text-xs font-semibold text-primary dark:text-white/80">{cantidadTotal} unid.</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="pointer-events-auto group flex h-16 w-16 items-center justify-center rounded-full border-2 border-primary/30 bg-primary shadow-xl transition-all duration-300 hover:scale-110 hover:shadow-2xl dark:border-white/30 dark:bg-primary/90"
        >
          <div className="flex flex-col items-center justify-center">
            <span className="text-2xl font-black leading-none text-white">{listos.length}</span>
            <span className="text-[8px] font-bold uppercase leading-none tracking-wider text-white/90">Listos</span>
          </div>
        </button>
      )}
    </div>
  );
}
