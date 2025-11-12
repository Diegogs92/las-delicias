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
    <div className="pointer-events-none fixed left-6 top-1/2 z-40 -translate-y-1/2">
      {expanded ? (
        <div
          className="pointer-events-auto w-72 rounded-3xl border border-emerald-200 bg-emerald-50/95 px-4 py-3 shadow-2xl backdrop-blur-xl transition-all duration-300 dark:border-emerald-900/40 dark:bg-emerald-900/30"
        >
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-emerald-700 dark:text-emerald-300">
              Listos para entregar
            </p>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="rounded-full bg-emerald-600/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.3em] text-emerald-700 transition hover:bg-emerald-600/20 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/30"
            >
              ✕
            </button>
          </div>
          <div className="mt-2 flex items-start gap-3">
            <p className="text-3xl font-black text-emerald-700 dark:text-emerald-300">{listos.length}</p>
            <div className="flex flex-col justify-start text-xs text-emerald-700/80 dark:text-emerald-300/80">
              <span className="font-bold uppercase">{listos.length === 1 ? 'PEDIDO' : 'PEDIDOS'}</span>
              <span className="font-semibold">{totalSandwiches.toLocaleString('es-AR')} sándwiches</span>
            </div>
          </div>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {listos.map((pedido) => {
              const cantidadTotal = (pedido.sandwiches ?? []).reduce(
                (sum, item) => sum + (Number(item.cantidad) || 0),
                0
              );

              return (
                <div key={pedido.id} className="flex flex-col gap-1 rounded-xl border border-emerald-200 bg-white/60 px-3 py-2 dark:border-emerald-800/40 dark:bg-emerald-900/20">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-emerald-600 dark:text-emerald-400">
                    Pedido {formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-emerald-900 dark:text-emerald-200">{pedido.cliente?.apellido_nombre ?? 'Cliente'}</span>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{cantidadTotal} unid.</span>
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
          className="pointer-events-auto group flex h-16 w-16 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-500 shadow-xl transition-all duration-300 hover:scale-110 hover:shadow-2xl dark:border-emerald-600 dark:bg-emerald-600"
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
