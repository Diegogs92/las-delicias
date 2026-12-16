'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ShoppingBag, X, Bike, Store, MapPin, CheckCircle, XCircle } from 'lucide-react';

// Paths SVG para el efecto de borde ondulado de ticket de papel
const SCALLOP_TOP    = 'M0,8 Q7.5,0 15,8 Q22.5,0 30,8 Q37.5,0 45,8 Q52.5,0 60,8 Q67.5,0 75,8 Q82.5,0 90,8 Q97.5,0 105,8 Q112.5,0 120,8 Q127.5,0 135,8 Q142.5,0 150,8 Q157.5,0 165,8 Q172.5,0 180,8 Q187.5,0 195,8 Q202.5,0 210,8 Q217.5,0 225,8 Q232.5,0 240,8 Q247.5,0 255,8 Q262.5,0 270,8 Q277.5,0 285,8 Q292.5,0 300,8 Z';
const SCALLOP_BOTTOM = 'M0,0 Q7.5,8 15,0 Q22.5,8 30,0 Q37.5,8 45,0 Q52.5,8 60,0 Q67.5,8 75,0 Q82.5,8 90,0 Q97.5,8 105,0 Q112.5,8 120,0 Q127.5,8 135,0 Q142.5,8 150,0 Q157.5,8 165,0 Q172.5,8 180,0 Q187.5,8 195,0 Q202.5,8 210,0 Q217.5,8 225,0 Q232.5,8 240,0 Q247.5,8 255,0 Q262.5,8 270,0 Q277.5,8 285,0 Q292.5,8 300,0 Z';
import { fetchConSesion } from '@/lib/auth/sesionCliente';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/format';
import { useToast } from '@/hooks/useToast';
import { printTicket } from '@/lib/tiendaVirtual/ticket';
import { labelFranja } from '@/lib/tiendaVirtual/franjas';
import { formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import { etiquetaBotonConfirmar, etiquetaModoPago, type ModoPagoSanguchitos } from '@/lib/tiendaVirtual/sanguchitos';
import { playRingtone, registrarDesbloqueoRingtone } from '@/lib/tiendaVirtual/ringtone';
import {
  notificarPedidosNuevos,
  registrarPermisoNotificaciones,
  registrarServiceWorker,
} from '@/lib/tiendaVirtual/notificacion';
import { Button } from '@/components/ui/button';

// Los pedidos viven en `tienda_virtual_pedidos`, que no es legible con la anon
// key (RLS cerrado): este componente los pide a la API protegida por sesion y
// se entera de los nuevos por polling, no por realtime.

type PedidoPendiente = {
  rowId: string;
  id: string;
  clienteNombre: string;
  modalidadEntrega: 'takeaway' | 'delivery';
  medioPago: 'efectivo' | 'transferencia';
  sucursal: 'fanzolato' | 'don_bosco';
  direccionEntrega: string | null;
  ubicacionPin: string | null;
  total: number;
  costoEnvio: number;
  totalUnidades: number;
  createdAt: string | null;
  items: {
    nombre: string;
    cantidad: number;
    subtotal: number;
    unidadDeVenta: string | null;
    categoria: string | null;
  }[];
  nota: string | null;
  fechaPedido: string | null;
  franjaHoraria: string | null;
  /** 'sanguchitos' = encargue por retiro; se aprueba y pasa a cocina. */
  tipo: 'tienda' | 'sanguchitos';
  modoPago: ModoPagoSanguchitos | null;
  montoSena: number | null;
  horaRetiro: string | null;
};

// La API ya devuelve el pedido normalizado; esto solo lo adapta a la forma que
// consume el widget y descarta lo que no esta pendiente de comprobante.
function mapPendiente(p: any): PedidoPendiente | null {
  if (String(p?.estado || '') !== 'pendiente_comprobante') return null;
  const items = Array.isArray(p?.items)
    ? p.items.map((i: any) => ({
        nombre: String(i?.nombre || ''),
        cantidad: Number(i?.cantidad || 0),
        subtotal: Number(i?.subtotal || 0),
        unidadDeVenta: i?.unidadDeVenta ? String(i.unidadDeVenta) : null,
        categoria: i?.categoria ? String(i.categoria) : null,
      }))
    : [];
  const id = String(p?.id || '');
  if (!id) return null;
  return {
    // El pedido ya tiene identidad propia ('ped-NNNNNN'). Antes rowId era el id
    // de la fila de comentarios; ahora ambos son lo mismo.
    rowId: id,
    id,
    clienteNombre: String(p?.clienteNombre || '').trim() || 'Sin nombre',
    modalidadEntrega: p?.modalidadEntrega === 'delivery' ? 'delivery' : 'takeaway',
    medioPago: p?.medioPago === 'efectivo' ? 'efectivo' : 'transferencia',
    sucursal: p?.sucursal === 'don_bosco' ? 'don_bosco' : 'fanzolato',
    direccionEntrega: p?.direccionEntrega ? String(p.direccionEntrega).trim() : null,
    ubicacionPin: p?.ubicacionPin ? String(p.ubicacionPin).trim() : null,
    total: Number(p?.total || 0),
    costoEnvio: Number(p?.costoEnvio || 0),
    totalUnidades: Number(p?.totalUnidades || items.reduce((acc: number, i: any) => acc + Number(i?.cantidad || 0), 0)),
    createdAt: p?.createdAt ? String(p.createdAt) : null,
    items,
    nota: p?.nota ? String(p.nota).trim() : null,
    fechaPedido: p?.fechaPedido ? String(p.fechaPedido) : null,
    franjaHoraria: p?.franjaHoraria ? String(p.franjaHoraria) : null,
    tipo: p?.tipo === 'sanguchitos' ? 'sanguchitos' : 'tienda',
    modoPago: p?.modoPago === 'sena' || p?.modoPago === 'total' || p?.modoPago === 'sin_sena' ? p.modoPago : null,
    montoSena: p?.montoSena == null ? null : Number(p.montoSena),
    horaRetiro: p?.horaRetiro ? String(p.horaRetiro) : null,
  };
}

async function fetchPendientes(): Promise<PedidoPendiente[]> {
  const res = await fetchConSesion('/api/tienda-virtual/orders', { cache: 'no-store' });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok || !Array.isArray(json?.orders)) throw new Error('No se pudieron cargar los pedidos.');
  return (json.orders as any[])
    .map(mapPendiente)
    .filter((p): p is PedidoPendiente => p !== null);
}

