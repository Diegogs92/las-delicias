'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { useToast } from '@/hooks/useToast';
import { usePrecioVariedades } from '@/hooks/usePrecioVariedades';
import { useVariedadesCatalogo } from '@/hooks/useVariedadesCatalogo';
import { formatCurrency } from '@/lib/format';
import { etiquetaDiaLarga, hoyIsoLocal } from '@/lib/fechas';
import { MAX_CANTIDAD, MIN_CANTIDAD, STEP_CANTIDAD, TIPOS_PAN } from '@/lib/pedidos/form-constants';
import { RETIRO_TURNOS, formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import {
  MAX_LINEAS_SANGUCHITOS,
  armarMensajeWhatsApp,
  calcularMontos,
  fechaMinimaRetiro,
  requiereComprobante,
  validarPedidoSanguchitos,
  type ModoPagoSanguchitos,
} from '@/lib/tiendaVirtual/sanguchitos';
import {
  agregarUnidades,
  cambiarCantidad,
  lineasDesdeSeleccion,
  normalizarCantidad,
  quitarLinea,
  totalesSeleccion,
  unidadesDeVariedad,
  type SeleccionSanguchitos,
} from '@/lib/tiendaVirtual/seleccionSanguchitos';

const DEFAULT_WHATSAPP_PHONE = '+543812011518';
const DEFAULT_TRANSFER_ALIAS = 'DELICIAS.TIENDA';
const MAX_COMPROBANTE_BYTES = 10 * 1024 * 1024;

type PedidoCreado = {
  id: string;
  total: number;
  montoSena: number | null;
  modoPago: ModoPagoSanguchitos;
  clienteNombre: string;
  fechaRetiro: string;
  horaRetiro: string;
  items: Array<{ id: string; cantidad: number; subtotal: number; tipoPan?: string | null }>;
};

const MODOS: Array<{ value: ModoPagoSanguchitos; titulo: string; detalle: string }> = [
  { value: 'sena', titulo: 'Seña del 50%', detalle: 'Transferís la mitad ahora y el resto al retirar.' },
  { value: 'total', titulo: 'Pago total', detalle: 'Transferís todo ahora y retirás sin pagar.' },
  { value: 'sin_sena', titulo: 'Sin seña', detalle: 'Pagás todo al retirar. Un empleado confirma tu pedido.' },
];

// Mismos estilos de campo que el checkout de la tienda. En móvil el texto es de
// 16px: por debajo, iOS hace zoom al enfocar el campo.
const inputClass =
  'w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-base text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 sm:text-sm';
const labelClass = 'mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500';
const cardClass = 'rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900';

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export default function SanguchitosPage() {
  const { showToast, ToastContainer } = useToast();
  // El catálogo y los precios son los de Pedidos. Los precios de acá son solo
  // informativos: el servidor los vuelve a leer y calcula el total real.
  const { categoriasVariedad } = useVariedadesCatalogo({ destino: 'pedidos' });
  const { getPrecio } = usePrecioVariedades({ destino: 'pedidos' });

  const confirmandoRef = useRef(false);
  const [confirmando, setConfirmando] = useState(false);

  const [seleccion, setSeleccion] = useState<SeleccionSanguchitos>({});
  const [busqueda, setBusqueda] = useState('');
  const [panModal, setPanModal] = useState<{ variedad: string; cantidad: number; pan: string | null } | null>(null);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);

  const [fechaMin, setFechaMin] = useState('');
  const [fechaRetiro, setFechaRetiro] = useState('');
  const [turno, setTurno] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [modoPago, setModoPago] = useState<ModoPagoSanguchitos>('sena');
  const [comprobante, setComprobante] = useState<File | null>(null);

  const [whatsappPhone, setWhatsappPhone] = useState(DEFAULT_WHATSAPP_PHONE);
  const [transferAlias, setTransferAlias] = useState(DEFAULT_TRANSFER_ALIAS);
  const [tiendaAbierta, setTiendaAbierta] = useState(true);
  const [creado, setCreado] = useState<{ pedido: PedidoCreado; comprobanteFallo: boolean } | null>(null);

  useLockBodyScroll(showMobileCart || showCheckout || !!panModal);

  // La fecha mínima se calcula en el cliente: depende del reloj de quien abre la
  // página y calcularla en el render del servidor puede desfasarse un día.
  useEffect(() => {
    setFechaMin(fechaMinimaRetiro());
  }, []);

  useEffect(() => {
    const cargar = async () => {
      try {
        const response = await fetch('/api/tienda-virtual/settings', { cache: 'no-store' });
        const json = await response.json().catch(() => ({}));
        if (json?.settings?.whatsappPhone) setWhatsappPhone(String(json.settings.whatsappPhone));
        if (json?.settings?.transferAlias) setTransferAlias(String(json.settings.transferAlias));
        setTiendaAbierta(json?.settings?.enabled !== false);
      } catch {
        // Sin configuración se usan los valores por defecto.
      }
    };
    void cargar();
  }, []);

  // Solo se ofrecen Sandwiches: Bocaditos y Picadas tienen cantidad libre y no
  // entran en la regla de múltiplos de 8 de los Sanguchitos.
  const opcionesVariedad = useMemo(
    () => categoriasVariedad.find((c) => c.label === 'Sandwiches')?.opciones ?? [],
    [categoriasVariedad]
  );

  const preciosVigentes = useMemo(
    () => Object.fromEntries(opcionesVariedad.map((o) => [o.value, getPrecio(o.value)])),
    [opcionesVariedad, getPrecio]
  );

  const variedadesVisibles = useMemo(() => {
    const termino = sinTildes(busqueda.trim());
    if (!termino) return opcionesVariedad;
    return opcionesVariedad.filter((o) => sinTildes(o.value).includes(termino));
  }, [opcionesVariedad, busqueda]);

  const items = Object.entries(seleccion);
  const { unidades, lineas, total } = totalesSeleccion(seleccion, preciosVigentes);
  const montos = calcularMontos(total, modoPago);
  const pideComprobante = requiereComprobante(modoPago);
  const carritoLleno = lineas >= MAX_LINEAS_SANGUCHITOS;

  const agregarConPan = () => {
    if (!panModal?.pan) return;
    const antes = seleccion;
    const despues = agregarUnidades(antes, panModal.variedad, panModal.pan, panModal.cantidad);
    if (despues === antes) {
      showToast(
        carritoLleno
          ? `El pedido admite hasta ${MAX_LINEAS_SANGUCHITOS} líneas.`
          : `El máximo es ${MAX_CANTIDAD} por variedad y pan.`,
        'info'
      );
    } else {
      setSeleccion(despues);
    }
    setPanModal(null);
  };

  const abrirCheckout = () => {
    if (lineas === 0) {
      showToast('Tu carrito está vacío.', 'info');
      return;
    }
    setShowMobileCart(false);
    setShowCheckout(true);
  };

  const copiarAlias = async () => {
    try {
      await navigator.clipboard.writeText(transferAlias);
      showToast('Alias copiado.', 'success');
    } catch {
      showToast('No pudimos copiar el alias. Copialo a mano.', 'error');
    }
  };

  const abrirWhatsApp = (mensaje: string) => {
    const phone = whatsappPhone.replace(/\D/g, '');
    const text = encodeURIComponent(mensaje);
    const webUrl = `https://wa.me/${phone}?text=${text}`;
    const esMovil = /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent);
    if (esMovil) {
      window.location.href = `whatsapp://send?phone=${phone}&text=${text}`;
      window.setTimeout(() => window.open(webUrl, '_blank', 'noopener,noreferrer'), 1200);
      return;
    }
    window.open(webUrl, '_blank', 'noopener,noreferrer');
  };

  const enviarPedido = async () => {
    // Un ref y no solo el estado: dos toques en el mismo cuadro leen ambos el
    // valor viejo del estado y crearían dos pedidos iguales.
    if (confirmandoRef.current) return;

    const entrada = {
      tipo: 'sanguchitos',
      lineas: lineasDesdeSeleccion(seleccion),
      fechaRetiro,
      turno,
      modoPago,
      clienteNombre,
      telefono,
    };

    const validado = validarPedidoSanguchitos(entrada, preciosVigentes, hoyIsoLocal());
    if (!validado.ok) {
      showToast(validado.error, 'error');
      return;
    }
    if (pideComprobante && !comprobante) {
      showToast('Adjuntá el comprobante de la transferencia para continuar.', 'error');
      return;
    }
    if (comprobante && comprobante.size > MAX_COMPROBANTE_BYTES) {
      showToast('El comprobante supera los 10 MB.', 'error');
      return;
    }

    confirmandoRef.current = true;
    setConfirmando(true);
    try {
      const respuesta = await fetch('/api/tienda-virtual/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: entrada }),
      });
      const json = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok || !json?.ok || !json?.order) {
        throw new Error(String(json?.error || 'No se pudo guardar el pedido.'));
      }
      const pedido = json.order as PedidoCreado;
      const montoSena = Number(pedido.montoSena ?? 0);

      // El pedido ya existe: si el comprobante falla no se vuelve a crear, se
      // avisa y se sigue por WhatsApp, donde el cliente puede enviarlo.
      let comprobanteFallo = false;
      if (pideComprobante && comprobante) {
        try {
          const formData = new FormData();
          formData.append('file', comprobante);
          formData.append('orderId', pedido.id);
          const subida = await fetch('/api/tienda-virtual/orders/proof/upload', { method: 'POST', body: formData });
          const subidaJson = await subida.json().catch(() => ({}));
          if (!subida.ok || !subidaJson?.ok) throw new Error('subida');

          const registro = await fetch('/api/tienda-virtual/orders/proof', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: pedido.id,
              monto: montoSena,
              fileUrl: String(subidaJson.fileUrl || ''),
              fileType: subidaJson.fileType === 'pdf' ? 'pdf' : 'imagen',
            }),
          });
          const registroJson = await registro.json().catch(() => ({}));
          if (!registro.ok || !registroJson?.ok) throw new Error('registro');
        } catch {
          comprobanteFallo = true;
        }
      }

      setShowCheckout(false);
      setCreado({ pedido, comprobanteFallo });
      abrirWhatsApp(
        armarMensajeWhatsApp({
          id: pedido.id,
          clienteNombre: pedido.clienteNombre,
          fechaRetiro: pedido.fechaRetiro,
          turno: pedido.horaRetiro,
          modoPago: pedido.modoPago,
          total: pedido.total,
          montoSena,
          lineas: pedido.items.map((item) => ({
            variedad: item.id,
            tipoPan: String(item.tipoPan ?? ''),
            cantidad: item.cantidad,
            subtotal: item.subtotal,
          })),
        })
      );
    } catch (error) {
      console.error('Error generando pedido de Sanguchitos:', error);
      const detalle = error instanceof Error ? error.message.trim() : '';
      showToast(detalle || 'No se pudo enviar el pedido.', 'error');
    } finally {
      confirmandoRef.current = false;
      setConfirmando(false);
    }
  };

  const nuevoPedido = () => {
    setSeleccion({});
    setBusqueda('');
    setFechaRetiro('');
    setTurno('');
    setClienteNombre('');
    setTelefono('');
    setModoPago('sena');
    setComprobante(null);
    setCreado(null);
  };

  if (!tiendaAbierta) {
    return (
      <div className="app-module mx-auto flex min-h-[80vh] w-full max-w-2xl items-center px-4">
        <section className="module-hero w-full p-8 text-center">
          <img src="/logo-las-delicias.svg" alt="Las Delicias" className="mx-auto h-40 w-40 object-contain" />
          <h1 className="mt-4 text-2xl font-extrabold text-brand dark:text-dark-accent">Tienda cerrada</h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            En este momento no estamos recibiendo pedidos. Volvé a intentarlo más tarde.
          </p>
        </section>
      </div>
    );
  }

  if (creado) {
    const { pedido, comprobanteFallo } = creado;
    const m = calcularMontos(pedido.total, pedido.modoPago);
    return (
      <div className="app-module mx-auto w-full max-w-xl space-y-4 px-3 pb-10 pt-10 sm:px-6">
        <ToastContainer />
        <section className={`${cardClass} text-center`}>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <Check className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-xl font-extrabold text-brand dark:text-dark-accent">Pedido registrado</h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
            Tu pedido <span className="font-bold text-brand">#{pedido.id.toUpperCase()}</span> quedó a la espera de
            confirmación. Te avisamos por WhatsApp.
          </p>
          <dl className="mt-4 space-y-1 text-left text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-500">Retiro</dt>
              <dd className="font-semibold text-zinc-800 dark:text-zinc-100">
                {etiquetaDiaLarga(pedido.fechaRetiro)} · {formatHoraRetiroDisplay(pedido.horaRetiro)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-500">Total</dt>
              <dd className="font-semibold tabular-nums text-zinc-800 dark:text-zinc-100">{formatCurrency(m.total)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-500">Saldo al retirar</dt>
              <dd className="font-semibold tabular-nums text-zinc-800 dark:text-zinc-100">{formatCurrency(m.saldo)}</dd>
            </div>
          </dl>
          {comprobanteFallo && (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-800">
              No pudimos subir tu comprobante. Enviánoslo por WhatsApp junto con el número de pedido.
            </p>
          )}
          <button
            type="button"
            onClick={nuevoPedido}
            className="mt-5 h-11 w-full rounded-lg bg-brand text-sm font-semibold text-white transition hover:bg-brand/90 active:scale-[0.98]"
          >
            Hacer otro pedido
          </button>
        </section>
      </div>
    );
  }

  // Contenido del carrito: es el mismo en la columna de escritorio y en el
  // panel del celular, igual que en la tienda.
  const contenidoCarrito = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 text-sm font-bold tracking-[0.14em] text-zinc-500">
            <ShoppingCart className="h-4 w-4" />
            Tu carrito
          </h2>
          <p className="text-sm text-zinc-500">Revisa tu pedido antes de enviarlo.</p>
        </div>
        <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
          {unidades} sanguchitos
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-500">Todavia no agregaste productos a tu carrito.</p>
      ) : (
        <div className="mt-4 space-y-2">
          {items.map(([clave, linea]) => (
            <div
              key={clave}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/60"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{linea.variedad}</p>
                  <p className="text-xs font-medium text-brand dark:text-dark-accent">{linea.pan}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSeleccion((prev) => quitarLinea(prev, clave))}
                  aria-label={`Quitar ${linea.variedad} (${linea.pan})`}
                  className="shrink-0 rounded p-0.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <div className="inline-flex items-center rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                  <button
                    type="button"
                    onClick={() => setSeleccion((prev) => cambiarCantidad(prev, clave, -1))}
                    aria-label={`Restar ${MIN_CANTIDAD} de ${linea.variedad}`}
                    className="px-2.5 py-1 text-sm font-bold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    -
                  </button>
                  <span className="min-w-6 text-center text-xs font-semibold tabular-nums text-zinc-700 dark:text-zinc-200">
                    {linea.cantidad}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSeleccion((prev) => cambiarCantidad(prev, clave, 1))}
                    disabled={linea.cantidad >= MAX_CANTIDAD}
                    aria-label={`Sumar ${MIN_CANTIDAD} de ${linea.variedad}`}
                    className="px-2.5 py-1 text-sm font-bold text-zinc-600 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    +
                  </button>
                </div>
                <p className="text-sm font-bold tabular-nums text-brand">
                  {formatCurrency((preciosVigentes[linea.variedad] ?? 0) * linea.cantidad)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
        <span className="text-sm font-bold text-zinc-700 dark:text-zinc-200">Total</span>
        <span className="text-base font-bold tabular-nums text-zinc-900 dark:text-white">{formatCurrency(total)}</span>
      </div>

      <button
        type="button"
        onClick={abrirCheckout}
        disabled={items.length === 0}
        className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Check className="h-4 w-4" />
        Finalizar pedido
      </button>
    </>
  );

  const pasoCheckout = !clienteNombre.trim() || !telefono.trim() ? 1 : !fechaRetiro || !turno ? 2 : 3;
  const etiquetasPaso = ['Tus datos', 'Retiro y pago', 'Listo'];

  return (
    <div className="app-module mx-auto w-full max-w-screen-2xl space-y-3 px-0 pb-28 pt-5 sm:px-6 sm:pt-10 lg:px-8 xl:pb-8">
      <ToastContainer />

      <header className="module-hero flex flex-col gap-1.5 px-3 sm:px-0">
        <Link
          href="/tienda-virtual"
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-brand"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Volver a la tienda
        </Link>
        <h1 className="text-lg font-extrabold leading-tight text-brand dark:text-dark-accent sm:text-2xl md:text-3xl">
          Pedí tus sanguchitos
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
          Se piden de a {MIN_CANTIDAD} por variedad. Retirás en el local desde mañana.
        </p>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className={cardClass}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar variedad"
              className={`${inputClass} pl-10`}
            />
          </div>

          {carritoLleno && (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-300">
              Llegaste al máximo de {MAX_LINEAS_SANGUCHITOS} líneas por pedido.
            </p>
          )}

          {opcionesVariedad.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">Cargando productos...</p>
          ) : variedadesVisibles.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">No encontramos productos con esa busqueda.</p>
          ) : (
            <div className="mt-2 divide-y divide-zinc-100 px-1 dark:divide-zinc-800">
              {variedadesVisibles.map((opcion) => {
                const nombre = opcion.value;
                const enCarrito = unidadesDeVariedad(seleccion, nombre);
                return (
                  <article key={nombre} className="flex items-center gap-3 py-3">
                    <div className="flex min-w-0 flex-1 flex-col justify-center">
                      <p className="font-bold leading-snug text-zinc-900 dark:text-white">{nombre}</p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">De {MIN_CANTIDAD} a {MAX_CANTIDAD} unidades, de a {STEP_CANTIDAD}</p>
                      <p className="mt-1.5 text-base font-bold tabular-nums text-zinc-900 dark:text-white">
                        {formatCurrency(getPrecio(nombre))}
                        <span className="ml-1 text-xs font-medium text-zinc-500">c/u</span>
                      </p>
                      {enCarrito > 0 && (
                        <p className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                          <Check className="h-2.5 w-2.5" /> En tu carrito · {enCarrito}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPanModal({ variedad: nombre, cantidad: MIN_CANTIDAD, pan: null })}
                      aria-label={`Agregar ${nombre}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-bold text-white shadow-md transition hover:bg-brand/90 active:scale-90"
                    >
                      +
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="hidden xl:sticky xl:top-6 xl:block xl:h-fit">
          <section className={cardClass}>{contenidoCarrito}</section>
        </aside>
      </div>

      {/* Barra del carrito - móvil */}
      <div className="fixed bottom-0 left-0 right-0 z-[80] xl:hidden">
        {items.length > 0 ? (
          <div className="bg-white/95 px-3 py-3 shadow-xl backdrop-blur-sm dark:bg-zinc-900/95">
            <button
              type="button"
              onClick={() => setShowMobileCart(true)}
              className="relative flex w-full items-center justify-between rounded-md bg-emerald-500 px-5 py-3.5 shadow-lg transition hover:bg-emerald-600 active:scale-[0.98]"
            >
              <div className="relative">
                <ShoppingCart className="h-5 w-5 text-white" />
                <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-emerald-600">
                  {unidades}
                </span>
              </div>
              <span className="text-xl font-bold tabular-nums text-white">{formatCurrency(total)}</span>
              <span className="w-5" />
            </button>
          </div>
        ) : null}
      </div>

      {showMobileCart && (
        <ModalPortal>
          <div className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-sm xl:hidden" onClick={() => setShowMobileCart(false)}>
            <div
              className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-2 flex flex-col rounded-t-2xl bg-white px-4 pt-2 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setShowMobileCart(false)}
                  aria-label="Volver a la tienda"
                  className="-mx-4 flex w-[calc(100%+2rem)] justify-center pb-1 text-zinc-300 transition hover:text-zinc-500 dark:text-zinc-600 dark:hover:text-zinc-400"
                >
                  <ChevronDown className="h-6 w-10" strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowMobileCart(false)}
                  aria-label="Cerrar carrito"
                  className="absolute right-4 top-7 shrink-0 rounded-full border border-zinc-200 p-1.5 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {contenidoCarrito}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Armado de la línea: pan y cantidad se eligen y recién el botón final agrega. */}
      {panModal && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setPanModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="armado-titulo"
            className="reveal-up w-full max-w-sm rounded-t-2xl bg-white px-5 pb-5 pt-4 shadow-xl dark:bg-zinc-900 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id="armado-titulo" className="truncate text-lg font-bold text-zinc-900 dark:text-white">
                  {panModal.variedad}
                </h3>
                <p className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {formatCurrency(getPrecio(panModal.variedad))} c/u
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPanModal(null)}
                className="-mr-1 shrink-0 rounded-full p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Pan: control segmentado. Elegir no agrega nada. */}
            <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Pan</p>
            <div role="radiogroup" aria-label="Tipo de pan" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-white/5">
              {TIPOS_PAN.map((tipo) => {
                const activo = panModal.pan === tipo;
                return (
                  <button
                    key={tipo}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    onClick={() => setPanModal((prev) => prev && { ...prev, pan: tipo })}
                    className={`rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                      activo
                        ? 'bg-white text-brand shadow-sm ring-1 ring-zinc-200/80 dark:bg-zinc-800 dark:text-dark-accent dark:ring-white/10'
                        : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    {tipo}
                  </button>
                );
              })}
            </div>

            {/* Cantidad: número grande con -/+ de a 8. */}
            <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Cantidad</p>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPanModal((prev) => prev && { ...prev, cantidad: normalizarCantidad(prev.cantidad - STEP_CANTIDAD) })}
                disabled={panModal.cantidad <= MIN_CANTIDAD}
                aria-label={`Restar ${STEP_CANTIDAD}`}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-200 text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100 dark:border-white/10 dark:text-zinc-200 dark:hover:bg-white/5"
              >
                <Minus className="h-5 w-5" />
              </button>
              <div className="text-center" aria-live="polite">
                <p className="text-4xl font-extrabold leading-none tabular-nums text-zinc-900 dark:text-white">{panModal.cantidad}</p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">de a {STEP_CANTIDAD}</p>
              </div>
              <button
                type="button"
                onClick={() => setPanModal((prev) => prev && { ...prev, cantidad: normalizarCantidad(prev.cantidad + STEP_CANTIDAD) })}
                disabled={panModal.cantidad >= MAX_CANTIDAD}
                aria-label={`Sumar ${STEP_CANTIDAD}`}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white transition hover:bg-brand/90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={agregarConPan}
              disabled={!panModal.pan}
              className="mt-5 flex h-12 w-full items-center justify-between rounded-xl bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 disabled:active:scale-100 dark:disabled:bg-white/10 dark:disabled:text-zinc-400"
            >
              {panModal.pan ? (
                <>
                  <span>Agregar {panModal.cantidad}</span>
                  <span className="tabular-nums">{formatCurrency(getPrecio(panModal.variedad) * panModal.cantidad)}</span>
                </>
              ) : (
                <span className="w-full text-center">Elegí el pan para agregar</span>
              )}
            </button>
          </div>
        </div>
      )}

      {showCheckout && (
        <ModalPortal>
          <div
            className="fixed inset-x-0 bottom-0 top-0 z-[9999] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={() => (confirmando ? null : setShowCheckout(false))}
          >
            <div
              className="w-full max-w-xl overflow-y-auto overflow-x-hidden rounded-t-2xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 sm:rounded-md sm:p-6"
              style={{ maxHeight: '92dvh' }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-xl font-bold text-zinc-900 dark:text-white">Finalizar pedido</h3>

              <div className="mt-3 flex items-center gap-1.5">
                {[1, 2, 3].map((s) => (
                  <div key={s} className="flex items-center gap-1.5">
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${pasoCheckout >= s ? 'bg-brand text-white' : 'bg-zinc-200 text-zinc-400 dark:bg-zinc-700'}`}
                    >
                      {pasoCheckout > s ? <Check className="h-3.5 w-3.5" /> : s}
                    </div>
                    {s < 3 && (
                      <div className={`h-0.5 w-6 rounded transition ${pasoCheckout > s ? 'bg-brand' : 'bg-zinc-200 dark:bg-zinc-700'}`} />
                    )}
                  </div>
                ))}
                <span className="ml-1 text-xs text-zinc-500 dark:text-zinc-400">{etiquetasPaso[pasoCheckout - 1]}</span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="cliente-nombre">
                    ¿Cómo es tu nombre?
                  </label>
                  <input
                    id="cliente-nombre"
                    type="text"
                    value={clienteNombre}
                    onChange={(e) => setClienteNombre(e.target.value)}
                    autoComplete="name"
                    placeholder="Escribe tu nombre"
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="cliente-telefono">
                    ¿A qué número te avisamos?
                  </label>
                  <input
                    id="cliente-telefono"
                    type="tel"
                    inputMode="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    autoComplete="tel"
                    placeholder="Ej: 381 555 1234"
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="fecha-retiro">
                    ¿Qué día lo retirás?
                  </label>
                  <input
                    id="fecha-retiro"
                    type="date"
                    min={fechaMin}
                    value={fechaRetiro}
                    onChange={(e) => setFechaRetiro(e.target.value)}
                    className={inputClass}
                  />
                  {fechaRetiro && (
                    <p className="mt-1 text-xs font-medium capitalize text-brand">{etiquetaDiaLarga(fechaRetiro)}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <span className={labelClass}>¿En qué horario?</span>
                  <div className="grid grid-cols-3 gap-2">
                    {RETIRO_TURNOS.map((opcion) => {
                      const elegido = turno === opcion.value;
                      return (
                        <button
                          key={opcion.value}
                          type="button"
                          onClick={() => setTurno(opcion.value)}
                          aria-pressed={elegido}
                          className={`rounded-lg border px-2 py-2.5 text-sm font-semibold transition-colors ${
                            elegido
                              ? 'border-brand bg-brand/10 text-brand'
                              : 'border-zinc-200 bg-white text-zinc-600 hover:border-brand/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
                          }`}
                        >
                          {opcion.label}
                          <span className="block text-xs font-normal opacity-70">{opcion.value.slice(0, 5)} hs</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <span className={labelClass}>¿Cómo pagás?</span>
                  <div role="radiogroup" aria-label="Forma de pago" className="space-y-2">
                    {MODOS.map((modo) => {
                      const activo = modoPago === modo.value;
                      return (
                        <button
                          key={modo.value}
                          type="button"
                          role="radio"
                          aria-checked={activo}
                          onClick={() => setModoPago(modo.value)}
                          className={`block w-full rounded-lg border px-3 py-2 text-left transition ${
                            activo
                              ? 'border-brand bg-brand/10'
                              : 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <span
                            className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${activo ? 'text-brand' : 'text-zinc-700 dark:text-zinc-200'}`}
                          >
                            {modo.titulo}
                            {modo.value === 'sena' && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                Recomendada
                              </span>
                            )}
                          </span>
                          <span className="block text-xs text-zinc-500 dark:text-zinc-400">{modo.detalle}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 sm:col-span-2">
                  <div className="flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-300">Total del pedido</span>
                    <span className="font-bold tabular-nums text-zinc-900 dark:text-white">{formatCurrency(total)}</span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-300">Transferís ahora</span>
                    <span className="font-bold tabular-nums text-brand">{formatCurrency(montos.sena)}</span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-zinc-600 dark:text-zinc-300">Pagás al retirar</span>
                    <span className="font-semibold tabular-nums text-zinc-900 dark:text-white">
                      {formatCurrency(montos.saldo)}
                    </span>
                  </div>
                </div>

                {pideComprobante ? (
                  <div className="space-y-2 sm:col-span-2">
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">
                      Transferí {formatCurrency(montos.sena)} a este alias y adjuntá el comprobante.
                    </p>
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                      <span className="min-w-0 truncate font-mono text-sm font-semibold text-zinc-900 dark:text-white">
                        {transferAlias}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copiarAlias()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-white active:scale-95 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-700"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copiar
                      </button>
                    </div>
                    <label
                      htmlFor="comprobante"
                      className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-300 px-3 text-sm text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">
                        {comprobante ? comprobante.name : 'Adjuntar comprobante (imagen o PDF)'}
                      </span>
                    </label>
                    <input
                      id="comprobante"
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      onChange={(e) => setComprobante(e.target.files?.[0] ?? null)}
                    />
                  </div>
                ) : (
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 sm:col-span-2">
                    No hace falta comprobante: un empleado revisa y confirma tu pedido.
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={confirmando}
                  onClick={() => setShowCheckout(false)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={confirmando}
                  onClick={() => void enviarPedido()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {!confirmando && <MessageCircle className="h-4 w-4" />}
                  {confirmando ? 'Procesando...' : 'Enviar pedido por WhatsApp'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
