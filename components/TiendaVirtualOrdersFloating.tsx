'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShoppingBag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/useToast';

const ORDER_PREFIX = 'TV_ORDER:';
const ORDER_AUTHOR = 'tienda_virtual_order';

function decodeOrderBasic(mensaje: string): { id: string; estado: string; clienteNombre: string } | null {
  if (!mensaje.startsWith(ORDER_PREFIX)) return null;
  try {
    const payload = JSON.parse(mensaje.slice(ORDER_PREFIX.length));
    return {
      id: String(payload?.id || ''),
      estado: String(payload?.estado || 'pendiente_comprobante'),
      clienteNombre: String(payload?.clienteNombre || '').trim(),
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
    const notes = [880, 1100, 1320];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  } catch {
    // Web Audio no disponible
  }
}

const POLL_INTERVAL_MS = 15_000;

export default function TiendaVirtualOrdersFloating() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { showToast, ToastContainer } = useToast();
  const [pendingCount, setPendingCount] = useState(0);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDone = useRef(false);

  const isAdminPage = pathname === '/tienda-virtual-config';

  const notifyNewOrder = useCallback((nombre: string) => {
    playOrderSound();
    if (isAdminPage) {
      // En la página admin: despachar evento interno en lugar del toast
      window.dispatchEvent(new CustomEvent('tienda-new-order', { detail: { nombre } }));
    } else {
      showToast(`Nuevo pedido en tienda virtual${nombre ? ` de ${nombre}` : ''}`, 'info');
    }
  }, [isAdminPage, showToast]);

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
        if (!knownIdsRef.current.has(row.id)) {
          const order = decodeOrderBasic(String(row.mensaje || ''));
          notifyNewOrder(order?.clienteNombre || '');
        }
      }
    }

    knownIdsRef.current = new Set(pending.map((r) => r.id));
    setPendingCount(pending.length);
  }, [notifyNewOrder]);

  useEffect(() => {
    if (!isAuthenticated) return;

    void fetchPendingCount().then(() => {
      initialLoadDone.current = true;
    });

    // Polling cada 15s como fuente principal de actualización
    const pollTimer = window.setInterval(() => {
      void fetchPendingCount({ notify: true });
    }, POLL_INTERVAL_MS);

    // Realtime como complemento (cuando esté habilitado en Supabase)
    const channel = (supabase as any)
      .channel('tienda-virtual-orders-notify')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'comentarios' },
        (payload: { new: { mensaje: string; autor_usuario: string } }) => {
          const row = payload.new;
          if (row.autor_usuario !== ORDER_AUTHOR) return;
          const order = decodeOrderBasic(String(row.mensaje || ''));
          if (!order) return;
          notifyNewOrder(order.clienteNombre || '');
          void fetchPendingCount();
        },
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'comentarios' }, () => {
        void fetchPendingCount();
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'comentarios' }, () => {
        void fetchPendingCount();
      })
      .subscribe();

    return () => {
      window.clearInterval(pollTimer);
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, fetchPendingCount]);

  const isPublicRoute = pathname === '/tienda-virtual' || pathname === '/tienda';
  if (isPublicRoute || !isAuthenticated) return <ToastContainer />;

  return (
    <>
      <ToastContainer />
      {pendingCount > 0 && (
        <button
          type="button"
          onClick={() => router.push('/tienda-virtual-config?tab=ventas')}
          title="Ver pedidos de tienda virtual"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-primary/90 active:scale-95"
        >
          <ShoppingBag size={18} />
          <span>{pendingCount} pedido{pendingCount !== 1 ? 's' : ''} en tienda virtual</span>
        </button>
      )}
    </>
  );
}
