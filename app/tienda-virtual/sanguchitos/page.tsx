'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bike, Check, Copy, Leaf, LoaderCircle, MapPin, MessageCircle, Minus, Plus, Search, Store, X } from 'lucide-react';
import Hoja from '@/components/tiendaVirtual/Hoja';
import { Chip, ControlCantidad, Opcion } from '@/components/tiendaVirtual/Controles';
import { BarraCarrito, CarritoVacio, FilaCarrito, PieCarrito } from '@/components/tiendaVirtual/Carrito';
import { Aviso, EsqueletoCatalogo, EstadoCentral, Paso } from '@/components/tiendaVirtual/Piezas';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { useToast } from '@/hooks/useToast';
import { usePrecioVariedades } from '@/hooks/usePrecioVariedades';
import { useVariedadesCatalogo } from '@/hooks/useVariedadesCatalogo';
import { formatCurrency } from '@/lib/format';
import { etiquetaDiaLarga, hoyIsoLocal } from '@/lib/fechas';
import { MAX_CANTIDAD, MIN_CANTIDAD, STEP_CANTIDAD, TIPOS_PAN } from '@/lib/pedidos/form-constants';
import { formatTurnoConRango, rangoTurnoRetiro } from '@/lib/pedidos/turnos';
import {
  MAX_LINEAS_SANGUCHITOS,
  MENSAJE_DOMINGO_SOLO_MANANA,
  MENSAJE_ENVIO_PAGO_TOTAL,
  TURNO_ENVIO,
  armarMensajeWhatsApp,
  calcularMontos,
  envioPermitidoEn,
  fechaMinimaRetiro,
  mensajeFechaSinEnvio,
  modosPagoPara,
  requiereComprobante,
  turnoPermitidoEn,
  turnosPara,
  validarPedidoSanguchitos,
  type ModalidadSanguchitos,
  type ModoPagoSanguchitos,
} from '@/lib/tiendaVirtual/sanguchitos';
import { esVariedadVeggie } from '@/lib/tiendaVirtual/veggie';
import { isDentroDeZonaEnvio } from '@/lib/tiendaVirtual/zonaEnvio';
import { useSugerenciasDireccion } from '@/hooks/useSugerenciasDireccion';
import { useDisponibilidadCupo } from '@/hooks/useDisponibilidadCupo';
import {
  FRANJAS_CUPO,
  evaluarCupoDia,
  evaluarCupoFranja,
  franjaAgotada,
  franjaDeHora,
  mensajeCupoNoVerificado,
  resumenFranjas,
} from '@/lib/capacidad';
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
// Los Sanguchitos entran por Don Bosco (SUCURSAL_SANGUCHITOS).
const DIRECCION_LOCAL = 'Don Bosco 1715, San Miguel de Tucumán';

type PedidoCreado = {
  id: string;
  total: number;
  montoSena: number | null;
  modoPago: ModoPagoSanguchitos;
  clienteNombre: string;
  fechaRetiro: string;
  horaRetiro: string;
  modalidadEntrega: 'takeaway' | 'delivery';
  costoEnvio: number;
  direccionEntrega: string | null;
  items: Array<{ id: string; cantidad: number; subtotal: number; tipoPan?: string | null }>;
};