const POLL_INTERVAL_MS = 20_000;
// Al volver a la pestaña se refresca enseguida, pero no mas de una vez cada tanto.
const MIN_REFRESH_GAP_MS = 3_000;
const ALERT_DURATION_MS = 8_000;

export default function TiendaVirtualOrdersFloating() {
  const pathname = usePathname();
  const { isAuthenticated, isEmpleado: esEmpleado, isSanguchitos } = useAuth();
  // El widget confirma y rechaza pedidos: no es para empleados ni para el rol Sanguchitos.
  const isEmpleado = esEmpleado || isSanguchitos;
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
  // Auto-impresion al llegar: IDs ya impresos + baseline para no reimprimir el historial.
  const printedIdsRef = useRef<Set<string>>(new Set());
  const printBaselineRef = useRef(false);
  // Notificacion de escritorio: mismo esquema que la impresion (ids ya avisados
  // + baseline). No se puede colgar de `triggerAlert` ni de la rama `notify`,
  // porque un refresco SIN notify (al confirmar/rechazar) deja el pedido en
  // `knownIdsRef` y el poll siguiente sonaria pero no avisaria nunca.
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const notifyBaselineRef = useRef(false);
  // Solo imprime la misma audiencia que ve el widget (admin/oficina), no empleados
  // ni rutas publicas. Ref para no reiniciar el polling en cada navegacion.
  const canPrintRef = useRef(false);

  const triggerAlert = useCallback(() => {
    playRingtone();
    setAlerting(true);
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    alertTimerRef.current = setTimeout(() => setAlerting(false), ALERT_DURATION_MS);
  }, []);

  const lastFetchRef = useRef(0);

  const fetchPendingCount = useCallback(async ({ notify = false } = {}) => {
    lastFetchRef.current = Date.now();
    let pending: PedidoPendiente[];
    try {
      // Orden cronologico ascendente: si entran varios juntos, se imprimen en
      // el orden en que llegaron, no al reves.
      pending = (await fetchPendientes()).sort((a, b) =>
        String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
      );
    } catch {
      return;
    }
    if (notify && initialLoadDone.current) {
      for (const row of pending) {
        if (!knownIdsRef.current.has(row.id)) { triggerAlert(); break; }
      }
    }
    // Auto-impresion al ENTRAR el pedido, una sola vez por pedido (dedup por
    // printedIdsRef). Corre en cualquier via de refresco (poll o foco); el
    // dedup garantiza un unico ticket. En la primera carga sembramos el
    // historial como ya impreso para no reimprimirlo.
    if (!printBaselineRef.current) {
      for (const row of pending) printedIdsRef.current.add(row.id);
      printBaselineRef.current = true;
    } else {
      for (const pedido of pending) {
        if (printedIdsRef.current.has(pedido.id)) continue;
        printedIdsRef.current.add(pedido.id);
        if (!canPrintRef.current) continue; // marca como visto, pero no imprime en esta sesion/ruta
        printTicket(pedido, { subtitulo: 'Ticket de venta', leyenda: 'PEDIDO NUEVO - Pago a confirmar' });
      }
    }
    // Aviso de escritorio, una sola vez por pedido. Corre en cualquier via de
    // refresco (poll o foco); el dedup garantiza una unica burbuja. En la
    // primera carga se siembra el historial como ya avisado.
    if (!notifyBaselineRef.current) {
      for (const row of pending) notifiedIdsRef.current.add(row.id);
      notifyBaselineRef.current = true;
    } else {
      const sinAvisar = pending.filter((row) => !notifiedIdsRef.current.has(row.id));
      for (const row of sinAvisar) notifiedIdsRef.current.add(row.id);
      // Misma audiencia que la impresion: admin/oficina con sesion iniciada,
      // nunca empleados ni rutas publicas.
      if (canPrintRef.current) notificarPedidosNuevos(sinAvisar);
    }

    knownIdsRef.current = new Set(pending.map((r) => r.id));
    setPendingCount(pending.length);
  }, [triggerAlert]);

  // Desbloqueo del audio en la primera interaccion (autoplay policy). Vive
  // aca y no en la pantalla del panel porque este widget esta montado en toda
  // la app: si el desbloqueo dependiera de esa pantalla, el sonido quedaria
  // bloqueado para quien nunca la abre.
  useEffect(() => {
    if (!isAuthenticated) return;
    return registrarDesbloqueoRingtone();
  }, [isAuthenticated]);

  // Los empleados no ven el widget ni pueden confirmar: no se consulta.
  useEffect(() => {
    if (!isAuthenticated || isEmpleado) return;
    void fetchPendingCount().then(() => { initialLoadDone.current = true; });
    // Se sigue consultando con la pestaña oculta: el aviso de escritorio, el
    // sonido y la auto-impresion existen justamente para cuando nadie la mira.
    // (El navegador puede espaciar los timers de pestañas ocultas.)
    const pollTimer = window.setInterval(() => void fetchPendingCount({ notify: true }), POLL_INTERVAL_MS);
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchRef.current < MIN_REFRESH_GAP_MS) return;
      void fetchPendingCount({ notify: true });
    };
    window.addEventListener('focus', alVolver);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', alVolver);
      document.removeEventListener('visibilitychange', alVolver);
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, [isAuthenticated, isEmpleado, fetchPendingCount]);

  const abrirModal = useCallback(async () => {
    setAlerting(false);
    setModalOpen(true);
    setLoadingModal(true);
    try {
      // Mas viejo primero: el que espera hace mas rato va arriba.
      const pendientes = (await fetchPendientes()).sort((a, b) =>
        String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
      );
      setPedidos(pendientes);
    } catch {
      setPedidos([]);
    } finally {
      setLoadingModal(false);
    }
  }, []);

  const handleConfirmar = useCallback(async (pedido: PedidoPendiente) => {
    setProcessingId(pedido.id);
    try {
      const res = await fetchConSesion('/api/tienda-virtual/orders/confirm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: pedido.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) throw new Error();
      // NO imprimir aca: el ticket ya se imprime al ENTRAR el pedido
      // (auto-impresion en tienda-virtual-config). Imprimir tambien al confirmar
      // generaba un ticket duplicado. Para reimprimir esta el boton manual.
      showToast('PEDIDO CONFIRMADO', 'success');
      setPedidos((prev) => prev.filter((p) => p.id !== pedido.id));
      await fetchPendingCount();
    } catch { showToast('No se pudo confirmar el pedido.', 'error'); } finally { setProcessingId(null); }
  }, [fetchPendingCount, showToast]);

  const handleRechazar = useCallback(async (pedido: PedidoPendiente) => {
    setProcessingId(pedido.id);
    try {
      const res = await fetchConSesion('/api/tienda-virtual/orders/reject', {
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
    return (
      <div key={pedido.id} className="relative" style={{ marginTop: 18, marginBottom: 18, filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.22))' }}>
        <svg className="absolute left-0 z-10 w-full" style={{ top: -9 }} height="9" viewBox="0 0 300 9" preserveAspectRatio="none">
          <path d={SCALLOP_TOP} className="fill-card" />
        </svg>
        <div className="bg-card">
          {/* Acciones */}
          <div className="grid grid-cols-2 gap-2 px-3 pt-3">
            {/* `data-skip-normalize` sigue siendo necesario: el
                ActionButtonNormalizer legacy todavía está montado y pintaría
                estos botones por su texto. Se saca cuando se lo elimine. */}
            <Button
              type="button"
              variant="success"
              size="sm"
              disabled={procesando}
              data-skip-normalize="true"
              onClick={() => void handleConfirmar(pedido)}
            >
              <CheckCircle />
              {procesando ? (pedido.tipo === 'sanguchitos' ? 'Aprobando…' : 'Confirmando…') : etiquetaBotonConfirmar(pedido)}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={procesando}
              data-skip-normalize="true"
              onClick={() => void handleRechazar(pedido)}
            >
              <XCircle />
              Rechazar
            </Button>
          </div>
          <div className="mx-3 mt-3 border-t-2 border-dashed border-border" />
          <div className="flex items-center justify-between px-3 pt-2">
            <span className="font-mono text-[10px] font-semibold text-muted-foreground">#{pedido.id.toUpperCase()}</span>
            {pedido.fechaPedido && (
              <div className="text-right">
                <p className="text-xs font-semibold text-foreground">
                  {new Date(pedido.fechaPedido + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                </p>
                {(labelFranja(pedido.franjaHoraria) || formatHoraRetiroDisplay(pedido.horaRetiro)) && (
                  <p className="text-[10px] text-muted-foreground">
                    {labelFranja(pedido.franjaHoraria) || formatHoraRetiroDisplay(pedido.horaRetiro)}
                  </p>
                )}
              </div>
            )}
          </div>
          {pedido.tipo === 'sanguchitos' && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pt-1">
              <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand">Sanguchitos</span>
              {pedido.modoPago && (
                <span className="text-[10px] font-semibold text-muted-foreground">{etiquetaModoPago(pedido.modoPago)}</span>
              )}
            </div>
          )}
          <div className="space-y-2 px-3 pb-2 pt-1">
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground">Cliente</p>
              <p className="text-base font-semibold text-foreground">{pedido.clienteNombre}</p>
            </div>
            {esDelivery && pedido.direccionEntrega && (
              <div className="flex items-start gap-1.5 rounded-md border border-info/25 bg-info-muted px-2.5 py-1.5">
                <MapPin className="mt-0.5 size-3 shrink-0 text-info" />
                <p className="text-xs font-medium text-info">{pedido.direccionEntrega}</p>
              </div>
            )}
            {pedido.items.length > 0 && (
              <div>
                <p className="mb-1 text-[10px] font-semibold text-muted-foreground">Productos</p>
                <div className="space-y-0.5">
                  {pedido.items.map((item, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="flex size-4 shrink-0 items-center justify-center rounded bg-muted text-[9px] font-semibold tabular-nums text-muted-foreground">
                        {item.cantidad}
                      </span>
                      <span className="min-w-0 flex-1 text-xs font-medium text-foreground">
                        {item.nombre}
                        {item.unidadDeVenta && <span className="ml-1 font-normal text-muted-foreground">({item.unidadDeVenta})</span>}
                      </span>
                      {item.subtotal > 0 && (
                        <span className="shrink-0 text-xs font-semibold text-foreground">{formatCurrency(item.subtotal)}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {pedido.nota && (
              <div className="rounded-md border border-warning/25 bg-warning-muted px-2 py-1">
                <p className="text-[10px] font-semibold text-warning">Nota</p>
                <p className="text-xs font-medium text-warning">{pedido.nota}</p>
              </div>
            )}
          </div>
          <div className="mx-3 border-t-2 border-dashed border-border" />
          <div className="px-3 py-2.5">
            <p className="text-[10px] font-semibold text-muted-foreground">Total</p>
            <p className="text-xl font-semibold tabular-nums text-foreground">{formatCurrency(totalFinal)}</p>
            {pedido.costoEnvio > 0 && (
              <p className="text-[10px] tabular-nums text-muted-foreground">incl. envío {formatCurrency(pedido.costoEnvio)}</p>
            )}
          </div>
        </div>
        <svg className="absolute left-0 z-10 w-full" style={{ bottom: -9 }} height="9" viewBox="0 0 300 9" preserveAspectRatio="none">
          <path d={SCALLOP_BOTTOM} className="fill-card" />
        </svg>
      </div>
    );
  }, [processingId, handleConfirmar, handleRechazar]);

  const isPublicRoute =
    pathname === '/tienda-virtual' ||
    Boolean(pathname?.startsWith('/tienda-virtual/')) ||
    pathname === '/tienda' ||
    pathname === '/fichar';

  useEffect(() => {
    canPrintRef.current = isAuthenticated && !isEmpleado && !isPublicRoute;
  }, [isAuthenticated, isEmpleado, isPublicRoute]);

  // El permiso de notificaciones se pide en la misma interaccion y por la misma
  // razon que el desbloqueo del audio: el navegador exige un gesto del usuario.
  // Va aca abajo y no junto al del ringtone porque depende de `isPublicRoute`,
  // que se declara recien en esta altura del componente.
  useEffect(() => {
    if (!isAuthenticated || isEmpleado || isPublicRoute) return;
    // El service worker es el que trae la ventana al frente cuando alguien
    // toca la burbuja. No depende de ningun gesto, asi que se registra apenas
    // se sabe que esta es la audiencia correcta.
    registrarServiceWorker();
    return registrarPermisoNotificaciones();
  }, [isAuthenticated, isEmpleado, isPublicRoute]);

  if (isPublicRoute || !isAuthenticated || isEmpleado || pendingCount === 0) return null;

  return (
    <>
      <ToastContainer />
      {/* Botón flotante */}
      {/* Radio, tipografía, hover y feedback de pulsación salen del sistema.
          Antes iba hardcodeado (`rounded-full`, `font-bold`, `shadow-lg`) y por
          eso no coincidía con ningún otro botón de la app. */}
      <Button
        type="button"
        variant="brand"
        size="lg"
        onClick={abrirModal}
        title="Ver pedidos de tienda virtual"
        className={`fixed bottom-6 right-6 z-50 shadow-popover ${alerting ? 'animate-pulse' : ''}`}
      >
        <ShoppingBag />
        <span>
          {alerting ? '¡Ha ingresado un nuevo pedido!' : `${pendingCount} pedido${pendingCount !== 1 ? 's' : ''} en tienda virtual`}
        </span>
      </Button>

      {/* Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-99999 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="flex max-h-[90dvh] min-h-0 w-full max-w-3xl flex-col overflow-hidden rounded-xl shadow-popover"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-border bg-card px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-6 w-6 text-brand" />
                <div>
                  <h2 className="text-lg font-bold text-brand">
                    PEDIDOS
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {pendingCount} pendiente{pendingCount !== 1 ? 's' : ''} de revisión
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar pedidos de tienda virtual"
              >
                <X />
              </Button>
            </div>

            {/* Body */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-muted px-4 py-5">
              {loadingModal ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Cargando pedidos...
                </p>
              ) : pedidos.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No hay pedidos pendientes.
                </p>
              ) : (
                <div className={delivery.length > 0 && takeaway.length > 0 ? 'grid grid-cols-2 gap-x-4' : ''}>
                  {delivery.length > 0 && (
                    <div>
                      <div className="mb-4 flex items-center gap-1.5">
                        <Bike className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        <h3 className="text-xs font-bold text-blue-600 dark:text-blue-400">Para delivery</h3>
                      </div>
                      {delivery.map(renderTicket)}
                    </div>
                  )}
                  {takeaway.length > 0 && (
                    <div>
                      <div className="mb-4 flex items-center gap-1.5">
                        <Store className="h-4 w-4 text-zinc-600 dark:text-zinc-300" />
                        <h3 className="text-xs font-bold text-zinc-600 dark:text-zinc-300">Para retirar</h3>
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
