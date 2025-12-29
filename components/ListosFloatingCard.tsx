'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';

const fetchListos = async () => {
  const { data, error } = await supabase
    .from('pedidos')
    .select('id, codigo, estado_pago, en_salon, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro, sandwiches(*), created_at')
    .eq('estado_pedido', 'Listo para entregar')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('ListosFloatingCard error:', error);
    return [];
  }

  return (data as Pedido[]) ?? [];
};

const fetchSalon = async () => {
  const { data, error } = await supabase
    .from('pedidos')
    .select('id, codigo, estado_pago, en_salon, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro, sandwiches(*), created_at')
    .eq('en_salon', true)
    .neq('estado_pedido', 'Entregado')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('ListosFloatingCard salon error:', error);
    return [];
  }

  return (data as Pedido[]) ?? [];
};

export default function ListosFloatingCard() {
  const pathname = usePathname();
  const [listos, setListos] = useState<Pedido[]>([]);
  const [salon, setSalon] = useState<Pedido[]>([]);
  const [expanded, setExpanded] = useState<'senado' | 'pagado' | 'salon' | null>(null);
  const [hidden, setHidden] = useState(false);
  const mountedRef = useRef(false);

  const refreshListos = useCallback(async () => {
    const [listosRecords, salonRecords] = await Promise.all([fetchListos(), fetchSalon()]);
    if (mountedRef.current) {
      setListos(listosRecords);
      setSalon(salonRecords);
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
      const nuevoSalon = Boolean(nuevo?.en_salon);
      const anteriorSalon = Boolean(anterior?.en_salon);
      return nuevoListo || anteriorListo || nuevoSalon || anteriorSalon;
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

  const listosSenados = useMemo(
    () => listos.filter((pedido) => pedido.estado_pago === 'Señado'),
    [listos]
  );
  const listosPagados = useMemo(
    () => listos.filter((pedido) => pedido.estado_pago === 'Pagado totalmente'),
    [listos]
  );
  const listosEnSalon = useMemo(() => salon.filter((pedido) => Boolean(pedido.en_salon)), [salon]);

  const totalSandwiches = useCallback((pedidos: Pedido[]) => {
    return pedidos.reduce(
      (total, pedido) =>
        total + (pedido.sandwiches ?? []).reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0),
      0
    );
  }, []);

  // No mostrar en las paginas de cocina
  const shouldHide = pathname === '/cocina' || pathname === '/pedidos-en-espera';

  if (shouldHide) {
    return null;
  }

  if (hidden || (listos.length === 0 && salon.length === 0)) {
    return null;
  }

  const currentList =
    expanded === 'senado'
      ? listosSenados
      : expanded === 'pagado'
        ? listosPagados
        : expanded === 'salon'
          ? listosEnSalon
          : [];
  const currentTotal = totalSandwiches(currentList);
  const isSenado = expanded === 'senado';
  const isSalon = expanded === 'salon';

  return (
    <div className="pointer-events-none fixed left-6 top-1/2 z-40 -translate-y-1/2">
      {expanded ? (
        <div
          className={`pointer-events-auto w-72 rounded-3xl border px-4 py-3 shadow-2xl backdrop-blur-xl transition-all duration-300 ${
            isSenado
              ? 'border-amber-200 bg-amber-50/95 dark:border-amber-900/40 dark:bg-amber-900/30'
              : isSalon
                ? 'border-sky-200 bg-sky-50/95 dark:border-sky-900/40 dark:bg-sky-900/30'
                : 'border-emerald-200 bg-emerald-50/95 dark:border-emerald-900/40 dark:bg-emerald-900/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <p
              className={`text-[10px] font-semibold uppercase tracking-[0.35em] ${
                isSenado
                  ? 'text-amber-700 dark:text-amber-300'
                  : isSalon
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {isSalon ? 'En salón' : `Listos - ${isSenado ? 'Señados' : 'Pagados'}`}
            </p>
            <button
              type="button"
              onClick={() => setExpanded(null)}
              aria-label="Cerrar"
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.3em] transition ${
                isSenado
                  ? 'bg-amber-600/10 text-amber-700 hover:bg-amber-600/20 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:bg-amber-500/30'
                  : isSalon
                    ? 'bg-sky-600/10 text-sky-700 hover:bg-sky-600/20 dark:bg-sky-500/20 dark:text-sky-300 dark:hover:bg-sky-500/30'
                    : 'bg-emerald-600/10 text-emerald-700 hover:bg-emerald-600/20 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/30'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 flex items-start gap-3">
            <p
              className={`text-3xl font-black ${
                isSenado
                  ? 'text-amber-700 dark:text-amber-300'
                  : isSalon
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {currentList.length}
            </p>
            <div
              className={`flex flex-col justify-start text-xs ${
                isSenado
                  ? 'text-amber-700/80 dark:text-amber-300/80'
                  : isSalon
                    ? 'text-sky-700/80 dark:text-sky-300/80'
                    : 'text-emerald-700/80 dark:text-emerald-300/80'
              }`}
            >
              <span className="font-bold uppercase">
                {currentList.length === 1 ? 'PEDIDO' : 'PEDIDOS'}
              </span>
              <span className="font-semibold">{currentTotal.toLocaleString('es-AR')} unidades</span>
            </div>
          </div>
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {currentList.map((pedido) => {
              const cantidadTotal = (pedido.sandwiches ?? []).reduce(
                (sum, item) => sum + (Number(item.cantidad) || 0),
                0
              );

              return (
                <div
                  key={pedido.id}
                  className={`flex flex-col gap-1 rounded-xl border bg-white/60 px-3 py-2 ${
                    isSenado
                      ? 'border-amber-200 dark:border-amber-800/40 dark:bg-amber-900/20'
                      : isSalon
                        ? 'border-sky-200 dark:border-sky-800/40 dark:bg-sky-900/20'
                        : 'border-emerald-200 dark:border-emerald-800/40 dark:bg-emerald-900/20'
                  }`}
                >
                  <p
                    className={`text-[10px] font-semibold uppercase tracking-[0.3em] ${
                      isSenado
                        ? 'text-amber-600 dark:text-amber-400'
                        : isSalon
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    Pedido {formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))}
                  </p>
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-sm font-bold ${
                        isSenado
                          ? 'text-amber-900 dark:text-amber-200'
                          : isSalon
                            ? 'text-sky-900 dark:text-sky-200'
                            : 'text-emerald-900 dark:text-emerald-200'
                      }`}
                    >
                      {pedido.cliente?.apellido_nombre ?? 'Cliente'}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        isSenado
                          ? 'text-amber-700 dark:text-amber-300'
                          : isSalon
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {cantidadTotal} unid.
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="pointer-events-auto flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setHidden(true)}
            aria-label="Cerrar"
            className="self-end rounded-full border border-primary/20 bg-white/90 p-1.5 text-primary-dark shadow-md transition hover:bg-primary/10 dark:border-white/20 dark:bg-dark-card/80 dark:text-white dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          {listosEnSalon.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded('salon')}
              className="group flex h-16 w-16 items-center justify-center rounded-full border-2 border-sky-300 bg-sky-500 shadow-xl transition-all duration-300 hover:scale-110 hover:shadow-2xl dark:border-sky-600 dark:bg-sky-600"
            >
              <div className="flex flex-col items-center justify-center">
                <span className="text-2xl font-black leading-none text-white">
                  {listosEnSalon.length}
                </span>
                <span className="text-[7px] font-bold uppercase leading-none tracking-wider text-white/90">En salón</span>
              </div>
            </button>
          )}
          {listosSenados.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded('senado')}
              className="group flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-500 shadow-xl transition-all duration-300 hover:scale-110 hover:shadow-2xl dark:border-amber-600 dark:bg-amber-600"
            >
              <div className="flex flex-col items-center justify-center">
                <span className="text-2xl font-black leading-none text-white">
                  {listosSenados.length}
                </span>
                <span className="text-[7px] font-bold uppercase leading-none tracking-wider text-white/90">Listos y señados</span>
              </div>
            </button>
          )}
          {listosPagados.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded('pagado')}
              className="group flex h-16 w-16 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-500 shadow-xl transition-all duration-300 hover:scale-110 hover:shadow-2xl dark:border-emerald-600 dark:bg-emerald-600"
            >
              <div className="flex flex-col items-center justify-center">
                <span className="text-2xl font-black leading-none text-white">
                  {listosPagados.length}
                </span>
                <span className="text-[7px] font-bold uppercase leading-none tracking-wider text-white/90">Listos y pagados</span>
              </div>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