const MODOS: Array<{ value: ModoPagoSanguchitos; titulo: string; detalle: string }> = [
  { value: 'sena', titulo: 'Seña del 50%', detalle: 'Transferís la mitad ahora y el resto al recibirlo.' },
  { value: 'total', titulo: 'Pago total', detalle: 'Transferís todo ahora y no pagás nada al recibirlo.' },
  { value: 'sin_sena', titulo: 'Sin seña', detalle: 'Pagás todo al recibirlo. Un empleado confirma tu pedido.' },
];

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

  const [modalidad, setModalidad] = useState<ModalidadSanguchitos | null>(null);
  const [direccion, setDireccion] = useState('');
  // Coordenadas de la dirección elegida de las sugerencias. null => no validada aún.
  const [coordsDireccion, setCoordsDireccion] = useState<{ lat: string; lon: string } | null>(null);
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
  const [deliveryCost, setDeliveryCost] = useState(0);

  const [fechaMin, setFechaMin] = useState('');
  const [fechaRetiro, setFechaRetiro] = useState('');
  const [turno, setTurno] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [modoPago, setModoPago] = useState<ModoPagoSanguchitos>('sena');

  const [whatsappPhone, setWhatsappPhone] = useState(DEFAULT_WHATSAPP_PHONE);
  const [transferAlias, setTransferAlias] = useState(DEFAULT_TRANSFER_ALIAS);
  const [tiendaAbierta, setTiendaAbierta] = useState(true);
  const [creado, setCreado] = useState<{ pedido: PedidoCreado } | null>(null);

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
        // Mismo costo de envío que la tienda. Es informativo: el servidor lo vuelve a leer.
        setDeliveryCost(Math.max(0, Math.round(Number(json?.settings?.deliveryCost || 0))));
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

  const [soloVeggie, setSoloVeggie] = useState(false);
  const hayVeggies = useMemo(() => opcionesVariedad.some((o) => esVariedadVeggie(o.value)), [opcionesVariedad]);

  const variedadesVisibles = useMemo(() => {
    const termino = sinTildes(busqueda.trim());
    return opcionesVariedad.filter(
      (o) => (!soloVeggie || esVariedadVeggie(o.value)) && (!termino || sinTildes(o.value).includes(termino))
    );
  }, [opcionesVariedad, busqueda, soloVeggie]);

  const esEnvio = modalidad === 'envio';
  const { sugerencias, cargando: buscandoDireccion } = useSugerenciasDireccion(direccion, showCheckout && esEnvio);
  const direccionFueraDeZona = Boolean(coordsDireccion) && !isDentroDeZonaEnvio(coordsDireccion?.lat, coordsDireccion?.lon);
  const fechaSinEnvio = esEnvio && Boolean(fechaRetiro) && !envioPermitidoEn(fechaRetiro);

  const items = Object.entries(seleccion);
  const { unidades, lineas, total } = totalesSeleccion(seleccion, preciosVigentes);
  const costoEnvio = esEnvio ? deliveryCost : 0;
  // La seña y el pago total se calculan sobre productos + envío.
  const montos = calcularMontos(total + costoEnvio, modoPago);
  const pideComprobante = requiereComprobante(modoPago);
  const carritoLleno = lineas >= MAX_LINEAS_SANGUCHITOS;

  // Cupo de producción (fiestas): el día y cada franja (mañana = 9 y 12 hs,
  // tarde = 18 hs). El servidor lo vuelve a controlar al enviar.
  const { cupo, recargar: recargarCupo } = useDisponibilidadCupo(fechaRetiro, showCheckout);
  const evaluacionCupo =
    cupo.estado !== 'listo'
      ? null
      : turno
      ? evaluarCupoFranja({ disponibilidad: cupo.disponibilidad, franja: franjaDeHora(turno), unidades })
      : evaluarCupoDia(cupo.disponibilidad, unidades);
  const turnoAgotado = (valor: string) => {
    if (cupo.estado !== 'listo') return false;
    const franja = franjaDeHora(valor);
    return franja ? franjaAgotada(cupo.disponibilidad, franja) : false;
  };
  const hayFranjaLibre =
    cupo.estado === 'listo' && FRANJAS_CUPO.some((f) => !franjaAgotada(cupo.disponibilidad, f));
  const avisoCupo =
    cupo.estado === 'verificando'
      ? 'Verificando disponibilidad para ese día.'
      : cupo.estado === 'error'
      ? mensajeCupoNoVerificado(fechaRetiro)
      : evaluacionCupo?.mensaje ?? null;
  const bloqueadoCupo = Boolean(avisoCupo);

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

  const elegirModalidad = (nueva: ModalidadSanguchitos) => {
    setModalidad(nueva);
    // El envío es solo a la mañana: es el único turno que se ofrece.
    if (nueva === 'envio') {
      setTurno(TURNO_ENVIO);
      // Un envío se paga siempre por completo.
      setModoPago('total');
    }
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

    if (!modalidad) {
      showToast('Elegí si lo retirás o te lo enviamos.', 'error');
      return;
    }

    const entrada = {
      tipo: 'sanguchitos',
      lineas: lineasDesdeSeleccion(seleccion),
      fechaRetiro,
      turno,
      modoPago,
      clienteNombre,
      telefono,
      modalidad,
      ...(esEnvio ? { direccion, lat: coordsDireccion?.lat ?? '', lon: coordsDireccion?.lon ?? '' } : {}),
    };

    const validado = validarPedidoSanguchitos(entrada, preciosVigentes, hoyIsoLocal(), { costoEnvio: deliveryCost });
    if (!validado.ok) {
      showToast(validado.error, 'error');
      return;
    }

    if (avisoCupo) {
      showToast(avisoCupo, 'error');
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

      setShowCheckout(false);
      setCreado({ pedido });
      abrirWhatsApp(
        armarMensajeWhatsApp({
          id: pedido.id,
          clienteNombre: pedido.clienteNombre,
          fechaRetiro: pedido.fechaRetiro,
          turno: pedido.horaRetiro,
          modoPago: pedido.modoPago,
          total: pedido.total,
          montoSena,
          modalidad: pedido.modalidadEntrega === 'delivery' ? 'envio' : 'retiro',
          direccion: pedido.direccionEntrega,
          costoEnvio: pedido.costoEnvio,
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
      // El rechazo pudo ser por cupo: se vuelve a consultar lo que queda.
      recargarCupo();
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
    setModalidad(null);
    setDireccion('');
    setCoordsDireccion(null);
    setMostrarSugerencias(false);
    setClienteNombre('');
    setTelefono('');
    setModoPago('sena');
    setCreado(null);
  };

  if (!tiendaAbierta) {
    return (
      <div className="tienda flex min-h-[85dvh] items-center py-12">
        <EstadoCentral titulo="La tienda está cerrada por ahora">
          <p className="mt-2 text-base text-tv-tinta-2">
            En este momento no estamos recibiendo pedidos. Volvé a intentarlo más tarde.
          </p>
          <Link href="/tienda-virtual" className="tv-btn-secundario tv-press mt-6">
            <ArrowLeft className="h-5 w-5" strokeWidth={2.25} /> Volver a la tienda
          </Link>
        </EstadoCentral>
      </div>
    );
  }

  if (creado) {
    const { pedido } = creado;
    const faltaComprobante = requiereComprobante(pedido.modoPago);
    const fueEnvio = pedido.modalidadEntrega === 'delivery';
    const envioCreado = fueEnvio ? Math.max(0, Number(pedido.costoEnvio || 0)) : 0;
    const m = calcularMontos(pedido.total + envioCreado, pedido.modoPago);
    return (
      <div className="tienda flex min-h-[100dvh] items-center py-10">
        <ToastContainer />
        <EstadoCentral
          ilustracion={
            <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-tv-ok-suave text-tv-ok">
              <Check className="h-12 w-12" strokeWidth={2.5} />
            </span>
          }
          titulo="Pedido registrado"
        >
          <p className="mt-2 text-base text-tv-tinta-2">
            Tu pedido <span className="font-extrabold tabular-nums text-tv-tinta">#{pedido.id.toUpperCase()}</span> quedó a la
            espera de confirmación. Te avisamos por WhatsApp.
          </p>

          <dl className="mt-6 w-full space-y-3 rounded-3xl border border-tv-borde bg-tv-superficie p-5 text-left">
            <div className="flex justify-between gap-3">
              <dt className="text-base text-tv-tinta-2">{fueEnvio ? 'Envío' : 'Retiro'}</dt>
              <dd className="text-right text-base font-bold text-tv-tinta">
                {etiquetaDiaLarga(pedido.fechaRetiro)} · {formatTurnoConRango(pedido.horaRetiro)}
              </dd>
            </div>
            {fueEnvio && pedido.direccionEntrega && (
              <div className="flex justify-between gap-3">
                <dt className="text-base text-tv-tinta-2">Dirección</dt>
                <dd className="text-right text-base font-semibold text-tv-tinta">{pedido.direccionEntrega}</dd>
              </div>
            )}
            {fueEnvio && (
              <div className="flex justify-between gap-3 border-t border-tv-borde pt-3">
                <dt className="text-base text-tv-tinta-2">Costo de envío</dt>
                <dd className="text-base font-bold tabular-nums text-tv-tinta">{formatCurrency(envioCreado)}</dd>
              </div>
            )}
            <div className={`flex justify-between gap-3 ${fueEnvio ? '' : 'border-t border-tv-borde pt-3'}`}>
              <dt className="text-base text-tv-tinta-2">Total</dt>
              <dd className="text-base font-bold tabular-nums text-tv-tinta">{formatCurrency(m.total)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-base text-tv-tinta-2">{fueEnvio ? 'Saldo al recibir' : 'Saldo al retirar'}</dt>
              <dd className="text-lg font-extrabold tabular-nums text-tv-tinta">{formatCurrency(m.saldo)}</dd>
            </div>
          </dl>

          {faltaComprobante && (
            <div className="mt-4 w-full text-left">
              <Aviso tono="aviso" icono={<MessageCircle className="h-[1.1rem] w-[1.1rem]" />}>
                Mandanos el comprobante de la transferencia por WhatsApp para que podamos confirmar tu pedido.
              </Aviso>
            </div>
          )}

          <button type="button" onClick={nuevoPedido} className="tv-btn-primario tv-press mt-6 h-14 w-full">
            Hacer otro pedido
          </button>
          <Link
            href="/tienda-virtual"
            className="mt-2 inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-base font-semibold text-tv-tinta-2 transition-colors hover:bg-tv-manteca hover:text-tv-tinta"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2.25} /> Volver a la tienda
          </Link>
        </EstadoCentral>
      </div>
    );
  }

  // Contenido del carrito: es el mismo en la columna de escritorio y en la
  // hoja del celular, igual que en la tienda.
  const listaCarrito =
    items.length === 0 ? (
      <CarritoVacio texto="Tocá el + de una variedad, elegí el pan y la cantidad." />
    ) : (
      <ul className="divide-y divide-tv-borde">
        {items.map(([clave, linea]) => (
          <FilaCarrito
            key={clave}
            nombre={linea.variedad}
            detalles={[linea.pan]}
            cantidad={linea.cantidad}
            subtotal={formatCurrency((preciosVigentes[linea.variedad] ?? 0) * linea.cantidad)}
            onEliminar={() => setSeleccion((prev) => quitarLinea(prev, clave))}
            onSumar={() => setSeleccion((prev) => cambiarCantidad(prev, clave, 1))}
            onRestar={() => setSeleccion((prev) => cambiarCantidad(prev, clave, -1))}
            deshabilitarSumar={linea.cantidad >= MAX_CANTIDAD}
            paso={STEP_CANTIDAD}
          />
        ))}
      </ul>
    );

  const pieCarrito = (
    <PieCarrito
      total={formatCurrency(total)}
      onContinuar={abrirCheckout}
      deshabilitado={items.length === 0}
      etiqueta="Finalizar pedido"
      siguiente="Después elegís cómo lo recibís, el día y cómo pagás."
    />
  );

  const pasoDatos = Boolean(clienteNombre.trim() && telefono.trim());
  const pasoEntrega = Boolean(modalidad) && (!esEnvio || (Boolean(coordsDireccion) && !direccionFueraDeZona));
  const pasoRetiro = Boolean(fechaRetiro && turno) && !fechaSinEnvio && !bloqueadoCupo;
  const bloqueadoEnvio = esEnvio && (!coordsDireccion || direccionFueraDeZona || fechaSinEnvio);
  const queSigue = !pasoDatos
    ? 'Completá tu nombre y tu teléfono.'
    : !modalidad
    ? 'Elegí si lo retirás o te lo enviamos.'
    : esEnvio && direccionFueraDeZona
    ? 'Esa dirección está fuera de la zona de envío.'
    : esEnvio && !coordsDireccion
    ? 'Elegí tu dirección de la lista de sugerencias.'
    : fechaSinEnvio
    ? mensajeFechaSinEnvio(fechaRetiro)
    : avisoCupo
    ? avisoCupo
    : !pasoRetiro
    ? esEnvio ? 'Elegí el día de entrega.' : 'Elegí el día y el horario de retiro.'
    : pideComprobante
    ? 'Se abre WhatsApp: mandá ahí el comprobante de la transferencia.'
    : 'Se abre WhatsApp con tu pedido listo para mandar.';

  return (
    <div className="tienda mx-auto w-full max-w-screen-xl px-4 pb-32 pt-4 sm:px-6 sm:pt-8 lg:px-8 xl:pb-12">
      <ToastContainer />

      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/tienda-virtual"
            className="-ml-3 inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-base font-semibold text-tv-tinta-2 transition-colors hover:bg-tv-manteca hover:text-tv-tinta"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2.25} /> Volver a la tienda
          </Link>
          <p className="mt-3 text-sm font-semibold text-tv-cafe">Para tu evento</p>
          <h1 className="mt-0.5 text-[1.75rem] font-extrabold leading-tight tracking-tight text-tv-tinta sm:text-4xl">
            Pedí tus sanguchitos
          </h1>
          <p className="mt-1 max-w-[60ch] text-base text-tv-tinta-2">
            Se piden de a {MIN_CANTIDAD} por variedad. Retirás en el local o te los enviamos, desde mañana.
          </p>
        </div>
      </header>

      <div className="mt-2 xl:grid xl:grid-cols-[minmax(0,1fr)_22.5rem] xl:items-start xl:gap-10">
        <main className="min-w-0">
          <div className="sticky top-0 z-20 -mx-4 bg-tv-canvas px-4 pb-3 pt-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:px-0">
            <label className="relative block">
              <span className="sr-only">Buscar variedad</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-tv-tinta-3" strokeWidth={2.25} />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscá una variedad"
                className="tv-campo rounded-full pl-12 pr-12 [&::-webkit-search-cancel-button]:hidden"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  aria-label="Borrar búsqueda"
                  className="tv-press absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-tv-tinta-2 transition-colors hover:bg-tv-manteca hover:text-tv-tinta"
                >
                  <X className="h-5 w-5" strokeWidth={2.25} />
                </button>
              )}
            </label>
            {hayVeggies && (
              <div className="mt-2 flex gap-2" role="group" aria-label="Filtrar variedades">
                <Chip activo={!soloVeggie} onClick={() => setSoloVeggie(false)}>
                  Todas
                </Chip>
                <Chip activo={soloVeggie} onClick={() => setSoloVeggie(true)} icono={<Leaf className="h-4 w-4" strokeWidth={2.5} />}>
                  Veggies
                </Chip>
              </div>
            )}
          </div>

          {carritoLleno && (
            <div className="mb-2">
              <Aviso tono="aviso">Llegaste al máximo de {MAX_LINEAS_SANGUCHITOS} líneas por pedido.</Aviso>
            </div>
          )}

          {opcionesVariedad.length === 0 ? (
            <div className="mt-2">
              <EsqueletoCatalogo />
            </div>
          ) : variedadesVisibles.length === 0 ? (
            <div className="flex flex-col items-center py-14 text-center">
              <p className="text-lg font-bold text-tv-tinta">No encontramos esa variedad</p>
              <p className="mt-1 text-base text-tv-tinta-2">Probá con otra palabra.</p>
              <button
                type="button"
                onClick={() => {
                  setBusqueda('');
                  setSoloVeggie(false);
                }}
                className="tv-btn-secundario tv-press mt-5"
              >
                Ver todas las variedades
              </button>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-tv-borde rounded-3xl border border-tv-borde bg-tv-superficie px-4 shadow-(--tv-sombra) sm:px-5">
              {variedadesVisibles.map((opcion) => {
                const nombre = opcion.value;
                const enCarrito = unidadesDeVariedad(seleccion, nombre);
                return (
                  <article key={nombre} className="flex items-center gap-4 py-4">
                    <button
                      type="button"
                      onClick={() => setPanModal({ variedad: nombre, cantidad: MIN_CANTIDAD, pan: null })}
                      className="-my-2 -ml-2 min-w-0 flex-1 rounded-2xl py-2 pl-2 pr-1 text-left transition-colors hover:bg-tv-manteca/70"
                    >
                      <span className="block text-[1.0625rem] font-bold leading-snug text-tv-tinta">
                        {nombre}
                        {esVariedadVeggie(nombre) && (
                          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-tv-ok-suave px-2 py-0.5 align-middle text-xs font-bold text-tv-ok">
                            <Leaf className="h-3 w-3" strokeWidth={2.75} aria-hidden="true" /> Veggie
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-sm text-tv-tinta-2">
                        De {MIN_CANTIDAD} a {MAX_CANTIDAD}, de a {STEP_CANTIDAD}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-lg font-extrabold tabular-nums text-tv-tinta">
                          {formatCurrency(getPrecio(nombre))}
                          <span className="ml-1 text-sm font-semibold text-tv-tinta-2">c/u</span>
                        </span>
                        {enCarrito > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-tv-ok-suave px-2 py-0.5 text-xs font-bold tabular-nums text-tv-ok">
                            <Check className="h-3 w-3" strokeWidth={3} /> {enCarrito} en tu pedido
                          </span>
                        )}
                      </span>
                    </button>
                    <ControlCantidad
                      cantidad={0}
                      nombre={nombre}
                      onAgregar={() => setPanModal({ variedad: nombre, cantidad: MIN_CANTIDAD, pan: null })}
                    />
                  </article>
                );
              })}
            </div>
          )}
        </main>

        <aside className="hidden xl:sticky xl:top-4 xl:block">
          <section className="flex max-h-[calc(100dvh-2rem)] flex-col rounded-3xl border border-tv-borde bg-tv-superficie p-5 shadow-[var(--tv-sombra)]">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold text-tv-tinta">Tu pedido</h2>
              {unidades > 0 && (
                <span className="rounded-full bg-tv-manteca px-3 py-1 text-sm font-bold tabular-nums text-tv-cafe">
                  {unidades} sanguchitos
                </span>
              )}
            </div>
            <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1">{listaCarrito}</div>
            <div className="mt-2 border-t border-tv-borde pt-4">{pieCarrito}</div>
          </section>
        </aside>
      </div>

      {items.length > 0 && <BarraCarrito unidades={unidades} total={formatCurrency(total)} onVer={() => setShowMobileCart(true)} />}

      {showMobileCart && (
        <Hoja
          onCerrar={() => setShowMobileCart(false)}
          titulo="Tu pedido"
          subtitulo={unidades > 0 ? `${unidades} sanguchitos` : undefined}
          etiquetaCerrar="Volver a la tienda"
          pie={pieCarrito}
        >
          {listaCarrito}
        </Hoja>
      )}

      {/* Armado de la línea: pan y cantidad se eligen y recién el botón final agrega. */}
      {panModal && (
        <Hoja
          onCerrar={() => setPanModal(null)}
          ancho="sm"
          titulo={panModal.variedad}
          subtitulo={<span className="tabular-nums">{formatCurrency(getPrecio(panModal.variedad))} c/u</span>}
          pie={
            <button
              type="button"
              onClick={agregarConPan}
              disabled={!panModal.pan}
              className="tv-btn-primario tv-press h-14 w-full"
            >
              {panModal.pan ? (
                <span className="tabular-nums">
                  Agregar {panModal.cantidad} · {formatCurrency(getPrecio(panModal.variedad) * panModal.cantidad)}
                </span>
              ) : (
                'Elegí el pan para agregar'
              )}
            </button>
          }
        >
          {/* Pan: control segmentado sin opción por defecto. Elegir no agrega nada. */}
          <p id="armado-pan" className="text-base font-bold text-tv-tinta">Pan</p>
          <div
            role="radiogroup"
            aria-labelledby="armado-pan"
            className="mt-2 grid grid-cols-2 gap-1 rounded-2xl bg-tv-manteca p-1"
          >
            {TIPOS_PAN.map((tipo) => {
              const activo = panModal.pan === tipo;
              return (
                <button
                  key={tipo}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => setPanModal((prev) => prev && { ...prev, pan: tipo })}
                  className={`tv-press min-h-12 rounded-xl text-base font-bold transition-colors ${
                    activo
                      ? 'bg-tv-superficie text-tv-cafe shadow-[var(--tv-sombra)]'
                      : 'text-tv-tinta-2 hover:text-tv-tinta'
                  }`}
                >
                  {tipo}
                </button>
              );
            })}
          </div>

          {/* Cantidad: número grande con − / + de a 8. */}
          <p className="mt-6 text-base font-bold text-tv-tinta">Cantidad</p>
          <div className="mt-2 flex items-center justify-between rounded-2xl bg-tv-canvas px-3 py-3">
            <button
              type="button"
              onClick={() => setPanModal((prev) => prev && { ...prev, cantidad: normalizarCantidad(prev.cantidad - STEP_CANTIDAD) })}
              disabled={panModal.cantidad <= MIN_CANTIDAD}
              aria-label={`Restar ${STEP_CANTIDAD}`}
              className="tv-press flex h-14 w-14 items-center justify-center rounded-full border-2 border-tv-borde bg-tv-superficie text-tv-tinta transition-colors hover:border-tv-borde-campo disabled:opacity-35"
            >
              <Minus className="h-6 w-6" strokeWidth={3.5} />
            </button>
            <div className="text-center" aria-live="polite">
              <p className="text-5xl font-extrabold leading-none tabular-nums text-tv-tinta">
                <span key={panModal.cantidad} className="tv-cuenta">{panModal.cantidad}</span>
              </p>
              <p className="mt-1.5 text-sm text-tv-tinta-2">sanguchitos · de a {STEP_CANTIDAD}</p>
            </div>
            <button
              type="button"
              onClick={() => setPanModal((prev) => prev && { ...prev, cantidad: normalizarCantidad(prev.cantidad + STEP_CANTIDAD) })}
              disabled={panModal.cantidad >= MAX_CANTIDAD}
              aria-label={`Sumar ${STEP_CANTIDAD}`}
              className="tv-press flex h-14 w-14 items-center justify-center rounded-full bg-tv-accion text-tv-sobre-accion transition-colors hover:bg-tv-accion-hover disabled:opacity-35"
            >
              <Plus className="h-6 w-6" strokeWidth={3.5} />
            </button>
          </div>
        </Hoja>
      )}

      {showCheckout && (
        <Hoja
          onCerrar={() => setShowCheckout(false)}
          bloqueada={confirmando}
          ancho="lg"
          titulo="Finalizar pedido"
          subtitulo={<span className="tabular-nums">{unidades} sanguchitos · {formatCurrency(total)}</span>}
          etiquetaCerrar="Volver al pedido"
          pie={
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base font-semibold text-tv-tinta-2">
                  {pideComprobante ? 'Transferís ahora' : esEnvio ? 'Pagás al recibir' : 'Pagás al retirar'}
                </span>
                <span className="text-2xl font-extrabold tabular-nums text-tv-tinta">
                  {formatCurrency(pideComprobante ? montos.sena : montos.saldo)}
                </span>
              </div>
              <button
                type="button"
                disabled={confirmando || bloqueadoEnvio || bloqueadoCupo}
                onClick={() => void enviarPedido()}
                className="tv-btn-primario tv-btn-whatsapp tv-press mt-3 w-full"
              >
                {confirmando ? (
                  <>
                    <LoaderCircle className="h-5 w-5 animate-spin" /> Enviando pedido
                  </>
                ) : (
                  <>
                    <MessageCircle className="h-5 w-5" strokeWidth={2.25} /> Enviar pedido por WhatsApp
                  </>
                )}
              </button>
              <p className="mt-2 text-center text-sm text-tv-tinta-2" aria-live="polite">{queSigue}</p>
            </div>
          }
        >
          <div className="divide-y divide-tv-borde">
            <Paso numero={1} titulo="Tus datos" completo={pasoDatos} ayuda="Te avisamos a este número cuando confirmemos.">
              <div className="space-y-4">
                <div>
                  <label className="tv-etiqueta" htmlFor="cliente-nombre">¿Cómo es tu nombre?</label>
                  <input
                    id="cliente-nombre"
                    type="text"
                    value={clienteNombre}
                    onChange={(e) => setClienteNombre(e.target.value)}
                    autoComplete="name"
                    placeholder="Tu nombre"
                    className="tv-campo"
                  />
                </div>
                <div>
                  <label className="tv-etiqueta" htmlFor="cliente-telefono">¿A qué número te avisamos?</label>
                  <input
                    id="cliente-telefono"
                    type="tel"
                    inputMode="tel"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    autoComplete="tel"
                    placeholder="Ej: 381 555 1234"
                    className="tv-campo"
                  />
                </div>
              </div>
            </Paso>

            <Paso numero={2} titulo="¿Cómo lo recibís?" completo={pasoEntrega}>
              <div role="radiogroup" aria-label="Modalidad de entrega" className="grid gap-2 sm:grid-cols-2">
                <Opcion
                  seleccionada={modalidad === 'retiro'}
                  onClick={() => elegirModalidad('retiro')}
                  icono={<Store className="h-5 w-5" strokeWidth={2.25} />}
                  titulo="Retiro en el local"
                  detalle="Sin costo · Mañana, mediodía o tarde"
                />
                <Opcion
                  seleccionada={esEnvio}
                  onClick={() => elegirModalidad('envio')}
                  icono={<Bike className="h-5 w-5" strokeWidth={2.25} />}
                  titulo="Envío a domicilio"
                  detalle={`Solo a la mañana · ${formatCurrency(deliveryCost)}`}
                />
              </div>

              {modalidad === 'retiro' && (
                <p className="mt-3 flex items-start gap-2 text-sm text-tv-tinta-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-tv-cafe" strokeWidth={2.25} />
                  {DIRECCION_LOCAL}
                </p>
              )}

              {esEnvio && (
                <div className="mt-4">
                  <label htmlFor="direccion-entrega" className="tv-etiqueta">Dirección de entrega</label>
                  <input
                    id="direccion-entrega"
                    type="text"
                    value={direccion}
                    onFocus={() => setMostrarSugerencias(true)}
                    onChange={(e) => {
                      setDireccion(e.target.value);
                      setMostrarSugerencias(true);
                      // Al editar a mano se pierde la validación: hay que reelegir de la lista.
                      setCoordsDireccion(null);
                    }}
                    autoComplete="street-address"
                    placeholder="Calle y número"
                    className="tv-campo"
                  />
                  {mostrarSugerencias && (buscandoDireccion || sugerencias.length > 0) && (
                    <div className="mt-2 max-h-56 overflow-y-auto rounded-2xl border border-tv-borde bg-tv-superficie shadow-[var(--tv-sombra)]">
                      {buscandoDireccion ? (
                        <p className="flex items-center gap-2 px-4 py-3 text-sm text-tv-tinta-2">
                          <LoaderCircle className="h-4 w-4 animate-spin" /> Buscando direcciones
                        </p>
                      ) : (
                        sugerencias.map((sugerencia, index) => (
                          <button
                            key={`${sugerencia.lat}-${sugerencia.lon}-${index}`}
                            type="button"
                            onClick={() => {
                              setDireccion(sugerencia.displayName);
                              setMostrarSugerencias(false);
                              setCoordsDireccion({ lat: sugerencia.lat, lon: sugerencia.lon });
                            }}
                            className="flex min-h-12 w-full items-start gap-2.5 border-b border-tv-borde px-4 py-3 text-left text-sm text-tv-tinta transition-colors last:border-b-0 hover:bg-tv-manteca"
                          >
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-tv-tinta-3" />
                            {sugerencia.displayName}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                  <div className="mt-3">
                    {direccionFueraDeZona ? (
                      <Aviso tono="error">
                        Esta dirección está fuera de nuestra zona de envíos. No podemos entregar ahí; podés elegir retiro en el local.
                      </Aviso>
                    ) : coordsDireccion ? (
                      <Aviso tono="ok">Dirección dentro de la zona de envío.</Aviso>
                    ) : (
                      <p className="text-sm text-tv-tinta-2">
                        Elegí tu dirección de la lista. Solo enviamos dentro del área delimitada por{' '}
                        <span className="font-semibold text-tv-tinta">Av. Avellaneda, General Paz, Av. América y España</span>.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </Paso>

            <Paso
              numero={3}
              titulo={esEnvio ? '¿Cuándo te lo llevamos?' : '¿Cuándo lo retirás?'}
              completo={pasoRetiro}
              bloqueado={!modalidad}
              ayuda={
                !modalidad
                  ? 'Primero elegí cómo lo recibís.'
                  : esEnvio
                  ? 'Desde mañana, solo a la mañana. El 23, 24, 30 y 31 de diciembre no hay envíos.'
                  : 'Se retira en el local, desde mañana.'
              }
            >
              <label className="tv-etiqueta" htmlFor="fecha-retiro">Día</label>
              <input
                id="fecha-retiro"
                type="date"
                min={fechaMin}
                value={fechaRetiro}
                onChange={(e) => {
                  const fecha = e.target.value;
                  setFechaRetiro(fecha);
                  // Si el turno elegido no existe ese día (domingo a la tarde), se vuelve a elegir.
                  if (turno && !turnoPermitidoEn(fecha, turno)) setTurno('');
                }}
                disabled={!modalidad}
                className="tv-campo"
              />
              {fechaRetiro && (
                <p className="mt-1.5 text-sm font-semibold capitalize text-tv-cafe">{etiquetaDiaLarga(fechaRetiro)}</p>
              )}
              {fechaSinEnvio && (
                <div className="mt-3">
                  <Aviso tono="error">{mensajeFechaSinEnvio(fechaRetiro)}</Aviso>
                </div>
              )}
              {cupo.estado !== 'sin_cupo' && !fechaSinEnvio && (
                <div className="mt-3" aria-live="polite">
                  {cupo.estado === 'verificando' ? (
                    <Aviso>{avisoCupo}</Aviso>
                  ) : avisoCupo ? (
                    <Aviso tono="error">{avisoCupo}</Aviso>
                  ) : (
                    <Aviso tono="ok">{cupo.disponibilidad && resumenFranjas(cupo.disponibilidad)}</Aviso>
                  )}
                  {cupo.estado === 'listo' && avisoCupo && hayFranjaLibre && (
                    <p className="mt-2 text-sm text-tv-tinta-2">{resumenFranjas(cupo.disponibilidad)}</p>
                  )}
                  {cupo.estado === 'error' && (
                    <button type="button" onClick={recargarCupo} className="tv-btn-secundario tv-press mt-2">
                      Reintentar
                    </button>
                  )}
                </div>
              )}

              <p className="tv-etiqueta mt-4">Horario</p>
              {!esEnvio && Boolean(fechaRetiro) && !turnoPermitidoEn(fechaRetiro, '18:00:00') && (
                <p className="mb-2 text-sm text-tv-tinta-2">{MENSAJE_DOMINGO_SOLO_MANANA}</p>
              )}
              <div
                className={`grid gap-2 ${
                  ['grid-cols-1', 'grid-cols-2', 'grid-cols-3'][turnosPara(modalidad ?? 'retiro', fechaRetiro).length - 1]
                }`}
              >
                {turnosPara(modalidad ?? 'retiro', fechaRetiro).map((opcion) => {
                  const elegido = turno === opcion.value;
                  const agotado = turnoAgotado(opcion.value);
                  return (
                    <button
                      key={opcion.value}
                      type="button"
                      onClick={() => setTurno(opcion.value)}
                      disabled={!modalidad || agotado}
                      aria-pressed={elegido}
                      aria-label={agotado ? `${opcion.label}: agotado` : undefined}
                      className={`tv-press min-h-14 rounded-xl border-2 px-2 py-2 text-base font-bold transition-colors disabled:opacity-50 ${
                        elegido
                          ? 'border-tv-accion bg-tv-accion text-tv-sobre-accion'
                          : 'border-tv-borde bg-tv-superficie text-tv-tinta hover:border-tv-borde-campo'
                      }`}
                    >
                      {opcion.label}
                      <span className="block text-sm font-medium tabular-nums opacity-80">
                        {agotado ? 'Agotado' : rangoTurnoRetiro(opcion.value) || `${opcion.value.slice(0, 5)} hs`}
                      </span>
                    </button>
                  );
                })}
              </div>
              {esEnvio && <p className="mt-2 text-sm text-tv-tinta-2">Los envíos se entregan solo por la mañana.</p>}
            </Paso>

            <Paso numero={4} titulo="¿Cómo pagás?" completo={pasoDatos && pasoEntrega && pasoRetiro}>
              <div role="radiogroup" aria-label="Forma de pago" className="space-y-2">
                {MODOS.filter((modo) => modosPagoPara(modalidad).includes(modo.value)).map((modo) => (
                  <Opcion
                    key={modo.value}
                    seleccionada={modoPago === modo.value}
                    onClick={() => setModoPago(modo.value)}
                    titulo={modo.titulo}
                    detalle={modo.detalle}
                    insignia={
                      modo.value === 'sena' ? (
                        <span className="rounded-full bg-tv-ok-suave px-2 py-0.5 text-xs font-bold text-tv-ok">Recomendada</span>
                      ) : undefined
                    }
                  />
                ))}
              </div>

              {esEnvio && <p className="mt-2 text-sm text-tv-tinta-2">{MENSAJE_ENVIO_PAGO_TOTAL}</p>}

              <dl className="mt-4 space-y-1.5 rounded-2xl bg-tv-canvas px-4 py-3 text-base">
                {esEnvio && (
                  <>
                    <div className="flex justify-between gap-3">
                      <dt className="text-tv-tinta-2">Sanguchitos</dt>
                      <dd className="font-semibold tabular-nums text-tv-tinta">{formatCurrency(total)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-tv-tinta-2">Costo de envío</dt>
                      <dd className="font-semibold tabular-nums text-tv-tinta">{formatCurrency(costoEnvio)}</dd>
                    </div>
                  </>
                )}
                <div className="flex justify-between gap-3">
                  <dt className="text-tv-tinta-2">{esEnvio ? 'Total con envío' : 'Total del pedido'}</dt>
                  <dd className="font-bold tabular-nums text-tv-tinta">{formatCurrency(montos.total)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-tv-tinta-2">Transferís ahora</dt>
                  <dd className="font-extrabold tabular-nums text-tv-cafe">{formatCurrency(montos.sena)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-tv-tinta-2">{esEnvio ? 'Pagás al recibir' : 'Pagás al retirar'}</dt>
                  <dd className="font-bold tabular-nums text-tv-tinta">{formatCurrency(montos.saldo)}</dd>
                </div>
              </dl>

              {pideComprobante ? (
                <div className="mt-4 space-y-3">
                  <p className="text-base text-tv-tinta-2">
                    Transferí <strong className="tabular-nums text-tv-tinta">{formatCurrency(montos.sena)}</strong> a este alias.
                  </p>
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-tv-borde bg-tv-superficie py-2 pl-4 pr-2">
                    <span className="min-w-0 truncate font-mono text-base font-semibold text-tv-tinta">{transferAlias}</span>
                    <button
                      type="button"
                      onClick={() => void copiarAlias()}
                      className="tv-btn-secundario tv-press min-h-11 shrink-0 rounded-xl px-3 text-sm"
                    >
                      <Copy className="h-4 w-4" /> Copiar
                    </button>
                  </div>
                  <Aviso tono="ok" icono={<MessageCircle className="h-[1.1rem] w-[1.1rem]" />}>
                    Al enviar el pedido se abre WhatsApp: mandanos ahí la captura o el PDF del comprobante.
                  </Aviso>
                </div>
              ) : (
                <p className="mt-4 text-base text-tv-tinta-2">
                  No hace falta comprobante: un empleado revisa y confirma tu pedido.
                </p>
              )}
            </Paso>
          </div>
        </Hoja>
      )}
    </div>
  );
}
