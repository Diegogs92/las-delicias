'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ShoppingBag, X, Bike, Store, MapPin, CheckCircle, XCircle } from 'lucide-react';

// Paths SVG para el efecto de borde ondulado de ticket de papel
const SCALLOP_TOP    = 'M0,8 Q7.5,0 15,8 Q22.5,0 30,8 Q37.5,0 45,8 Q52.5,0 60,8 Q67.5,0 75,8 Q82.5,0 90,8 Q97.5,0 105,8 Q112.5,0 120,8 Q127.5,0 135,8 Q142.5,0 150,8 Q157.5,0 165,8 Q172.5,0 180,8 Q187.5,0 195,8 Q202.5,0 210,8 Q217.5,0 225,8 Q232.5,0 240,8 Q247.5,0 255,8 Q262.5,0 270,8 Q277.5,0 285,8 Q292.5,0 300,8 Z';
const SCALLOP_BOTTOM = 'M0,0 Q7.5,8 15,0 Q22.5,8 30,0 Q37.5,8 45,0 Q52.5,8 60,0 Q67.5,8 75,0 Q82.5,8 90,0 Q97.5,8 105,0 Q112.5,8 120,0 Q127.5,8 135,0 Q142.5,8 150,0 Q157.5,8 165,0 Q172.5,8 180,0 Q187.5,8 195,0 Q202.5,8 210,0 Q217.5,8 225,0 Q232.5,8 240,0 Q247.5,8 255,0 Q262.5,8 270,0 Q277.5,8 285,0 Q292.5,8 300,0 Z';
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
  fechaPedido: string | null;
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
      fechaPedido: p?.fechaPedido ? String(p.fechaPedido) : null,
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
  const { isAuthenticated, isEmpleado } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);
  const [alerting, setAlerting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [pedidos, setPedidos] = useState<PedidoPendiente[]>([]);
  const [loadingModal, setLoadingModal] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  // Confirmación inline en dos pasos: evita confirmaciones/rechazos accidentales
  // por toques sueltos en tablet al abrir el panel.
  const [armed, setArmed] = useState<{ id: string; action: 'confirm' | 'reject' } | null>(null);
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
    setArmed(null);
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

  const printTicket = useCallback((pedido: PedidoPendiente) => {
    const totalFinal = pedido.total + pedido.costoEnvio;
    const esDelivery = pedido.modalidadEntrega === 'delivery';
    const fechaStr = pedido.fechaPedido
      ? new Date(pedido.fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
      : null;

    const itemsHtml = pedido.items.map(item => `
      <div class="item">
        <span class="qty">${item.cantidad}</span>
        <span class="nombre">${item.nombre}${item.unidadDeVenta ? ` <small>(${item.unidadDeVenta})</small>` : ''}</span>
        ${item.subtotal > 0 ? `<span class="subtotal">${formatCurrency(item.subtotal)}</span>` : ''}
      </div>`).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ticket #${pedido.id.toUpperCase()}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; width: 80mm; padding: 8px 12px; font-size: 12px; color: #111; }
  .sep { border-top: 2px dashed #bbb; margin: 6px 0; }
  .id { font-size: 10px; color: #888; font-weight: bold; }
  .fecha { font-size: 10px; color: #888; text-align: right; }
  .label { font-size: 9px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 2px; }
  .cliente { font-size: 16px; font-weight: 900; }
  .direccion { font-size: 11px; font-weight: bold; border: 1px solid #bcd; background: #eef4ff; padding: 5px 8px; border-radius: 5px; margin-top: 4px; }
  .item { display: flex; align-items: baseline; gap: 6px; margin: 2px 0; }
  .qty { background: #eee; border-radius: 3px; padding: 1px 4px; font-size: 10px; font-weight: 900; min-width: 18px; text-align: center; flex-shrink: 0; }
  .nombre { flex: 1; font-size: 11px; font-weight: 600; }
  .nombre small { font-weight: 400; color: #999; }
  .subtotal { font-size: 11px; font-weight: 900; flex-shrink: 0; }
  .nota { font-size: 11px; font-weight: 600; border: 1px solid #f0c; background: #fff8e0; padding: 4px 8px; border-radius: 5px; margin-top: 4px; }
  .total-label { font-size: 9px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #999; }
  .total { font-size: 22px; font-weight: 900; }
  .envio { font-size: 9px; color: #999; }
  @media print { body { width: 100%; } }
</style></head><body>
<div style="display:flex;justify-content:space-between;align-items:center">
  <span class="id">#${pedido.id.toUpperCase()}</span>
  ${fechaStr ? `<div class="fecha"><div style="font-weight:bold">${fechaStr}</div><div>9 a 13 hs</div></div>` : ''}
</div>
<div class="sep"></div>
<div class="label">Cliente</div>
<div class="cliente">${pedido.clienteNombre}</div>
${esDelivery && pedido.direccionEntrega ? `<div class="direccion">📍 ${pedido.direccionEntrega}</div>` : ''}
<div class="sep"></div>
<div class="label">Productos</div>
${itemsHtml}
${pedido.nota ? `<div class="sep"></div><div class="label">Nota</div><div class="nota">${pedido.nota}</div>` : ''}
<div class="sep"></div>
<div class="total-label">Total</div>
<div class="total">${formatCurrency(totalFinal)}</div>
${pedido.costoEnvio > 0 ? `<div class="envio">incl. envío ${formatCurrency(pedido.costoEnvio)}</div>` : ''}
</body></html>`;

    // Impresion via iframe oculto (no window.open): evita el bloqueo de popups
    // al ejecutarse despues de los await del confirmar, y iframe.onload si dispara
    // de forma confiable tras escribir el documento.
    if (typeof window === 'undefined') return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const cleanup = () => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); };

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          setTimeout(cleanup, 700);
        }
      }, 120);
    };

    const doc = iframe.contentWindow?.document;
    if (!doc) { cleanup(); return; }
    doc.open();
    doc.write(html);
    doc.close();
  }, []);

  const handleConfirmar = useCallback(async (pedido: PedidoPendiente) => {
    setArmed(null);
    setProcessingId(pedido.id);
    try {
      const res = await fetch('/api/tienda-virtual/orders/confirm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: pedido.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error();
      // Imprimir PRIMERO, mientras el componente sigue montado. Si lo hicieramos
      // tras el await, al confirmar el ultimo pedido pendingCount baja a 0, el
      // componente se desmonta y la impresion se pierde en la carrera.
      printTicket(pedido);
      showToast('PEDIDO CONFIRMADO', 'success');
      setPedidos((prev) => prev.filter((p) => p.id !== pedido.id));
      await fetchPendingCount();
    } catch { showToast('No se pudo confirmar el pedido.', 'error'); } finally { setProcessingId(null); }
  }, [fetchPendingCount, showToast, printTicket]);

  const handleRechazar = useCallback(async (pedido: PedidoPendiente) => {
    setArmed(null);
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

  const takeaway = pedidos.filter(p => p.modalidadEntrega === 'takeaway');
  const delivery  = pedidos.filter(p => p.modalidadEntrega === 'delivery');

  const renderTicket = useCallback((pedido: PedidoPendiente) => {
    const totalFinal = pedido.total + pedido.costoEnvio;
    const esDelivery = pedido.modalidadEntrega === 'delivery';
    const procesando = processingId === pedido.id;
    const armadoConfirmar = armed?.id === pedido.id && armed.action === 'confirm';
    const armadoRechazar = armed?.id === pedido.id && armed.action === 'reject';
    return (
      <div key={pedido.id} className="relative" style={{ marginTop: 18, marginBottom: 18, filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.22))' }}>
        <svg className="absolute left-0 z-10 w-full" style={{ top: -9 }} height="9" viewBox="0 0 300 9" preserveAspectRatio="none">
          <path d={SCALLOP_TOP} className="fill-white dark:fill-slate-800" />
        </svg>
        <div className="bg-white dark:bg-slate-800">
          {/* Acciones — confirmación en dos pasos para evitar toques accidentales */}
          <div className="grid grid-cols-2 gap-2 px-3 pt-3">
            {armadoConfirmar ? (
              <>
                <button
                  type="button" disabled={procesando}
                  data-skip-normalize="true"
                  onClick={() => void handleConfirmar(pedido)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
                >
                  <CheckCircle size={14} /> {procesando ? 'Confirmando...' : 'Sí, confirmar'}
                </button>
                <button
                  type="button" disabled={procesando}
                  onClick={() => setArmed(null)}
                  className="rounded-xl bg-slate-200 py-2 text-sm font-bold text-slate-600 active:scale-[0.98] disabled:opacity-50 dark:bg-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
              </>
            ) : armadoRechazar ? (
              <>
                <button
                  type="button" disabled={procesando}
                  onClick={() => void handleRechazar(pedido)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
                >
                  <XCircle size={14} /> {procesando ? 'Rechazando...' : 'Sí, rechazar'}
                </button>
                <button
                  type="button" disabled={procesando}
                  onClick={() => setArmed(null)}
                  className="rounded-xl bg-slate-200 py-2 text-sm font-bold text-slate-600 active:scale-[0.98] disabled:opacity-50 dark:bg-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <button
                  type="button" disabled={procesando}
                  data-skip-normalize="true"
                  onClick={() => setArmed({ id: pedido.id, action: 'confirm' })}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
                >
                  <CheckCircle size={14} /> Confirmar
                </button>
                <button
                  type="button" disabled={procesando}
                  onClick={() => setArmed({ id: pedido.id, action: 'reject' })}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
                >
                  <XCircle size={14} /> Rechazar
                </button>
              </>
            )}
          </div>
          <div className="mx-3 mt-3 border-t-2 border-dashed border-slate-200 dark:border-slate-600" />
          <div className="flex items-center justify-between px-3 pt-2">
            <span className="font-mono text-[10px] font-bold text-slate-400 dark:text-slate-500">#{pedido.id.toUpperCase()}</span>
            {pedido.fechaPedido && (
              <div className="text-right">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {new Date(pedido.fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500">9 a 13 hs</p>
              </div>
            )}
          </div>
          <div className="space-y-2 px-3 pb-2 pt-1">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Cliente</p>
              <p className="text-base font-black text-slate-900 dark:text-slate-100">{pedido.clienteNombre}</p>
            </div>
            {esDelivery && pedido.direccionEntrega && (
              <div className="flex items-start gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 dark:border-blue-800/40 dark:bg-blue-900/20">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-blue-500 dark:text-blue-400" />
                <p className="text-xs font-bold text-blue-800 dark:text-blue-300">{pedido.direccionEntrega}</p>
              </div>
            )}
            {pedido.items.length > 0 && (
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Productos</p>
                <div className="space-y-0.5">
                  {pedido.items.map((item, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-slate-100 text-[9px] font-black text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                        {item.cantidad}
                      </span>
                      <span className="min-w-0 flex-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {item.nombre}
                        {item.unidadDeVenta && <span className="ml-1 font-normal text-slate-400 dark:text-slate-500">({item.unidadDeVenta})</span>}
                      </span>
                      {item.subtotal > 0 && (
                        <span className="shrink-0 text-xs font-black text-slate-700 dark:text-slate-300">{formatCurrency(item.subtotal)}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {pedido.nota && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 dark:border-amber-800/40 dark:bg-amber-900/20">
                <p className="text-[10px] font-bold uppercase tracking-widest text-amber-500 dark:text-amber-400">Nota</p>
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">{pedido.nota}</p>
              </div>
            )}
          </div>
          <div className="mx-3 border-t-2 border-dashed border-slate-200 dark:border-slate-600" />
          <div className="px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Total</p>
            <p className="text-xl font-black text-slate-900 dark:text-slate-100">{formatCurrency(totalFinal)}</p>
            {pedido.costoEnvio > 0 && (
              <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">incl. envío {formatCurrency(pedido.costoEnvio)}</p>
            )}
          </div>
        </div>
        <svg className="absolute left-0 z-10 w-full" style={{ bottom: -9 }} height="9" viewBox="0 0 300 9" preserveAspectRatio="none">
          <path d={SCALLOP_BOTTOM} className="fill-white dark:fill-slate-800" />
        </svg>
      </div>
    );
  }, [processingId, armed, handleConfirmar, handleRechazar]);

  const isPublicRoute =
    pathname === '/tienda-virtual' ||
    pathname === '/tienda' ||
    pathname === '/fichar';
  if (isPublicRoute || !isAuthenticated || isEmpleado || pendingCount === 0) return null;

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
            className="flex max-h-[90dvh] min-h-0 w-full max-w-3xl flex-col overflow-hidden rounded-3xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between bg-orange-50 px-5 py-4 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-6 w-6 text-primary dark:text-primary-light" />
                <div>
                  <h2 className="text-lg font-black text-primary dark:text-primary-light">
                    PEDIDOS
                  </h2>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    {pendingCount} pendiente{pendingCount !== 1 ? 's' : ''} de revisión
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-2 text-slate-500 transition hover:bg-black/10 dark:text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100 px-4 py-5 dark:bg-slate-950">
              {loadingModal ? (
                <p className="py-10 text-center text-sm font-semibold text-slate-400 dark:text-slate-500">
                  Cargando pedidos...
                </p>
              ) : pedidos.length === 0 ? (
                <p className="py-10 text-center text-sm font-semibold text-slate-400 dark:text-slate-500">
                  No hay pedidos pendientes.
                </p>
              ) : (
                <div className={delivery.length > 0 && takeaway.length > 0 ? 'grid grid-cols-2 gap-x-4' : ''}>
                  {delivery.length > 0 && (
                    <div>
                      <div className="mb-4 flex items-center gap-1.5">
                        <Bike className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        <h3 className="text-xs font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">Para delivery</h3>
                      </div>
                      {delivery.map(renderTicket)}
                    </div>
                  )}
                  {takeaway.length > 0 && (
                    <div>
                      <div className="mb-4 flex items-center gap-1.5">
                        <Store className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                        <h3 className="text-xs font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Para retirar</h3>
                      </div>
                      {takeaway.map(renderTicket)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
