'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, MessageCircle, Plus, Trash2, Upload } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { usePrecioVariedades } from '@/hooks/usePrecioVariedades';
import { useVariedadesCatalogo } from '@/hooks/useVariedadesCatalogo';
import { formatCurrency } from '@/lib/format';
import { etiquetaDiaLarga, hoyIsoLocal } from '@/lib/fechas';
import { MAX_CANTIDAD, MIN_CANTIDAD, OPCIONES_CANTIDAD, TIPOS_PAN } from '@/lib/pedidos/form-constants';
import { RETIRO_TURNOS, formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';
import {
  MAX_LINEAS_SANGUCHITOS,
  armarMensajeWhatsApp,
  calcularMontos,
  etiquetaModoPago,
  fechaMinimaRetiro,
  requiereComprobante,
  validarPedidoSanguchitos,
  type ModoPagoSanguchitos,
} from '@/lib/tiendaVirtual/sanguchitos';

const DEFAULT_WHATSAPP_PHONE = '+543812011518';
const DEFAULT_TRANSFER_ALIAS = 'DELICIAS.TIENDA';
const MAX_COMPROBANTE_BYTES = 10 * 1024 * 1024;

type LineaForm = { key: number; variedad: string; tipoPan: string; cantidad: number };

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
  { value: 'sena', titulo: 'Seña 50%', detalle: 'Transferís la mitad ahora y el resto al retirar.' },
  { value: 'total', titulo: 'Pago total', detalle: 'Transferís todo ahora y retirás sin pagar.' },
  { value: 'sin_sena', titulo: 'Sin seña', detalle: 'Pagás todo al retirar. Un empleado debe aprobar el pedido.' },
];

const inputClass =
  'w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-700 focus:border-brand focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';
const labelClass = 'mb-1 block text-xs font-semibold tracking-[0.08em] text-zinc-500';
const cardClass =
  'rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900';

