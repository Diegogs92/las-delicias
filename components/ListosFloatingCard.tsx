'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CheckCircle, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { formatCodigoDisplay } from '@/lib/pedidos/utils';
import { MENSAJE_NO_ENTREGABLE, estadoEntrega } from '@/lib/pedidos/entrega';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/contexts/AuthContext';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { formatNumber } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * Un solo lugar define el color de cada estado. Antes esto vivía como un
 * ternario anidado de tres ramas repetido en ocho lugares distintos: cambiar
 * un color obligaba a acertarle a las ocho.
 *
 * Los tres son estados semánticos del sistema, no colores decorativos:
 *   pagado → success   (cobrado)
 *   senado → warning   (cobrado a medias, requiere atención)
 *   salon  → info      (informativo: está en el salón)
 */
const TEMAS = {
  pagado: {
    etiqueta: 'Listos y pagados',
    superficie: 'border-success/25 bg-success-muted',
    texto: 'text-success',
    burbuja: 'bg-success text-success-foreground hover:bg-success/90',
  },
  senado: {
    etiqueta: 'Listos y señados',
    superficie: 'border-warning/25 bg-warning-muted',
    texto: 'text-warning',
    burbuja: 'bg-warning text-warning-foreground hover:bg-warning/90',
  },
  salon: {
    etiqueta: 'En salón',
    superficie: 'border-info/25 bg-info-muted',
    texto: 'text-info',
    burbuja: 'bg-info text-info-foreground hover:bg-info/90',
  },
} as const;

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
      // En el salón puede haber pedidos que todavía no pasaron por "Listo":
      // se entregan igual (lib/pedidos/entrega).
      const entrega = estadoEntrega(pedido);
      if ('motivo' in entrega) {
        showToast(MENSAJE_NO_ENTREGABLE[entrega.motivo], 'info');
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
    pathname.startsWith('/reventa');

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
  const isSalon = expanded === 'salon';
  const tema = expanded ? TEMAS[expanded] : TEMAS.pagado;

  return (
    <>
      <div className="pointer-events-none relative">
        {expanded ? (
          <div
            className={`pointer-events-auto w-55 max-w-55 rounded-lg border px-3 py-3 shadow-popover transition-all ${tema.superficie}`}
          >
            <div className="flex items-center justify-between">
              <p className={`text-xs font-semibold ${tema.texto}`}>{tema.etiqueta}</p>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setExpanded(null)}
                aria-label="Cerrar"
                className={tema.texto}
              >
                <X />
              </Button>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <p className={`text-2xl font-semibold tabular-nums ${tema.texto}`}>
                {formatNumber(currentList.length)}
              </p>
              <div className="flex flex-col text-xs text-muted-foreground">
                <span>{currentList.length === 1 ? 'pedido' : 'pedidos'}</span>
                <span className="tabular-nums">{formatNumber(currentTotal)} unidades</span>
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
                  <div key={pedido.id} className="flex flex-col gap-1 rounded-md border border-card-border bg-card px-3 py-2">
                    <p className="text-xs text-muted-foreground">
                      Pedido {formatCodigoDisplay(pedido.codigo, pedido.id.slice(0, 4))}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {pedido.cliente?.apellido_nombre ?? 'Cliente'}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {formatNumber(cantidadTotal)} un.
                      </span>
                    </div>
                    {isSalon && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => handleQuitarDeSalon(pedido)}
                          disabled={disableActions}
                        >
                          {isRemoving ? 'Quitando…' : 'Quitar de salón'}
                        </Button>
                        {/* Entregar = confirmar → verde. */}
                        <Button
                          type="button"
                          variant="success"
                          size="xs"
                          onClick={() => setConfirmingPedido(pedido)}
                          disabled={disableActions}
                        >
                          <CheckCircle />
                          {isDelivering ? 'Entregando…' : 'Entregar'}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={() => setHidden(true)}
              aria-label="Ocultar pedidos listos"
              className="self-end rounded-full shadow-card"
            >
              <X />
            </Button>
            {/* Una sola definición de burbuja para los tres estados. */}
            {(['salon', 'senado', 'pagado'] as const).map((clave) => {
              const lista =
                clave === 'salon' ? listosEnSalon : clave === 'senado' ? listosSenados : listosPagados;
              if (lista.length === 0) return null;
              return (
                <button
                  key={clave}
                  type="button"
                  onClick={() => setExpanded(clave)}
                  title={TEMAS[clave].etiqueta}
                  className={`flex size-14 flex-col items-center justify-center rounded-full shadow-popover transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${TEMAS[clave].burbuja}`}
                >
                  <span className="text-xl font-semibold leading-none tabular-nums">
                    {formatNumber(lista.length)}
                  </span>
                  <span className="mt-0.5 text-[8px] leading-none opacity-90">
                    {TEMAS[clave].etiqueta}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <AlertDialog
        open={Boolean(confirmingPedido)}
        onOpenChange={(open) => {
          if (!open) setConfirmingPedido(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Entregar pedido{' '}
              {confirmingPedido
                ? formatCodigoDisplay(confirmingPedido.codigo, confirmingPedido.id.slice(0, 4))
                : ''}
            </AlertDialogTitle>
            <AlertDialogDescription>
              El pedido pasará a la lista de entregados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-success text-success-foreground hover:bg-success/90"
              onClick={(e) => {
                e.preventDefault();
                if (confirmingPedido) void handleEntregarPedido(confirmingPedido);
                setConfirmingPedido(null);
              }}
            >
              Entregar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
