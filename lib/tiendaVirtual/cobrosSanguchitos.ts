/**
 * Cobros pendientes de los pedidos de Sanguchitos: reglas puras.
 *
 * La vista "Cobros" de /pedidos (Sanguchitos) lista quién encargó, cuánto
 * debe y arma el recordatorio por WhatsApp. Todo lo que decide montos, quién
 * debe plata o cómo queda el teléfono vive acá para poder probarlo.
 *
 * Los montos salen de `calcularMontos` (envío incluido), igual que el resto
 * del flujo. Una vez aprobado, la verdad es el pedido real en `pedidos`: ahí
 * el personal registra el saldo cuando el cliente lo paga.
 */

import { formatCurrency } from '@/lib/format';
import { formatearFechaAR } from '@/lib/fechas';
import { formatTurnoConRango, horarioAtencionEspecial } from '@/lib/pedidos/turnos';
import { calcularMontos, claveTelefono, type ModoPagoSanguchitos, type TipoPedidoTienda } from '@/lib/tiendaVirtual/sanguchitos';

/** Lo que hace falta de una orden de `tienda_virtual_pedidos`. */
export type OrdenCobro = {
  id: string;
  tipo?: TipoPedidoTienda | null;
  clienteNombre?: string | null;
  clienteTelefono?: string | null;
  fechaRetiro?: string | null;
  horaRetiro?: string | null;
  modalidadEntrega?: 'takeaway' | 'delivery' | null;
  /** Solo productos, sin envío. */
  total: number;
  costoEnvio?: number | null;
  modoPago?: ModoPagoSanguchitos | null;
  montoSena?: number | null;
  estado: 'pendiente_comprobante' | 'confirmada' | 'rechazada';
  pedidoRealId?: string | null;
  /** Código del pedido cargado a mano en el panel; las órdenes de la tienda usan su id. */
  codigo?: string | null;
};

/** Pedido cargado a mano en el panel (`pedidos`), con su cliente. */
export type PedidoManualCobro = {
  id: string;
  codigo?: string | null;
  precio_total: number | null;
  sena: number | null;
  estado_pago: string | null;
  saldo_restante_pagado: boolean | null;
  fecha_retiro?: string | null;
  hora_retiro?: string | null;
  modalidad_entrega?: 'retiro' | 'envio' | null;
  cliente?: { apellido_nombre?: string | null; telefono?: string | null } | null;
};

/** Lo que se muestra como "#ID": el código del panel o el id de la tienda. */
export const idVisibleCobro = (orden: OrdenCobro) =>
  (String(orden.codigo ?? '').trim() || orden.id).toUpperCase();

/** Columnas de pago del pedido real (`pedidos`) creado al aprobar. */
export type PagoPedidoReal = {
  id: string;
  precioTotal: number | null;
  sena: number | null;
  estadoPago: string | null;
  saldoRestantePagado: boolean | null;
};

export type EstadoCobro = 'pendiente_aprobacion' | 'aprobado' | 'saldo_pagado' | 'rechazado';
/** Por qué el cliente todavía debe plata. null = no debe nada. */
export type MotivoPendiente = 'falta_sena' | 'falta_saldo' | null;

export type SituacionCobro = {
  estado: EstadoCobro;
  motivo: MotivoPendiente;
  /** Lo que paga el cliente: productos + envío. */
  total: number;
  /** Lo ya cobrado y confirmado por el personal. */
  pagado: number;
  /** total - pagado. */
  saldo: number;
  /** Lo que se le pide en el recordatorio: la seña si falta, si no el saldo. */
  montoARecordar: number;
  /** true si la seña comprometida es el pago total (modo 'total'). */
  esPagoTotal: boolean;
};

