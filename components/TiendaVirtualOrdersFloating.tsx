'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ShoppingBag, X, Truck, Store, CheckCircle, XCircle, MapPin } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/useToast';

const ORDER_PREFIX = 'TV_ORDER:';
const ORDER_AUTHOR = 'tienda_virtual_order';

type PedidoPendiente = {
  rowId: string;
  id: string;
  clienteNombre: string;
  modalidadEntrega: 'takeaway' | 'delivery';
  direccionEntrega: string | null;
  total: number;
  costoEnvio: number;
  items: { nombre: string; cantidad: number; subtotal: number; unidadDeVenta: string | null }[];
  nota: string | null;
};

function decodeOrder(rowId: string, mensaje: string): PedidoPendiente | null {
  if (!mensaje.startsWith(ORDER_PREFIX)) return null;
  try {
    const p = JSON.parse(mensaje.slice(ORDER_PREFIX.length));
    if (String(p?.estado || '') !== 'pendiente_comprobante') return null;
    return {
      rowId,
      id: String(p?.id || ''),
      clienteNombre: String(p?.clienteNombre || '').trim() || 'Sin nombre',
      modalidadEntrega: p?.modalidadEntrega === 'delivery' ? 'delivery' : 'takeaway',
      direccionEntrega: p?.direccionEntrega ? String(p.direccionEntrega).trim() : null,
      total: Number(p?.total || 0),
      costoEnvio: Number(p?.costoEnvio || 0),
      items: Array.isArray(p?.items)
        ? p.items.map((i: any) => ({
            nombre: String(i?.nombre || ''),
            cantidad: Number(i?.cantidad || 0),
            subtotal: Number(i?.subtotal || 0),
            unidadDeVenta: i?.unidadDeVenta ? String(i.unidadDeVenta) : null,
          }))
        : [],
      nota: p?.nota ? String(p.nota).trim() : null,
    };
  } catch {
    return null;
  }
}

function decodeOrderBasic(mensaje: string): { id: string; estado: string } | null {
  if (!mensaje.startsWith(ORDER_PREFIX)) return null;
  try {
    const payload = JSON.parse(mensaje.slice(ORDER_PREFIX.length));
    return {
      id: String(payload?.id || ''),
      estado: String(payload?.estado || 'pendiente_comprobante'),
    };
  } catch {
    return null;
  }
}

function playOrderSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const playNote = (freq: number, startTime: number, duration: number, vol: number, type: OscillatorType = 'square') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      // Filtro para suavizar el square wave y que no sea demasiado áspero
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2400;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + 0.02);
      gain.gain.setValueAtTime(vol, startTime + duration * 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const t = ctx.currentTime;

    // Ráfaga 1 — acorde ascendente rápido (0.0s – 0.55s)
    playNote(660,  t + 0.00, 0.18, 0.3);
    playNote(880,  t + 0.13, 0.18, 0.3);
    playNote(1100, t + 0.26, 0.20, 0.35);
    playNote(1320, t + 0.39, 0.22, 0.4);

    // Ráfaga 2 — repite más fuerte (0.7s – 1.25s)
    playNote(660,  t + 0.70, 0.18, 0.35);
    playNote(880,  t + 0.83, 0.18, 0.35);
    playNote(1100, t + 0.96, 0.20, 0.40);
    playNote(1320, t + 1.09, 0.22, 0.45);

  } catch {
    // Web Audio no disponible
  }
}

const POLL_INTERVAL_MS = 15_000;
const ALERT_DURATION_MS = 8_000;