export default function SanguchitosPage() {
  const { showToast, ToastContainer } = useToast();
  // El catálogo y los precios son los de Pedidos. Los precios de acá son solo
  // informativos: el servidor los vuelve a leer y calcula el total real.
  const { categoriasVariedad } = useVariedadesCatalogo({ destino: 'pedidos' });
  const { getPrecio } = usePrecioVariedades({ destino: 'pedidos' });

  const siguienteKey = useRef(1);
  const confirmandoRef = useRef(false);
  const [confirmando, setConfirmando] = useState(false);

  const [lineas, setLineas] = useState<LineaForm[]>([
    { key: 0, variedad: '', tipoPan: TIPOS_PAN[0], cantidad: MIN_CANTIDAD },
  ]);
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

  const subtotalLinea = (linea: LineaForm) => (linea.variedad ? (preciosVigentes[linea.variedad] ?? 0) * linea.cantidad : 0);
  const total = lineas.reduce((acc, linea) => acc + subtotalLinea(linea), 0);
  const montos = calcularMontos(total, modoPago);
  const pideComprobante = requiereComprobante(modoPago);

  const actualizarLinea = (key: number, cambios: Partial<LineaForm>) =>
    setLineas((prev) => prev.map((l) => (l.key === key ? { ...l, ...cambios } : l)));

  const agregarLinea = () => {
    if (lineas.length >= MAX_LINEAS_SANGUCHITOS) return;
    setLineas((prev) => [
      ...prev,
      { key: siguienteKey.current++, variedad: '', tipoPan: TIPOS_PAN[0], cantidad: MIN_CANTIDAD },
    ]);
  };

  const quitarLinea = (key: number) => setLineas((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));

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
      lineas: lineas.map(({ variedad, tipoPan, cantidad }) => ({ variedad, tipoPan, cantidad })),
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
    siguienteKey.current = 1;
    setLineas([{ key: 0, variedad: '', tipoPan: TIPOS_PAN[0], cantidad: MIN_CANTIDAD }]);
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
            aprobación. Te avisamos por WhatsApp.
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
              <dd className="font-semibold text-zinc-800 dark:text-zinc-100">{formatCurrency(m.total)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-500">Saldo al retirar</dt>
              <dd className="font-semibold text-zinc-800 dark:text-zinc-100">{formatCurrency(m.saldo)}</dd>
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
            className="mt-5 w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand/90 active:scale-[0.98]"
          >
            Hacer otro pedido
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="app-module mx-auto w-full max-w-3xl space-y-4 px-3 pb-10 pt-6 sm:px-6 sm:pt-10">
      <ToastContainer />

      <header className="module-hero space-y-2">
        <Link
          href="/tienda-virtual"
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-brand"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Volver a la tienda
        </Link>
        <h1 className="text-xl font-extrabold leading-tight text-brand dark:text-dark-accent sm:text-3xl">
          Pedí tus Sanguchitos
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
          Elegí variedades de a {MIN_CANTIDAD} unidades (de {MIN_CANTIDAD} a {MAX_CANTIDAD}), el día y el turno de
          retiro. Los pedidos se toman desde mañana.
        </p>
      </header>

      <section className={`${cardClass} space-y-3`}>
        <h2 className="text-sm font-bold text-zinc-800 dark:text-zinc-100">Tu pedido</h2>
        {lineas.map((linea, indice) => (
          <div
            key={linea.key}
            className="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-500">Variedad {indice + 1}</span>
              {lineas.length > 1 && (
                <button
                  type="button"
                  onClick={() => quitarLinea(linea.key)}
                  aria-label={`Quitar variedad ${indice + 1}`}
                  className="rounded-md p-1.5 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <div>
                <label className={labelClass} htmlFor={`variedad-${linea.key}`}>
                  Variedad
                </label>
                <select
                  id={`variedad-${linea.key}`}
                  value={linea.variedad}
                  onChange={(e) => actualizarLinea(linea.key, { variedad: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Elegí una variedad</option>
                  {opcionesVariedad.map((opcion) => (
                    <option key={opcion.value} value={opcion.value}>
                      {opcion.value} · {formatCurrency(getPrecio(opcion.value))} c/u
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor={`pan-${linea.key}`}>
                  Pan
                </label>
                <select
                  id={`pan-${linea.key}`}
                  value={linea.tipoPan}
                  onChange={(e) => actualizarLinea(linea.key, { tipoPan: e.target.value })}
                  className={inputClass}
                >
                  {TIPOS_PAN.map((pan) => (
                    <option key={pan} value={pan}>
                      {pan}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor={`cantidad-${linea.key}`}>
                  Cantidad
                </label>
                <select
                  id={`cantidad-${linea.key}`}
                  value={linea.cantidad}
                  onChange={(e) => actualizarLinea(linea.key, { cantidad: Number(e.target.value) })}
                  className={inputClass}
                >
                  {OPCIONES_CANTIDAD.map((cantidad) => (
                    <option key={cantidad} value={cantidad}>
                      {cantidad}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="text-right text-sm font-semibold text-zinc-700 dark:text-zinc-200">
              Subtotal: {formatCurrency(subtotalLinea(linea))}
            </p>
          </div>
        ))}
        <button
          type="button"
          onClick={agregarLinea}
          disabled={lineas.length >= MAX_LINEAS_SANGUCHITOS}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-brand/50 py-2.5 text-sm font-semibold text-brand transition hover:bg-brand/5 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Agregar otra variedad
        </button>
        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-700">
          <span className="text-sm font-semibold text-zinc-600 dark:text-zinc-300">Total</span>
          <span className="text-lg font-extrabold text-brand">{formatCurrency(total)}</span>
        </div>
      </section>

      <section className={`${cardClass} space-y-3`}>
        <h2 className="text-sm font-bold text-zinc-800 dark:text-zinc-100">Retiro en el local</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="fecha-retiro">
              Fecha de retiro
            </label>
            <input
              id="fecha-retiro"
              type="date"
              min={fechaMin}
              value={fechaRetiro}
              onChange={(e) => setFechaRetiro(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <span className={labelClass}>Turno</span>
            <div className="grid grid-cols-3 gap-2">
              {RETIRO_TURNOS.map((opcion) => (
                <button
                  key={opcion.value}
                  type="button"
                  onClick={() => setTurno(opcion.value)}
                  aria-pressed={turno === opcion.value}
                  className={`rounded-lg border px-2 py-2.5 text-xs font-semibold transition sm:text-sm ${
                    turno === opcion.value
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  {opcion.label}
                  <span className="block text-[10px] font-normal opacity-70">{opcion.value.slice(0, 5)} hs</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="cliente-nombre">
              Nombre
            </label>
            <input
              id="cliente-nombre"
              type="text"
              value={clienteNombre}
              onChange={(e) => setClienteNombre(e.target.value)}
              autoComplete="name"
              placeholder="Tu nombre y apellido"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="cliente-telefono">
              Teléfono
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
        </div>
      </section>

      <section className={`${cardClass} space-y-3`}>
        <h2 className="text-sm font-bold text-zinc-800 dark:text-zinc-100">Forma de pago</h2>
        <div role="radiogroup" aria-label="Forma de pago" className="space-y-2">
          {MODOS.map((modo) => {
            const m = calcularMontos(total, modo.value);
            const activo = modoPago === modo.value;
            return (
              <label
                key={modo.value}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                  activo
                    ? 'border-brand bg-brand/10'
                    : 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800'
                }`}
              >
                <input
                  type="radio"
                  name="modo-pago"
                  value={modo.value}
                  checked={activo}
                  onChange={() => setModoPago(modo.value)}
                  className="mt-1 accent-brand"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-100">
                    {modo.titulo}
                    {modo.value === 'sena' && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        Recomendada
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">{modo.detalle}</span>
                  <span className="mt-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    Transferís {formatCurrency(m.sena)} · Saldo al retirar {formatCurrency(m.saldo)}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        <div className="rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
          <div className="flex justify-between">
            <span className="text-zinc-500">A transferir ahora</span>
            <span className="font-bold text-brand">{formatCurrency(montos.sena)}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-zinc-500">Saldo al retirar</span>
            <span className="font-semibold text-zinc-800 dark:text-zinc-100">{formatCurrency(montos.saldo)}</span>
          </div>
        </div>

        {pideComprobante ? (
          <div className="space-y-2">
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Transferí {formatCurrency(montos.sena)} al alias <strong>&quot;{transferAlias}&quot;</strong> y adjuntá
              el comprobante.
            </p>
            <label
              htmlFor="comprobante"
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-300 px-3 py-3 text-sm text-zinc-600 transition hover:bg-zinc-50 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            Sin seña no hace falta comprobante: un empleado revisa y aprueba tu pedido.
          </p>
        )}
      </section>

      <button
        type="button"
        onClick={() => void enviarPedido()}
        disabled={confirmando}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-base font-bold text-white shadow-lg transition hover:bg-brand/90 active:scale-[0.98] disabled:opacity-60"
      >
        <MessageCircle className="h-5 w-5" />
        {confirmando ? 'Enviando...' : `Enviar pedido (${etiquetaModoPago(modoPago)})`}
      </button>
    </div>
  );
}