const pesos = (valor: unknown) => {
  const n = Math.round(Number(valor));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// ---------------------------------------------------------------------------
// Situación de cobro
// ---------------------------------------------------------------------------

/**
 * Regla de saldo pendiente:
 * - Rechazada: no se cobra nada.
 * - Sin aprobar (pendiente_comprobante): nada está cobrado. Con seña o pago
 *   total falta esa transferencia ("Falta la seña"); sin seña falta todo
 *   ("Falta el saldo").
 * - Aprobada: si hay pedido real, manda `pedidos` (saldo pagado si
 *   `saldo_restante_pagado` o `estado_pago = 'Pagado totalmente'`; si no, lo
 *   cobrado es `sena` sobre `precio_total`). Sin pedido real, lo cobrado es la
 *   seña de la orden.
 */
export function situacionCobro(orden: OrdenCobro, pagoReal?: PagoPedidoReal | null): SituacionCobro {
  const modo: ModoPagoSanguchitos = orden.modoPago ?? 'sin_sena';
  const envio = orden.modalidadEntrega === 'delivery' ? pesos(orden.costoEnvio) : 0;
  const montos = calcularMontos(pesos(orden.total) + envio, modo);
  // La seña la fijó el servidor al crear la orden; se recalcula solo si falta.
  const senaComprometida = orden.montoSena == null ? montos.sena : pesos(orden.montoSena);
  const esPagoTotal = modo === 'total';

  if (orden.estado === 'rechazada') {
    return { estado: 'rechazado', motivo: null, total: montos.total, pagado: 0, saldo: 0, montoARecordar: 0, esPagoTotal };
  }

  if (orden.estado === 'pendiente_comprobante') {
    const faltaSena = senaComprometida > 0;
    return {
      estado: 'pendiente_aprobacion',
      motivo: faltaSena ? 'falta_sena' : 'falta_saldo',
      total: montos.total,
      pagado: 0,
      saldo: montos.total,
      montoARecordar: faltaSena ? senaComprometida : montos.total,
      esPagoTotal,
    };
  }

  const usaPedidoReal = Boolean(pagoReal && orden.pedidoRealId && pagoReal.id === orden.pedidoRealId);
  const total = usaPedidoReal ? pesos(pagoReal!.precioTotal) : montos.total;
  const saldoMarcadoPagado =
    usaPedidoReal && (pagoReal!.saldoRestantePagado === true || pagoReal!.estadoPago === 'Pagado totalmente');
  const pagado = saldoMarcadoPagado ? total : Math.min(total, usaPedidoReal ? pesos(pagoReal!.sena) : senaComprometida);
  const saldo = Math.max(0, total - pagado);

  return saldo > 0
    ? { estado: 'aprobado', motivo: 'falta_saldo', total, pagado, saldo, montoARecordar: saldo, esPagoTotal }
    : { estado: 'saldo_pagado', motivo: null, total, pagado, saldo: 0, montoARecordar: 0, esPagoTotal };
}

// ---------------------------------------------------------------------------
// Teléfono
// ---------------------------------------------------------------------------

/**
 * Forma internacional para WhatsApp de un celular argentino: 549 + área +
 * número (10 dígitos nacionales). Acepta lo que escribe el cliente: con o sin
 * +54, con o sin el 9, con el 0 de larga distancia y con el 15 de celular.
 *
 * Devuelve null si no se puede armar con certeza (sin código de área, número
 * extranjero, largo raro): mejor no ofrecer el botón que escribirle a otro.
 */
export function telefonoWhatsAppAR(telefono: string | null | undefined): string | null {
  let d = String(telefono ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) {
    d = d.slice(2);
    if (!d.startsWith('54')) return null;
  }
  // Ningún código de área argentino empieza con 5: un 54 adelante es el país.
  if (d.startsWith('54') && d.length >= 12) {
    d = d.slice(2);
    if (d.startsWith('9')) d = d.slice(1);
  }
  if (d.startsWith('0')) d = d.slice(1);
  // 9 de celular escrito sin el 54 (los códigos de área no empiezan con 9).
  if (d.length === 11 && d.startsWith('9')) d = d.slice(1);
  if (d.length === 12) d = sinQuince(d);

  if (d.length !== 10 || !/^[123]/.test(d)) return null;
  return `549${d}`;
}

/**
 * Saca el 15 de celular que va después del código de área (2 a 4 dígitos).
 * Solo se llama con 12 dígitos: 10 nacionales + el 15.
 */
function sinQuince(d: string): string {
  const largosArea = d.startsWith('11') ? [2] : [3, 4, 2];
  for (const largo of largosArea) {
    if (d.slice(largo, largo + 2) === '15') return d.slice(0, largo) + d.slice(largo + 2);
  }
  return d;
}

/** Para mostrar: "381 555-1234" (Buenos Aires: "11 5555-1234"). */
export function formatearTelefonoAR(telefono: string | null | undefined): string {
  const wa = telefonoWhatsAppAR(telefono);
  if (!wa) return String(telefono ?? '').trim();
  const nacional = wa.slice(3);
  if (nacional.startsWith('11')) return `11 ${nacional.slice(2, 6)}-${nacional.slice(6)}`;
  return `${nacional.slice(0, 3)} ${nacional.slice(3, 6)}-${nacional.slice(6)}`;
}

export const urlWhatsApp = (numero: string, mensaje: string) =>
  `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;

// ---------------------------------------------------------------------------
// Listado
// ---------------------------------------------------------------------------

export type FiltroCobros = {
  /** 'pendientes' = deben plata (sin rechazados). */
  filtro: 'pendientes' | 'todos';
  /** YYYY-MM-DD de retiro/entrega. */
  fecha?: string | null;
  /** Nombre o teléfono. */
  busqueda?: string;
};

export type FilaCobro = { orden: OrdenCobro; situacion: SituacionCobro };

const sinTildes = (texto: string) =>
  texto.toLocaleLowerCase('es-AR').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

const esSanguchitos = (orden: OrdenCobro) => orden.tipo === 'sanguchitos';

const filaDe = (orden: OrdenCobro, pagos: Map<string, PagoPedidoReal>): FilaCobro => ({
  orden,
  situacion: situacionCobro(orden, orden.pedidoRealId ? pagos.get(orden.pedidoRealId) : null),
});

function coincideBusqueda(orden: OrdenCobro, busqueda: string): boolean {
  const texto = busqueda.trim();
  if (!texto) return true;
  // Solo dígitos y separadores: se busca por teléfono.
  if (/^[\d\s+()-]+$/.test(texto)) {
    const digitos = texto.replace(/\D/g, '');
    if (!digitos) return true;
    const tel = String(orden.clienteTelefono ?? '').replace(/\D/g, '');
    if (!tel) return false;
    const clave = claveTelefono(digitos);
    return tel.includes(digitos) || (clave !== '' && claveTelefono(tel).includes(clave));
  }
  return sinTildes(String(orden.clienteNombre ?? '')).includes(sinTildes(texto));
}

const compararPorRetiro = (a: FilaCobro, b: FilaCobro) =>
  String(a.orden.fechaRetiro ?? '9999').localeCompare(String(b.orden.fechaRetiro ?? '9999')) ||
  String(a.orden.horaRetiro ?? '').localeCompare(String(b.orden.horaRetiro ?? '')) ||
  String(a.orden.clienteNombre ?? '').localeCompare(String(b.orden.clienteNombre ?? ''), 'es') ||
  a.orden.id.localeCompare(b.orden.id);

/** Pedidos de Sanguchitos del filtro, ordenados por día y turno de retiro. */
export function filtrarCobros(
  ordenes: OrdenCobro[],
  pagos: Map<string, PagoPedidoReal>,
  { filtro, fecha = null, busqueda = '' }: FiltroCobros
): FilaCobro[] {
  return ordenes
    .filter(esSanguchitos)
    .filter((o) => !fecha || o.fechaRetiro === fecha)
    .filter((o) => coincideBusqueda(o, busqueda))
    .map((o) => filaDe(o, pagos))
    .filter((f) => filtro === 'todos' || f.situacion.motivo !== null)
    .sort(compararPorRetiro);
}

/**
 * Un pedido cargado a mano se cobra igual que una orden aprobada de la
 * tienda: la verdad es el propio pedido.
 */
export function ordenDesdePedidoManual(pedido: PedidoManualCobro): { orden: OrdenCobro; pago: PagoPedidoReal } {
  const precioTotal = pedido.precio_total == null ? null : Number(pedido.precio_total);
  const sena = pedido.sena == null ? null : Number(pedido.sena);
  return {
    orden: {
      id: pedido.id,
      codigo: pedido.codigo ?? null,
      tipo: 'sanguchitos',
      clienteNombre: pedido.cliente?.apellido_nombre ?? null,
      clienteTelefono: pedido.cliente?.telefono ?? null,
      fechaRetiro: pedido.fecha_retiro ?? null,
      horaRetiro: pedido.hora_retiro ?? null,
      modalidadEntrega: pedido.modalidad_entrega === 'envio' ? 'delivery' : 'takeaway',
      // El envío ya está incluido en precio_total.
      total: pesos(precioTotal),
      costoEnvio: 0,
      modoPago: null,
      montoSena: sena,
      estado: 'confirmada',
      pedidoRealId: pedido.id,
    },
    pago: {
      id: pedido.id,
      precioTotal,
      sena,
      estadoPago: pedido.estado_pago ?? null,
      saldoRestantePagado: pedido.saldo_restante_pagado ?? null,
    },
  };
}

/**
 * Suma los pedidos de `pedidos` a las órdenes de la tienda. Los que son el
 * pedido real de una orden de la tienda no se repiten: solo aportan su pago.
 */
export function combinarConPedidosManuales(
  ordenesTienda: OrdenCobro[],
  pagosTienda: Map<string, PagoPedidoReal>,
  pedidos: PedidoManualCobro[]
): { ordenes: OrdenCobro[]; pagos: Map<string, PagoPedidoReal> } {
  const deLaTienda = new Set(ordenesTienda.map((o) => o.pedidoRealId).filter(Boolean) as string[]);
  const ordenes = [...ordenesTienda];
  const pagos = new Map(pagosTienda);
  for (const pedido of pedidos) {
    const { orden, pago } = ordenDesdePedidoManual(pedido);
    pagos.set(pago.id, pago);
    if (!deLaTienda.has(pedido.id)) ordenes.push(orden);
  }
  return { ordenes, pagos };
}

/** Para el contador de la pestaña. */
export const contarConSaldoPendiente = (ordenes: OrdenCobro[], pagos: Map<string, PagoPedidoReal>) =>
  filtrarCobros(ordenes, pagos, { filtro: 'pendientes' }).length;

export type FechaRetiroResumen = { fecha: string; cantidad: number; pendientes: number };

/** Días de retiro con pedidos (sin rechazados), para filtrar rápido. */
export function fechasDeRetiro(ordenes: OrdenCobro[], pagos: Map<string, PagoPedidoReal>): FechaRetiroResumen[] {
  const porFecha = new Map<string, FechaRetiroResumen>();
  for (const orden of ordenes) {
    if (!esSanguchitos(orden) || !orden.fechaRetiro || orden.estado === 'rechazada') continue;
    const resumen = porFecha.get(orden.fechaRetiro) ?? { fecha: orden.fechaRetiro, cantidad: 0, pendientes: 0 };
    resumen.cantidad += 1;
    if (filaDe(orden, pagos).situacion.motivo !== null) resumen.pendientes += 1;
    porFecha.set(orden.fechaRetiro, resumen);
  }
  return [...porFecha.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Para consultar `pedidos` con `.in()` sin armar URLs gigantes. */
export function partirEnLotes<T>(lista: T[], tamano: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < lista.length; i += tamano) lotes.push(lista.slice(i, i + tamano));
  return lotes;
}

// ---------------------------------------------------------------------------
// Recordatorio
// ---------------------------------------------------------------------------

/**
 * Mensaje de WhatsApp para recordarle al cliente que complete el pago.
 *
 * Plantilla:
 *   ¡Hola {nombre}! 👋 Te escribimos de Las Delicias por tu pedido de Sanguchitos #{ID}.
 *   📅 Retiro en el local | 🛵 Envío a domicilio: {día} · {turno}
 *   {Para confirmarlo nos falta la seña de $X | el pago de $X}
 *     o {Te recordamos que queda un saldo de $X para completar el pago.}
 *   Podés transferir al alias *{ALIAS}* y mandarnos el comprobante por acá.
 *   ¡Muchas gracias! 🥪
 */
export function armarRecordatorioPago(
  orden: OrdenCobro,
  situacion: SituacionCobro,
  { alias }: { alias?: string | null }
): string {
  const nombre = String(orden.clienteNombre ?? '').trim().split(/\s+/)[0] ?? '';
  const saludo = nombre ? `¡Hola ${nombre}! \u{1F44B}` : '¡Hola! \u{1F44B}';
  const esEnvio = orden.modalidadEntrega === 'delivery';

  // Intl pone "jueves, 24 de diciembre": sin la coma se lee más natural.
  const dia = orden.fechaRetiro
    ? formatearFechaAR(orden.fechaRetiro, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
    : '';
  const turno = formatTurnoConRango(orden.horaRetiro, orden.fechaRetiro);
  const atencion = horarioAtencionEspecial(orden.fechaRetiro);
  const cuando = [dia, turno].filter(Boolean).join(' · ');
  const lineaEntrega = cuando
    ? esEnvio
      ? `\u{1F6F5} Envío a domicilio: ${cuando}`
      : `\u{1F4C5} Retiro en el local: ${cuando}`
    : null;

  const monto = formatCurrency(situacion.montoARecordar);
  const lineaMonto =
    situacion.motivo === 'falta_sena'
      ? situacion.esPagoTotal
        ? `Para confirmarlo nos falta el pago de ${monto}.`
        : `Para confirmarlo nos falta la seña de ${monto}.`
      : `Te recordamos que queda un saldo de ${monto} para completar el pago.`;

  const aliasLimpio = String(alias ?? '').trim();
  const lineaPago = aliasLimpio
    ? `Podés transferir al alias *${aliasLimpio}* y mandarnos el comprobante por acá.`
    : 'Cuando transfieras, mandanos el comprobante por acá.';

  return [
    `${saludo} Te escribimos de Las Delicias por tu pedido de Sanguchitos #${idVisibleCobro(orden)}.`,
    ...(lineaEntrega ? [lineaEntrega] : []),
    ...(atencion ? [`\u{1F552} Ese día atendemos de ${atencion}.`] : []),
    '',
    lineaMonto,
    lineaPago,
    '',
    '¡Muchas gracias! \u{1F96A}',
  ].join('\n');
}