export default function TiendaVirtualOrdersFloating() {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);
  const [alerting, setAlerting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [pedidos, setPedidos] = useState<PedidoPendiente[]>([]);
  const [loadingModal, setLoadingModal] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const { showToast, ToastContainer } = useToast();
  const knownIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDone = useRef(false);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerAlert = useCallback(() => {
    playOrderSound();
    setAlerting(true);
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    alertTimerRef.current = setTimeout(() => setAlerting(false), ALERT_DURATION_MS);
  }, []);

  const fetchPendingCount = useCallback(async ({ notify = false } = {}) => {
    const { data, error } = await (supabase as any)
      .from('comentarios')
      .select('id, mensaje')
      .eq('autor_usuario', ORDER_AUTHOR);
    if (error) return;
    const rows = (data || []) as Array<{ id: string; mensaje: string }>;
    const pending = rows.filter((row) => {
      const order = decodeOrderBasic(String(row.mensaje || ''));
      return order?.estado === 'pendiente_comprobante';
    });
    if (notify && initialLoadDone.current) {
      for (const row of pending) {
        if (!knownIdsRef.current.has(row.id)) { triggerAlert(); break; }
      }
    }
    knownIdsRef.current = new Set(pending.map((r) => r.id));
    setPendingCount(pending.length);
  }, [triggerAlert]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void fetchPendingCount().then(() => { initialLoadDone.current = true; });
    const pollTimer = window.setInterval(() => void fetchPendingCount({ notify: true }), POLL_INTERVAL_MS);
    const channel = (supabase as any)
      .channel('tienda-virtual-orders-notify')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comentarios' },
        (payload: { new: { mensaje: string; autor_usuario: string } }) => {
          const row = payload.new;
          if (row.autor_usuario !== ORDER_AUTHOR) return;
          const order = decodeOrderBasic(String(row.mensaje || ''));
          if (!order) return;
          triggerAlert();
          void fetchPendingCount();
        })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'comentarios' }, () => void fetchPendingCount())
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'comentarios' }, () => void fetchPendingCount())
      .subscribe();
    return () => {
      window.clearInterval(pollTimer);
      void supabase.removeChannel(channel);
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, [isAuthenticated, fetchPendingCount, triggerAlert]);

  const abrirModal = useCallback(async () => {
    setAlerting(false);
    setModalOpen(true);
    setLoadingModal(true);
    try {
      const { data, error } = await (supabase as any)
        .from('comentarios')
        .select('id, mensaje')
        .eq('autor_usuario', ORDER_AUTHOR)
        .order('created_at', { ascending: true });
      if (error) throw error;
      const rows = (data || []) as Array<{ id: string; mensaje: string }>;
      setPedidos(rows.map((r) => decodeOrder(r.id, String(r.mensaje || ''))).filter((o): o is PedidoPendiente => o !== null));
    } catch {
      setPedidos([]);
    } finally {
      setLoadingModal(false);
    }
  }, []);

  const handleConfirmar = useCallback(async (pedido: PedidoPendiente) => {
    setProcessingId(pedido.id);
    try {
      const res = await fetch('/api/tienda-virtual/orders/confirm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: pedido.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error();
      setPedidos((prev) => prev.filter((p) => p.id !== pedido.id));
      await fetchPendingCount();
      showToast('PEDIDO CONFIRMADO', 'success');
    } catch { showToast('No se pudo confirmar el pedido.', 'error'); } finally { setProcessingId(null); }
  }, [fetchPendingCount, showToast]);

  const handleRechazar = useCallback(async (pedido: PedidoPendiente) => {
    setProcessingId(pedido.id);
    try {
      const res = await fetch('/api/tienda-virtual/orders/reject', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: pedido.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error();
      setPedidos((prev) => prev.filter((p) => p.id !== pedido.id));
      await fetchPendingCount();
      showToast('PEDIDO RECHAZADO', 'error');
    } catch { showToast('No se pudo rechazar el pedido.', 'error'); } finally { setProcessingId(null); }
  }, [fetchPendingCount, showToast]);

  const isPublicRoute = pathname === '/tienda-virtual' || pathname === '/tienda';
  if (isPublicRoute || !isAuthenticated || pendingCount === 0) return null;

  return (
    <>
      <ToastContainer />
      {/* Botón flotante */}
      <button
        type="button"
        onClick={abrirModal}
        title="Ver pedidos de tienda virtual"
        className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white shadow-lg transition active:scale-[0.98] ${
          alerting ? 'animate-pulse bg-blue-600 hover:bg-blue-700' : 'bg-primary hover:bg-primary/90'
        }`}
      >
        <ShoppingBag size={18} />
        <span>
          {alerting ? '¡Ha ingresado un nuevo pedido!' : `${pendingCount} pedido${pendingCount !== 1 ? 's' : ''} en tienda virtual`}
        </span>
      </button>

      {/* Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[99999] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="flex max-h-[90dvh] min-h-0 w-full max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header — estilo fanzolato */}
            <div className="flex shrink-0 items-center justify-between bg-primary/10 px-6 py-5 dark:bg-primary/20">
              <div className="flex items-center gap-3">
                <ShoppingBag className="h-8 w-8 text-primary dark:text-primary-light" />
                <div>
                  <h2 className="text-2xl font-black text-primary dark:text-primary-light">
                    PEDIDOS
                  </h2>
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    {pendingCount} pendiente{pendingCount !== 1 ? 's' : ''} de revisión
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-3 text-slate-500 transition hover:bg-black/10 dark:text-slate-400"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            {/* Body */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              {loadingModal ? (
                <p className="py-10 text-center text-sm font-semibold text-slate-400 dark:text-slate-500">
                  Cargando pedidos...
                </p>
              ) : pedidos.length === 0 ? (
                <p className="py-10 text-center text-sm font-semibold text-slate-400 dark:text-slate-500">
                  No hay pedidos pendientes.
                </p>
              ) : (
                <div className="space-y-4">
                  {pedidos.map((pedido) => {
                    const totalFinal = pedido.total + pedido.costoEnvio;
                    const esDelivery = pedido.modalidadEntrega === 'delivery';
                    const procesando = processingId === pedido.id;

                    return (
                      <div
                        key={pedido.id}
                        className="overflow-hidden rounded-2xl border-2 border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
                      >
                        {/* Franja modalidad */}
                        <div className={`flex items-center justify-between gap-2 px-4 py-3 ${
                          esDelivery
                            ? 'bg-blue-50 dark:bg-blue-900/20'
                            : 'bg-slate-100 dark:bg-slate-700/50'
                        }`}>
                          <div className="flex items-center gap-2">
                            {esDelivery
                              ? <Truck className={`h-5 w-5 text-blue-600 dark:text-blue-400`} />
                              : <Store className="h-5 w-5 text-slate-600 dark:text-slate-300" />
                            }
                            <span className={`text-sm font-black uppercase tracking-widest ${
                              esDelivery ? 'text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'
                            }`}>
                              {esDelivery ? 'Envío a domicilio' : 'Retiro en local'}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-400 dark:text-slate-500">
                            #{pedido.id.toUpperCase()}
                          </span>
                        </div>

                        <div className="space-y-4 px-4 py-4">
                          {/* Cliente */}
                          <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                              Cliente
                            </p>
                            <p className="mt-0.5 text-xl font-black text-slate-900 dark:text-slate-100">
                              {pedido.clienteNombre}
                            </p>
                          </div>

                          {/* Dirección (solo delivery) */}
                          {esDelivery && pedido.direccionEntrega && (
                            <div className="flex items-start gap-2 rounded-2xl border-2 border-blue-100 bg-blue-50 px-4 py-3 dark:border-blue-800/40 dark:bg-blue-900/20">
                              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-blue-500 dark:text-blue-400" />
                              <p className="text-base font-bold text-blue-800 dark:text-blue-300">
                                {pedido.direccionEntrega}
                              </p>
                            </div>
                          )}

                          {/* Productos */}
                          {pedido.items.length > 0 && (
                            <div>
                              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                                Productos
                              </p>
                              <div className="overflow-hidden rounded-2xl border-2 border-slate-200 dark:border-slate-700">
                                {pedido.items.map((item, i) => (
                                  <div
                                    key={i}
                                    className={`flex items-center gap-3 px-4 py-3 ${
                                      i > 0 ? 'border-t border-slate-100 dark:border-slate-700' : ''
                                    }`}
                                  >
                                    {/* Cantidad */}
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-slate-200 bg-slate-50 text-base font-black text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                      {item.cantidad}
                                    </span>
                                    {/* Nombre + unidad */}
                                    <span className="min-w-0 flex-1 text-base font-semibold text-slate-800 dark:text-slate-200">
                                      {item.nombre}
                                      {item.unidadDeVenta && (
                                        <span className="ml-1 text-sm font-normal text-slate-400 dark:text-slate-500">
                                          ({item.unidadDeVenta})
                                        </span>
                                      )}
                                    </span>
                                    {/* Subtotal */}
                                    {item.subtotal > 0 && (
                                      <span className="shrink-0 text-base font-black text-slate-900 dark:text-slate-100">
                                        {formatCurrency(item.subtotal)}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Nota */}
                          {pedido.nota && (
                            <div className="rounded-2xl border-2 border-amber-100 bg-amber-50 px-4 py-3 dark:border-amber-800/40 dark:bg-amber-900/20">
                              <p className="text-xs font-bold uppercase tracking-widest text-amber-500 dark:text-amber-400">
                                Nota
                              </p>
                              <p className="mt-0.5 text-base font-semibold text-amber-800 dark:text-amber-300">
                                {pedido.nota}
                              </p>
                            </div>
                          )}

                          {/* Total + botones */}
                          <div className="border-t-2 border-slate-100 pt-4 dark:border-slate-700">
                            <div className="mb-3">
                              <p className="text-xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                                Total
                              </p>
                              <p className="text-3xl font-black text-slate-900 dark:text-slate-100">
                                {formatCurrency(totalFinal)}
                              </p>
                              {pedido.costoEnvio > 0 && (
                                <p className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                                  incl. envío {formatCurrency(pedido.costoEnvio)}
                                </p>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={procesando}
                                onClick={() => void handleRechazar(pedido)}
                                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-rose-200 bg-white py-3 text-sm font-bold text-rose-600 transition hover:border-rose-400 hover:bg-rose-50 active:scale-[0.98] disabled:opacity-50 dark:border-rose-700/50 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-900/20"
                              >
                                <XCircle size={15} />
                                Rechazar
                              </button>
                              <button
                                type="button"
                                disabled={procesando}
                                onClick={() => void handleConfirmar(pedido)}
                                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
                              >
                                <CheckCircle size={15} />
                                Confirmar
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
