'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Timer, Clock, CheckCircle, XCircle } from 'lucide-react';
import { estadoEntrega, MENSAJE_NO_ENTREGABLE } from '@/lib/pedidos/entrega';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/database';
import { formatNumber } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { normalizeEstado, formatCodigoDisplay } from '@/lib/pedidos/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import {
  emitListaEsperaRefresh,
  subscribeListaEsperaRefresh,
  type ListaEsperaEventSource,
} from '@/lib/listaEsperaEvents';

export default function ListaEsperaGlobal({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  const isCocinaView = pathname?.startsWith('/cocina');
  const isPedidosEnEsperaView = pathname?.startsWith('/pedidos-en-espera');
  const [pedidosEnEspera, setPedidosEnEspera] = useState<Pedido[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [confirmingPedido, setConfirmingPedido] = useState<Pedido | null>(null);
  const [quitandoPedido, setQuitandoPedido] = useState<Pedido | null>(null);
  const [loading, setLoading] = useState(true);
  const { showToast, ToastContainer } = useToast();
  const { employeeId } = useAuth();

  useLockBodyScroll(showModal || !!confirmingPedido || !!quitandoPedido);

  const fetchPedidosEnEspera = useCallback(
    async (options?: { broadcast?: ListaEsperaEventSource; silent?: boolean }) => {
      try {
        if (!options?.silent) {
          setLoading(true);
        }
        const { data: pedidos, error: pedidosError } = await supabase
          .from('pedidos')
          .select(
            'id, codigo, precio_total, sena, fecha_retiro, hora_retiro, estado_pedido, estado_pago, en_espera, cliente:clientes(apellido_nombre), sandwiches(variedad, cantidad)'
          )
          .eq('en_espera', true)
          .neq('estado_pedido', 'Entregado')
          .order('fecha_retiro', { ascending: true })
          .order('hora_retiro', { ascending: true });

        if (pedidosError) throw pedidosError;

        const registros = (pedidos as Pedido[]) ?? [];
        setPedidosEnEspera(registros);
        if (options?.broadcast) {
          emitListaEsperaRefresh(options.broadcast);
        }
        return registros;
      } catch (err) {
        console.error('Error fetching pedidos en espera:', err);
        return [];
      } finally {
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const shouldRefetch = (payload: RealtimePostgresChangesPayload<Pedido>) => {
      const nuevo = payload.new as Pedido | null;
      const anterior = payload.old as Pedido | null;
      const nuevoEnEspera = Boolean(nuevo?.en_espera);
      const anteriorEnEspera = Boolean(anterior?.en_espera);
      return nuevoEnEspera || anteriorEnEspera;
    };

    void fetchPedidosEnEspera();

    const channel = supabase
      .channel('pedidos-en-espera-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        (payload) => {
          if (shouldRefetch(payload as RealtimePostgresChangesPayload<Pedido>)) {
            void fetchPedidosEnEspera({ broadcast: 'realtime', silent: true });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchPedidosEnEspera]);

  useEffect(() => {
    return subscribeListaEsperaRefresh((source) => {
      if (source === 'realtime') return;
      void fetchPedidosEnEspera({ silent: true });
    });
  }, [fetchPedidosEnEspera]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden) return;
      void fetchPedidosEnEspera({ silent: true });
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchPedidosEnEspera]);

  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) {
        void fetchPedidosEnEspera({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetchPedidosEnEspera]);

  const handleOpenModal = useCallback(async () => {
    const pedidos = await fetchPedidosEnEspera();
    if (pedidos.length === 0) {
      showToast('No hay clientes en lista de espera en este momento.', 'info');
      setShowModal(false);
      return;
    }
    setShowModal(true);
  }, [fetchPedidosEnEspera, showToast]);

  const handleMarcarListo = (pedido: Pedido) => {
    // Desde lista de espera: entregar directamente
    setConfirmingPedido(pedido);
  };

  const refrescarTrasCambio = async () => {
    const restantes = await fetchPedidosEnEspera({ broadcast: 'manual', silent: true });
    emitListaEsperaRefresh();
    // Cerrar modal si ya no hay pedidos en espera
    if (restantes.length === 0) {
      setShowModal(false);
    }
  };

  const marcarListoPedido = async (pedido: Pedido) => {
    setConfirmingPedido(null);
    try {
      const entrega = estadoEntrega(pedido);
      if ('motivo' in entrega) {
        showToast(MENSAJE_NO_ENTREGABLE[entrega.motivo], 'error');
        return;
      }

      const { error } = await (supabase as any)
        .from('pedidos')
        .update({
          estado_pedido: 'Entregado',
          en_espera: false,
          en_salon: false,
          empleado_entrega_pedido_id: employeeId
        })
        .eq('id', pedido.id);

      if (error) throw error;

      const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id}`);
      const nombreCliente = pedido.cliente?.apellido_nombre || 'Cliente';
      showToast(`Pedido entregado: ${codigoPedido} (${nombreCliente})`, 'success');

      await refrescarTrasCambio();
    } catch (err) {
      console.error('Error entregando pedido:', err);
      showToast('No pudimos entregar el pedido.', 'error');
    }
  };

  const quitarDeEspera = async (pedido: Pedido) => {
    setQuitandoPedido(null);
    try {
      const { error } = await (supabase as any)
        .from('pedidos')
        .update({ en_espera: false })
        .eq('id', pedido.id);

      if (error) throw error;

      const codigoPedido = formatCodigoDisplay(pedido.codigo, `#${pedido.id}`);
      showToast(`Pedido ${codigoPedido} quitado de la lista de espera`, 'success');

      await refrescarTrasCambio();
    } catch (err) {
      console.error('Error quitando pedido de lista de espera:', err);
      showToast('No pudimos quitar el pedido de la lista de espera.', 'error');
    }
  };

  const hayPedidosEnEspera = pedidosEnEspera.length > 0;

  // Ocultar la UI de lista de espera en la vista de cocina (incluye /cocina?vista=tablet)
  if (isCocinaView || isPedidosEnEsperaView) {
    return null;
  }

  return (
    <>
      {/* Hay gente esperando → marca (naranja) y pulso. No hay → botón neutro. */}
      <Button
        type="button"
        variant={hayPedidosEnEspera ? 'brand' : 'outline'}
        size={compact ? 'icon' : 'sm'}
        onClick={handleOpenModal}
        disabled={loading}
        className={`${compact ? '' : 'w-full justify-start'} ${hayPedidosEnEspera ? 'animate-pulse' : ''}`}
        title={hayPedidosEnEspera ? 'Ver lista de espera' : 'Actualizar lista de espera'}
      >
        <Timer />
        {!compact && (
          <span className="truncate">
            {loading
              ? 'Actualizando…'
              : hayPedidosEnEspera
                ? `Lista de espera (${formatNumber(pedidosEnEspera.length)})`
                : 'No hay clientes esperando'}
          </span>
        )}
      </Button>

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Timer className="size-4 text-brand" />
              Lista de espera ({formatNumber(pedidosEnEspera.length)})
            </DialogTitle>
          </DialogHeader>

          <div className="max-h-[70vh] space-y-3 overflow-y-auto">
            {pedidosEnEspera.map((pedido) => (
              <Card key={pedido.id}>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <div>
                      <p className="text-xs text-muted-foreground">Cliente</p>
                      <p className="text-sm font-medium text-foreground">
                        {pedido.cliente?.apellido_nombre || 'Cliente desconocido'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Pedido</p>
                      <p className="text-sm font-medium tabular-nums text-foreground">
                        {formatCodigoDisplay(pedido.codigo, 'Sin código')}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Turno retiro</p>
                      <p className="flex items-center gap-1 text-sm font-medium tabular-nums text-foreground">
                        <Clock className="size-3.5 text-muted-foreground" />
                        {formatHoraRetiroDisplay(pedido.hora_retiro) || 'Sin turno'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Unidades</p>
                      <div className="space-y-0.5">
                        {pedido.sandwiches?.map((sandwich) => (
                          <p key={sandwich.id} className="text-sm text-foreground">
                            <span className="tabular-nums">{formatNumber(sandwich.cantidad)}×</span>{' '}
                            {sandwich.variedad}
                          </p>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQuitandoPedido(pedido);
                      }}
                    >
                      <XCircle />
                      Quitar de lista de espera
                    </Button>
                    {/* Entregar = confirmar → verde, según la semántica del sistema. */}
                    <Button
                      type="button"
                      variant="success"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMarcarListo(pedido);
                      }}
                    >
                      <CheckCircle />
                      Entregar pedido
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(confirmingPedido)}
        onOpenChange={(open) => {
          if (!open) setConfirmingPedido(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Entregar pedido</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Confirmar entrega del pedido{' '}
              <span className="font-medium text-foreground">
                {confirmingPedido
                  ? formatCodigoDisplay(confirmingPedido.codigo, `#${confirmingPedido.id}`)
                  : ''}
              </span>{' '}
              ({confirmingPedido?.cliente?.apellido_nombre || 'Cliente'})?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-success text-success-foreground hover:bg-success/90"
              onClick={(e) => {
                e.preventDefault();
                if (confirmingPedido) void marcarListoPedido(confirmingPedido);
              }}
            >
              Entregar pedido
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(quitandoPedido)}
        onOpenChange={(open) => {
          if (!open) setQuitandoPedido(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quitar de lista de espera</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Quitar el pedido{' '}
              <span className="font-medium text-foreground">
                {quitandoPedido
                  ? formatCodigoDisplay(quitandoPedido.codigo, `#${quitandoPedido.id}`)
                  : ''}
              </span>{' '}
              ({quitandoPedido?.cliente?.apellido_nombre || 'Cliente'}) de la lista de espera? El
              pedido no cambia de estado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (quitandoPedido) void quitarDeEspera(quitandoPedido);
              }}
            >
              Quitar de lista de espera
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ToastContainer />
    </>
  );
}
