'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CheckCircle, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { formatCodigoDisplay, normalizeEstado } from '@/lib/pedidos/utils';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/contexts/AuthContext';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { formatNumber } from '@/lib/format';
import ModalPortal from '@/components/ModalPortal';

const fetchListos = async () => {
  const { data, error } = await supabase
    .from('pedidos')
    .select('id, codigo, estado_pedido, estado_pago, en_salon, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro, sandwiches(*), created_at')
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
    .select('id, codigo, estado_pedido, estado_pago, en_salon, cliente:clientes(apellido_nombre), hora_retiro, fecha_retiro, sandwiches(*), created_at')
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
  const { showToast } = useToast();
  const { employeeId, userName } = useAuth();
  const [listos, setListos] = useState<Pedido[]>([]);
  const [salon, setSalon] = useState<Pedido[]>([]);
  const [expanded, setExpanded] = useState<'senado' | 'pagado' | 'salon' | null>(null);
  const [hidden, setHidden] = useState(false);
  const [removingSalonId, setRemovingSalonId] = useState<string | null>(null);
  const [deliveringId, setDeliveringId] = useState<string | null>(null);
  const [confirmingPedido, setConfirmingPedido] = useState<Pedido | null>(null);
  const mountedRef = useRef(false);

  useLockBodyScroll(Boolean(confirmingPedido));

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

  const handleQuitarDeSalon = useCallback(
    async (pedido: Pedido) => {
      if (!pedido.en_salon) return;

      try {
        setRemovingSalonId(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({ en_salon: false })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4));
        showToast(`Pedido ${codigoPedido} quitado de sal\xF3n.`, 'success');
        void refreshListos();
      } catch (err) {
        console.error('ListosFloatingCard quitar salon error:', err);
        showToast('No pudimos quitar el pedido de sal\xF3n.', 'error');
      } finally {
        setRemovingSalonId(null);
      }
    },
    [refreshListos, showToast]
  );

  const handleEntregarPedido = useCallback(
    async (pedido: Pedido) => {
      const estadoActual = normalizeEstado(pedido.estado_pedido);

      if (pedido.estado_pago !== 'Pagado totalmente') {
        showToast('Primero complet\xE1 el pago del pedido.', 'info');
        return;
      }

      if (estadoActual !== 'listo para entregar') {
        showToast('El pedido debe estar listo para entregar.', 'info');
        return;
      }

      try {
        setDeliveringId(pedido.id);
        const { error } = await (supabase as any)
          .from('pedidos')
          .update({
            estado_pedido: 'Entregado',
            empleado_entrega_pedido_id: employeeId,
            en_espera: false,
            en_salon: false,
          })
          .eq('id', pedido.id);

        if (error) throw error;

        const codigoPedido = formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4));
        showToast(
          `Pedido ${codigoPedido} entregado por ${userName || 'empleado'}.`,
          'success'
        );
        void refreshListos();
      } catch (err) {
        console.error('ListosFloatingCard entregar error:', err);
        showToast('No pudimos marcar el pedido como entregado.', 'error');
      } finally {
        setDeliveringId(null);
      }
    },
    [employeeId, refreshListos, showToast, userName]
  );

  const totalSandwiches = useCallback((pedidos: Pedido[]) => {
    return pedidos.reduce(
      (total, pedido) =>
        total + (pedido.sandwiches ?? []).reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0),
      0
    );
  }, []);

  // No mostrar en las paginas de cocina
  const shouldHide =
    pathname === '/cocina' ||
    pathname === '/pedidos-en-espera' ||
    pathname.startsWith('/reventa') ||
    pathname.startsWith('/estadisticas');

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
    <>
      <div className="pointer-events-none fixed bottom-24 left-3 z-[10000] sm:left-4 sm:top-1/2 sm:-translate-y-1/2 sm:bottom-auto lg:left-[calc(15rem+1rem)]">
        {expanded ? (
          <div
            className={`pointer-events-auto w-[calc(100vw-1.5rem)] max-w-sm rounded-lg border px-3 py-3 shadow-2xl backdrop-blur-xl transition-all duration-300 sm:w-72 sm:px-4 ${isSenado
              ? 'border-amber-200 bg-amber-50/95 dark:border-amber-900/40 dark:bg-amber-900/30'
              : isSalon
                ? 'border-sky-200 bg-sky-50/95 dark:border-sky-900/40 dark:bg-sky-900/30'
                : 'border-emerald-200 bg-emerald-50/95 dark:border-emerald-900/40 dark:bg-emerald-900/30'
              }`}
          >
            <div className="flex items-center justify-between">
              <p
                className={`text-[10px] font-semibold uppercase tracking-[0.35em] ${isSenado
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
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.3em] transition ${isSenado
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
                className={`text-3xl font-black ${isSenado
                  ? 'text-amber-700 dark:text-amber-300'
                  : isSalon
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                  }`}
              >
                {formatNumber(currentList.length)}
              </p>
              <div
                className={`flex flex-col justify-start text-xs ${isSenado
                  ? 'text-amber-700/80 dark:text-amber-300/80'
                  : isSalon
                    ? 'text-sky-700/80 dark:text-sky-300/80'
                    : 'text-emerald-700/80 dark:text-emerald-300/80'
                  }`}
              >
                <span className="font-bold uppercase">
                  {currentList.length === 1 ? 'PEDIDO' : 'PEDIDOS'}
                </span>
                <span className="font-semibold">{formatNumber(currentTotal)} unidades</span>
              </div>
            </div>
            <div className="mt-3 max-h-[50vh] space-y-2 overflow-y-auto pr-1 sm:max-h-64">
              {currentList.map((pedido) => {
                const cantidadTotal = (pedido.sandwiches ?? []).reduce(
                  (sum, item) => sum + (Number(item.cantidad) || 0),
                  0
                );
                const isRemoving = removingSalonId === pedido.id;
                const isDelivering = deliveringId === pedido.id;
                const disableActions = isRemoving || isDelivering;

                return (
                  <div
                    key={pedido.id}
                    className={`flex flex-col gap-1 rounded-xl border bg-white/60 px-3 py-2 ${isSenado
                      ? 'border-amber-200 dark:border-amber-800/40 dark:bg-amber-900/20'
                      : isSalon
                        ? 'border-sky-200 dark:border-sky-800/40 dark:bg-sky-900/20'
                        : 'border-emerald-200 dark:border-emerald-800/40 dark:bg-emerald-900/20'
                      }`}
                  >
                    <p
                      className={`text-[10px] font-semibold uppercase tracking-[0.3em] ${isSenado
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
                        className={`text-sm font-bold ${isSenado
                          ? 'text-amber-900 dark:text-amber-200'
                          : isSalon
                            ? 'text-sky-900 dark:text-sky-200'
                            : 'text-emerald-900 dark:text-emerald-200'
                          }`}
                      >
                        {pedido.cliente?.apellido_nombre ?? 'Cliente'}
                      </span>
                      <span
                        className={`text-xs font-semibold ${isSenado
                          ? 'text-amber-700 dark:text-amber-300'
                          : isSalon
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                      >
                        {formatNumber(cantidadTotal)} unid.
                      </span>
                    </div>
                    {isSalon && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuitarDeSalon(pedido)}
                          disabled={disableActions}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] transition ${disableActions
                            ? 'cursor-not-allowed bg-sky-200/60 text-sky-900/60'
                            : 'bg-sky-100 text-sky-800 hover:bg-sky-200'
                            }`}
                        >
                          {isRemoving ? 'Quitando...' : 'Quitar de sal\xF3n'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingPedido(pedido)}
                          disabled={disableActions}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] transition ${disableActions
                            ? 'cursor-not-allowed bg-emerald-200/60 text-emerald-900/60'
                            : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            }`}
                        >
                          <CheckCircle className="h-3 w-3" />
                          {isDelivering ? 'Entregando...' : 'Entregar pedido'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex flex-col gap-2 sm:gap-3">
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
                className="group flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 border-sky-300 bg-sky-500 shadow-lg transition-colors duration-150 hover:bg-sky-600 dark:border-sky-600 dark:bg-sky-600 dark:hover:bg-sky-700"
              >
                <div className="flex flex-col items-center justify-center">
                  <span className="text-2xl font-black leading-none text-white">
                    {formatNumber(listosEnSalon.length)}
                  </span>
                  <span className="text-[7px] font-bold uppercase leading-none tracking-wider text-white/90">En salón</span>
                </div>
              </button>
            )}
            {listosSenados.length > 0 && (
              <button
                type="button"
                onClick={() => setExpanded('senado')}
                className="group flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-500 shadow-lg transition-colors duration-150 hover:bg-amber-600 dark:border-amber-600 dark:bg-amber-600 dark:hover:bg-amber-700"
              >
                <div className="flex flex-col items-center justify-center">
                  <span className="text-2xl font-black leading-none text-white">
                    {formatNumber(listosSenados.length)}
                  </span>
                  <span className="text-[7px] font-bold uppercase leading-none tracking-wider text-white/90">Listos y señados</span>
                </div>
              </button>
            )}
            {listosPagados.length > 0 && (
              <button
                type="button"
                onClick={() => setExpanded('pagado')}
                className="group flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 border-emerald-300 bg-emerald-500 shadow-lg transition-colors duration-150 hover:bg-emerald-600 dark:border-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-700"
              >
                <div className="flex flex-col items-center justify-center">
                  <span className="text-2xl font-black leading-none text-white">
                    {formatNumber(listosPagados.length)}
                  </span>
                  <span className="text-[7px] font-bold uppercase leading-none tracking-wider text-white/90">Listos y pagados</span>
                </div>
              </button>
            )}
          </div>
        )}
      </div>

      {confirmingPedido && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[10000] flex min-h-screen items-center justify-center bg-black/60 px-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setConfirmingPedido(null);
              }
            }}
          >
            <div
              className="w-full max-w-sm rounded-lg bg-white p-5 shadow-2xl dark:bg-dark-card"
              role="dialog"
              aria-modal="true"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-primary-dark/60 dark:text-dark-text-secondary">
                Confirmar entrega
              </p>
              <h3 className="mt-2 text-lg font-bold text-primary-dark dark:text-white">
                Entregar pedido{' '}
                {formatCodigoDisplay(confirmingPedido.codigo, confirmingPedido.id.slice(0, 4))}
              </h3>
              <p className="mt-2 text-sm text-primary-dark/70 dark:text-dark-text-secondary">
                El pedido pasará a la lista de entregados.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingPedido(null)}
                  className="rounded-full border border-primary/20 px-4 py-1.5 text-sm font-bold uppercase tracking-[0.25em] text-primary-dark transition hover:bg-primary/10 dark:border-white/10 dark:text-white dark:hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleEntregarPedido(confirmingPedido);
                    setConfirmingPedido(null);
                  }}
                  className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-bold uppercase tracking-[0.25em] text-white transition hover:bg-emerald-700"
                >
                  Entregar
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
