/**
 * Pedidos de Sanguchitos de la tienda virtual: reglas de negocio puras.
 *
 * Todo lo que decide dinero o validez vive acá y no en la ruta ni en la
 * pantalla: la API recalcula con estas funciones (nunca confía en los precios
 * que manda el cliente) y la pantalla las usa solo para mostrar lo mismo que
 * va a calcular el servidor.
 */

import { getCapacidadPorFecha } from '@/lib/capacidad';
import { formatCurrency } from '@/lib/format';
import type { TiendaOrder } from '@/lib/tiendaVirtualOrders';
import { TZ, formatearFechaAR, hoyIsoLocal, sumarDias } from '@/lib/fechas';
import {
  MAX_CANTIDAD,
  MIN_CANTIDAD,
  STEP_CANTIDAD,
  TIPOS_PAN,
} from '@/lib/pedidos/form-constants';
import { normalizarTelefono } from '@/lib/pedidos/form-utils';
import { getCategoriaBase } from '@/lib/variedades';
import { RETIRO_TURNOS, formatTurnoConRango, horarioAtencionEspecial } from '@/lib/pedidos/turnos';
import { coordenadasValidas, isDentroDeZonaEnvio, ubicacionDesdePin, ubicacionPin } from '@/lib/tiendaVirtual/zonaEnvio';

export type ModoPagoSanguchitos = 'sena' | 'total' | 'sin_sena';
/** Cómo recibe el cliente el pedido. En `tienda_virtual_pedidos` es takeaway/delivery. */
export type ModalidadSanguchitos = 'retiro' | 'envio';
export type TipoPedidoTienda = 'tienda' | 'sanguchitos';

export const MODOS_PAGO_SANGUCHITOS: ModoPagoSanguchitos[] = ['sena', 'total', 'sin_sena'];

export const MENSAJE_ENVIO_PAGO_TOTAL = 'Los pedidos con envío se pagan por completo antes de enviarse.';
export const MENSAJE_PAGO_TOTAL = 'Los pedidos se aceptan solo con el pago total por adelantado.';

/**
 * Formas de pago que se ofrecen hoy: solo el pago total por adelantado, sea
 * envío o retiro. 'sena' y 'sin_sena' quedan en el tipo porque hay pedidos
 * viejos guardados así, pero ya no se aceptan pedidos nuevos con esos modos.
 */
export function modosPagoPara(_modalidad?: string | null): ModoPagoSanguchitos[] {
  return ['total'];
}
export const MAX_LINEAS_SANGUCHITOS = 12;
const TELEFONO_MIN_DIGITOS = 8;
const TELEFONO_MAX_DIGITOS = 15;
const DIRECCION_MAX_CARACTERES = 200;

export type LineaSanguchitosEntrada = {
  variedad: string;
  tipoPan: string;
  cantidad: number;
};

export type LineaSanguchitos = LineaSanguchitosEntrada & {
  precioUnitario: number;
  subtotal: number;
};

export type PedidoSanguchitosValidado = {
  lineas: LineaSanguchitos[];
  /** Suma de las líneas, sin envío. */
  totalProductos: number;
  /** 0 en retiro. En envío, el costo vigente leído por el servidor. */
  costoEnvio: number;
  /** Lo que paga el cliente: productos + envío. La seña se calcula sobre esto. */
  total: number;
  totalUnidades: number;
  modoPago: ModoPagoSanguchitos;
  montoSena: number;
  fechaRetiro: string;
  turno: string;
  clienteNombre: string;
  /** Solo dígitos, con código de país si el cliente lo escribió. */
  telefono: string;
  modalidad: ModalidadSanguchitos;
  /** Solo en envío. */
  direccion: string | null;
  /** Solo en envío: punto elegido de las sugerencias, dentro de la zona. */
  ubicacion: { lat: number; lon: number } | null;
};

// El proyecto no usa strict: sin `error?: undefined` en el caso ok, TypeScript
// no deja leer `.error` despues de descartar el caso ok.
export type Resultado<T> = ({ ok: true; error?: undefined } & T) | { ok: false; error: string };

// ---------------------------------------------------------------------------
// Montos
// ---------------------------------------------------------------------------

const aPesosEnteros = (valor: number) => (Number.isFinite(valor) && valor > 0 ? Math.round(valor) : 0);

/**
 * Lo que el cliente transfiere por adelantado.
 *
 * `total` es lo que paga el cliente: productos + envío (si hay envío). La seña
 * es la mitad de ese total y el pago total lo cubre entero, envío incluido. Si
 * el total es impar, la seña se redondea hacia arriba al peso: así nunca queda
 * una seña menor al 50% prometido.
 */
export function calcularSena(total: number, modo: ModoPagoSanguchitos): number {
  const base = aPesosEnteros(total);
  if (modo === 'total') return base;
  if (modo === 'sena') return Math.ceil(base / 2);
  return 0;
}

/** `total` = productos + envío. Devuelve lo que se transfiere ahora y el saldo a cobrar. */
export function calcularMontos(total: number, modo: ModoPagoSanguchitos) {
  const totalEntero = aPesosEnteros(total);
  const sena = calcularSena(totalEntero, modo);
  return { total: totalEntero, sena, saldo: totalEntero - sena };
}

/** Con seña o pago total hay que adjuntar comprobante; sin seña no. */
export const requiereComprobante = (modo: ModoPagoSanguchitos): boolean => modo !== 'sin_sena';

export function etiquetaModoPago(modo: ModoPagoSanguchitos | null | undefined): string {
  if (modo === 'sena') return 'Seña 50%';
  if (modo === 'total') return 'Pago total';
  if (modo === 'sin_sena') return 'Sin seña';
  return '';
}

/** En un pedido sin seña no hay pago que confirmar: el empleado lo aprueba. */
export function etiquetaBotonConfirmar(order: {
  tipo?: TipoPedidoTienda | null;
  modoPago?: ModoPagoSanguchitos | null;
}): 'Aprobar' | 'Confirmar' {
  return order.tipo === 'sanguchitos' && order.modoPago === 'sin_sena' ? 'Aprobar' : 'Confirmar';
}

// ---------------------------------------------------------------------------
// Fecha y turno
// ---------------------------------------------------------------------------

/** Primer día en que se puede retirar: mañana, según el calendario argentino. */
export function fechaMinimaRetiro(ahora: Date = new Date()): string {
  // `hoyIsoLocal` lee el reloj real; para poder fijar el instante en las
  // pruebas se calcula el día argentino de `ahora` con la misma zona.
  const hoy = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);
  return sumarDias(hoy, 1);
}

const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

const esFechaReal = (valor: string) => {
  const m = FECHA_ISO.exec(valor);
  if (!m) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
};

/** `hoy` es el día argentino (YYYY-MM-DD): se inyecta para poder probarlo. */
export function validarFechaRetiro(fecha: unknown, hoy: string): Resultado<{ fecha: string }> {
  const valor = typeof fecha === 'string' ? fecha.trim() : '';
  if (!valor || !esFechaReal(valor)) {
    return { ok: false, error: 'Elegí una fecha de retiro válida.' };
  }
  if (valor < sumarDias(hoy, 1)) {
    return { ok: false, error: 'La fecha de retiro debe ser a partir de mañana.' };
  }
  return { ok: true, fecha: valor };
}

export function validarTurno(turno: unknown): Resultado<{ turno: string }> {
  const valor = typeof turno === 'string' ? turno.trim() : '';
  if (RETIRO_TURNOS.some((t) => t.value === valor)) {
    return { ok: true, turno: valor };
  }
  return { ok: false, error: 'Elegí un turno de retiro válido.' };
}

// ---------------------------------------------------------------------------
// Envío a domicilio
// ---------------------------------------------------------------------------

/** El envío es solo a la mañana: mismo criterio que la tienda. */
export const TURNO_ENVIO = '09:00:00';

/** Días (MM-DD) sin envíos, todos los años: el reparto no sale en las fiestas. */
export const DIAS_SIN_ENVIO = ['12-23', '12-24', '12-30', '12-31'] as const;

/** ¿Se puede pedir envío para ese día? Una fecha inválida no permite envío. */
export function envioPermitidoEn(fechaIso: string): boolean {
  const valor = String(fechaIso ?? '').trim();
  if (!esFechaReal(valor)) return false;
  return !(DIAS_SIN_ENVIO as readonly string[]).includes(valor.slice(5));
}

export function mensajeFechaSinEnvio(fechaIso: string): string {
  const dia = formatearFechaAR(fechaIso, { day: '2-digit', month: '2-digit' });
  return `El ${dia} no hacemos envíos. Elegí otro día o retiralo en el local.`;
}

const TURNO_TARDE = '18:00:00';

export const MENSAJE_DOMINGO_SOLO_MANANA = 'Los domingos entregamos solo por la mañana.';

/** Los domingos no se entrega a la tarde (mañana y mediodía sí). */
export function turnoPermitidoEn(fechaIso: string, turno: string): boolean {
  const esDomingo = new Date(`${fechaIso}T00:00:00Z`).getUTCDay() === 0;
  return !(esDomingo && turno === TURNO_TARDE);
}

/** Turnos que se ofrecen según cómo se recibe el pedido y qué día. */
export function turnosPara(modalidad: ModalidadSanguchitos, fechaIso?: string) {
  const turnos = modalidad === 'envio' ? RETIRO_TURNOS.filter((t) => t.value === TURNO_ENVIO) : [...RETIRO_TURNOS];
  return fechaIso ? turnos.filter((t) => turnoPermitidoEn(fechaIso, t.value)) : turnos;
}

type EntregaValidada = Pick<PedidoSanguchitosValidado, 'modalidad' | 'direccion' | 'ubicacion' | 'costoEnvio'>;

/**
 * Valida cómo se recibe el pedido. Sin modalidad se toma como retiro: es lo
 * que mandaban los clientes antes de que existiera el envío.
 */
function validarEntrega(
  datos: Record<string, unknown>,
  fecha: string,
  turno: string,
  costoEnvio: number
): Resultado<{ entrega: EntregaValidada }> {
  const modalidad = datos.modalidad == null || datos.modalidad === '' ? 'retiro' : datos.modalidad;
  if (modalidad === 'retiro') {
    return { ok: true, entrega: { modalidad: 'retiro', direccion: null, ubicacion: null, costoEnvio: 0 } };
  }
  if (modalidad !== 'envio') {
    return { ok: false, error: 'Elegí si lo retirás o te lo enviamos.' };
  }

  const direccion = String(datos.direccion ?? '').trim();
  if (!direccion) {
    return { ok: false, error: 'Escribí la dirección de entrega.' };
  }
  if (direccion.length > DIRECCION_MAX_CARACTERES) {
    return { ok: false, error: 'La dirección es demasiado larga.' };
  }
  const ubicacion = coordenadasValidas(datos.lat, datos.lon);
  if (!ubicacion) {
    return { ok: false, error: 'Elegí tu dirección de la lista de sugerencias.' };
  }
  if (!isDentroDeZonaEnvio(ubicacion.lat, ubicacion.lon)) {
    return { ok: false, error: 'Esa dirección está fuera de la zona de envíos. Podés retirarlo en el local.' };
  }
  if (turno !== TURNO_ENVIO) {
    return { ok: false, error: 'Los envíos se entregan solo a la mañana.' };
  }
  if (!envioPermitidoEn(fecha)) {
    return { ok: false, error: mensajeFechaSinEnvio(fecha) };
  }

  return { ok: true, entrega: { modalidad: 'envio', direccion, ubicacion, costoEnvio: aPesosEnteros(costoEnvio) } };
}

// ---------------------------------------------------------------------------
// Líneas
// ---------------------------------------------------------------------------

/**
 * Valida las líneas contra el catálogo vigente y fija el precio.
 *
 * `preciosVigentes` es `variedad -> precio` solo de las variedades activas con
 * destino 'pedidos'. Cualquier precio que venga en la entrada se ignora.
 */
export function resolverLineas(
  lineas: unknown,
  preciosVigentes: Record<string, number>
): Resultado<{ lineas: LineaSanguchitos[] }> {
  if (!Array.isArray(lineas) || lineas.length === 0) {
    return { ok: false, error: 'Agregá al menos una variedad al pedido.' };
  }
  if (lineas.length > MAX_LINEAS_SANGUCHITOS) {
    return { ok: false, error: `Podés pedir hasta ${MAX_LINEAS_SANGUCHITOS} variedades por pedido.` };
  }

  const resueltas: LineaSanguchitos[] = [];
  const vistas = new Set<string>();

  for (const cruda of lineas) {
    const variedad = String((cruda as any)?.variedad ?? '').trim();
    const tipoPan = String((cruda as any)?.tipoPan ?? '').trim();
    const cantidad = Number((cruda as any)?.cantidad);

    if (!variedad) {
      return { ok: false, error: 'Elegí la variedad en todas las líneas.' };
    }
    if (!Object.prototype.hasOwnProperty.call(preciosVigentes, variedad)) {
      return { ok: false, error: `La variedad "${variedad}" no está disponible.` };
    }
    if (!(TIPOS_PAN as string[]).includes(tipoPan)) {
      return { ok: false, error: `Elegí un tipo de pan válido para "${variedad}".` };
    }
    if (
      !Number.isInteger(cantidad) ||
      cantidad < MIN_CANTIDAD ||
      cantidad > MAX_CANTIDAD ||
      cantidad % STEP_CANTIDAD !== 0
    ) {
      return {
        ok: false,
        error: `La cantidad de "${variedad}" debe ser un múltiplo de ${STEP_CANTIDAD}, entre ${MIN_CANTIDAD} y ${MAX_CANTIDAD}.`,
      };
    }

    const clave = `${variedad}|${tipoPan}`;
    if (vistas.has(clave)) {
      return {
        ok: false,
        error: `"${variedad}" (${tipoPan}) está repetida. Sumá la cantidad en una sola línea.`,
      };
    }
    vistas.add(clave);

    const precioUnitario = Math.round(Number(preciosVigentes[variedad]));
    if (!Number.isFinite(precioUnitario) || precioUnitario <= 0) {
      return { ok: false, error: `La variedad "${variedad}" no está disponible.` };
    }

    resueltas.push({
      variedad,
      tipoPan,
      cantidad,
      precioUnitario,
      subtotal: precioUnitario * cantidad,
    });
  }

  return { ok: true, lineas: resueltas };
}

// ---------------------------------------------------------------------------
// Pedido completo
// ---------------------------------------------------------------------------

export type ContextoValidacion = {
  /** Costo de envío vigente (configuración de la tienda). El del cliente se ignora. */
  costoEnvio?: number;
};

export function validarPedidoSanguchitos(
  entrada: unknown,
  preciosVigentes: Record<string, number>,
  hoy: string = hoyIsoLocal(),
  contexto: ContextoValidacion = {}
): Resultado<{ pedido: PedidoSanguchitosValidado }> {
  if (!entrada || typeof entrada !== 'object') {
    return { ok: false, error: 'Pedido inválido.' };
  }
  const datos = entrada as Record<string, unknown>;

  const modoPago = datos.modoPago as ModoPagoSanguchitos;
  if (!MODOS_PAGO_SANGUCHITOS.includes(modoPago)) {
    return { ok: false, error: 'Elegí cómo querés pagar.' };
  }

  const clienteNombre = String(datos.clienteNombre ?? '').trim();
  if (!clienteNombre) {
    return { ok: false, error: 'Escribí tu nombre para continuar.' };
  }

  const telefono = normalizarTelefono(String(datos.telefono ?? ''));
  if (telefono.length < TELEFONO_MIN_DIGITOS || telefono.length > TELEFONO_MAX_DIGITOS) {
    return { ok: false, error: 'Escribí un teléfono válido para poder avisarte.' };
  }

  const fecha = validarFechaRetiro(datos.fechaRetiro, hoy);
  if (!fecha.ok) return { ok: false, error: fecha.error ?? "Pedido invalido." };

  const turno = validarTurno(datos.turno);
  if (!turno.ok) return { ok: false, error: turno.error ?? "Pedido invalido." };

  if (!turnoPermitidoEn(fecha.fecha, turno.turno)) return { ok: false, error: MENSAJE_DOMINGO_SOLO_MANANA };

  const entrega = validarEntrega(datos, fecha.fecha, turno.turno, contexto.costoEnvio ?? 0);
  if (!entrega.ok) return { ok: false, error: entrega.error ?? "Pedido invalido." };

  if (modoPago !== 'total') {
    return {
      ok: false,
      error: entrega.entrega.modalidad === 'envio' ? MENSAJE_ENVIO_PAGO_TOTAL : MENSAJE_PAGO_TOTAL,
    };
  }

  const lineas = resolverLineas(datos.lineas, preciosVigentes);
  if (!lineas.ok) return { ok: false, error: lineas.error ?? "Pedido invalido." };

  const totalProductos = lineas.lineas.reduce((acc, l) => acc + l.subtotal, 0);
  const totalUnidades = lineas.lineas.reduce((acc, l) => acc + l.cantidad, 0);
  const total = totalProductos + entrega.entrega.costoEnvio;

  return {
    ok: true,
    pedido: {
      lineas: lineas.lineas,
      totalProductos,
      costoEnvio: entrega.entrega.costoEnvio,
      total,
      totalUnidades,
      modoPago,
      montoSena: calcularSena(total, modoPago),
      fechaRetiro: fecha.fecha,
      turno: turno.turno,
      clienteNombre,
      telefono,
      modalidad: entrega.entrega.modalidad,
      direccion: entrega.entrega.direccion,
      ubicacion: entrega.entrega.ubicacion,
    },
  };
}

// ---------------------------------------------------------------------------
// Pedido web -> filas de `pedidos` + `sandwiches`
// ---------------------------------------------------------------------------

export type ContextoFilasPedido = {
  clienteId: string;
  codigo: string;
  /** Día argentino YYYY-MM-DD, para las fechas de pago. */
  hoy: string;
  /** Empleado que aprueba, si se conoce. Los pedidos web no tienen uno al tomarse. */
  empleadoId?: string | null;
};

/**
 * Replica lo que inserta `components/PedidoForm.tsx` al tomar un pedido nuevo:
 * estado 'Pendiente de cocina', la seña como transferencia y el saldo marcado
 * como pagado solo cuando la seña cubre todo.
 *
 * Con envío, `precio_total` es productos + envío (lo que se cobra, para que
 * la seña y el saldo cierren) y el envío se detalla en `observaciones`, que es
 * lo que ven cocina y quien entrega. Las columnas de envío de `pedidos`
 * (migración 20261227000000) se escriben solo en los envíos: un retiro se
 * sigue pudiendo aprobar aunque esa migración todavía no esté aplicada.
 */
export function armarFilasPedido(pedido: PedidoSanguchitosValidado, contexto: ContextoFilasPedido) {
  const saldoCubierto = pedido.montoSena >= pedido.total;
  const esEnvio = pedido.modalidad === 'envio';
  const envio = esEnvio
    ? {
        modalidad_entrega: 'envio' as const,
        direccion_entrega: pedido.direccion,
        ubicacion_pin: pedido.ubicacion ? ubicacionPin(pedido.ubicacion.lat, pedido.ubicacion.lon) : null,
        costo_envio: pedido.costoEnvio,
      }
    : {};

  return {
    pedido: {
      cliente_id: contexto.clienteId,
      codigo: contexto.codigo,
      precio_total: pedido.total,
      sena: pedido.montoSena,
      fecha_pago_sena: contexto.hoy,
      medio_pago_sena: 'Transferencia' as const,
      fecha_retiro: pedido.fechaRetiro,
      hora_retiro: pedido.turno,
      saldo_restante_pagado: saldoCubierto,
      medio_pago_saldo: saldoCubierto ? ('Transferencia' as const) : null,
      fecha_pago_saldo: saldoCubierto ? contexto.hoy : null,
      estado_pago: saldoCubierto ? ('Pagado totalmente' as const) : ('Señado' as const),
      estado_pedido: 'Pendiente de cocina' as const,
      empleado_toma_pedido_id: contexto.empleadoId ?? null,
      observaciones: esEnvio
        ? `ENVÍO A DOMICILIO (mañana): ${pedido.direccion ?? '-'} · Costo de envío ${formatCurrency(pedido.costoEnvio)}`
        : null,
      ...envio,
    },
    sandwiches: pedido.lineas.map((linea) => ({
      variedad: linea.variedad,
      cantidad: linea.cantidad,
      precio_unitario: linea.precioUnitario,
      tipo_pan: linea.tipoPan,
    })),
  };
}

// ---------------------------------------------------------------------------
// Resumen para WhatsApp
// ---------------------------------------------------------------------------

export type DatosMensajeWhatsApp = {
  id: string;
  clienteNombre: string;
  fechaRetiro: string;
  turno: string;
  modoPago: ModoPagoSanguchitos;
  /** Total de productos, sin envío (como `TiendaOrder.total`). */
  total: number;
  montoSena: number;
  /** Sin modalidad se toma como retiro. */
  modalidad?: ModalidadSanguchitos;
  direccion?: string | null;
  costoEnvio?: number;
  lineas: Array<Pick<LineaSanguchitos, 'variedad' | 'tipoPan' | 'cantidad' | 'subtotal'>>;
};

export function armarMensajeWhatsApp(datos: DatosMensajeWhatsApp): string {
  const esEnvio = datos.modalidad === 'envio';
  const costoEnvio = esEnvio ? aPesosEnteros(datos.costoEnvio ?? 0) : 0;
  const { total, sena, saldo } = calcularMontos(datos.total + costoEnvio, datos.modoPago);
  const etiquetaSaldo = esEnvio ? 'Saldo al recibir' : 'Saldo al retirar';
  const detalle = datos.lineas.map(
    (l) => `• ${l.cantidad} x ${l.variedad} (${l.tipoPan}) = ${formatCurrency(l.subtotal)}`
  );

  const cuando = `${formatearFechaAR(datos.fechaRetiro)} · ${formatTurnoConRango(datos.turno, datos.fechaRetiro)}`;
  const atencion = horarioAtencionEspecial(datos.fechaRetiro);
  const lineasEntrega = [
    ...(esEnvio
      ? [
          `\u{1F6F5} Envío a domicilio: ${cuando}`,
          `\u{1F3E0} Dirección: ${String(datos.direccion ?? '').trim() || '-'}`,
        ]
      : [`\u{1F4C5} Retiro en el local: ${cuando}`]),
    ...(atencion ? [`\u{1F552} Ese día atendemos de ${atencion}.`] : []),
  ];

  const lineasTotal = esEnvio
    ? [
        `Subtotal: ${formatCurrency(datos.total)}`,
        `Costo de envío: ${formatCurrency(costoEnvio)}`,
        `\u{1F4B0} Total: ${formatCurrency(total)}`,
      ]
    : [`\u{1F4B0} Total: ${formatCurrency(total)}`];

  const lineasPago =
    datos.modoPago === 'sin_sena'
      ? [
          ...lineasTotal,
          'Sin seña: el pedido queda a la espera de aprobación.',
          `${etiquetaSaldo}: ${formatCurrency(saldo)}`,
        ]
      : [
          ...lineasTotal,
          // "Seña" y no "Transferido": no está cobrado hasta que el operador revisa la transferencia.
          `Seña: ${formatCurrency(sena)}`,
          `${etiquetaSaldo}: ${formatCurrency(saldo)}`,
        ];

  // El comprobante viaja por este chat, no se sube al sitio.
  const avisoComprobante =
    datos.modoPago === 'sin_sena'
      ? []
      : ['', 'El pedido se confirmará cuando se reciba el comprobante de la transferencia.'];

  return [
    '\u{1F44B} Hola Las Delicias...',
    '',
    `\u{1F4DD} Nuevo pedido de Sanguchitos #${datos.id.toUpperCase()}`,
    '',
    `\u{1F464} Cliente: ${datos.clienteNombre}`,
    ...lineasEntrega,
    '',
    ...lineasPago,
    '',
    '\u{1F96A} Detalle del pedido:',
    ...detalle,
    ...avisoComprobante,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Catalogo y clientes
// ---------------------------------------------------------------------------

export type FilaVariedadPrecio = {
  variedad?: string | null;
  precio?: number | null;
  activo?: boolean | null;
  categoria?: string | null;
  destino?: string | null;
};

/**
 * De las filas de `variedad_precios` arma `variedad -> precio` con lo que se
 * puede pedir como Sanguchito: activas, con destino 'pedidos', de la categoria
 * Sandwiches y con precio positivo. Bocaditos y Picadas quedan afuera: tienen
 * cantidad libre y no entran en la regla de multiplos de 8.
 */
export function preciosVigentesDesdeFilas(filas: FilaVariedadPrecio[]): Record<string, number> {
  const precios: Record<string, number> = {};
  for (const fila of filas) {
    const variedad = String(fila.variedad ?? '').trim();
    if (!variedad || fila.activo === false) continue;
    // Sin destino NO cuenta como pedidos: es el mismo criterio que el filtro
    // `destino = 'pedidos'` de los hooks de la pagina y de fetchPreciosVigentes.
    // (La columna es NOT NULL desde 20261202110000, asi que no deberia ocurrir.)
    if (fila.destino !== 'pedidos') continue;
    const categoria = fila.categoria || getCategoriaBase(variedad);
    if (categoria !== 'Sandwiches') continue;
    const precio = Math.round(Number(fila.precio ?? 0));
    if (!Number.isFinite(precio) || precio <= 0) continue;
    precios[variedad] = precio;
  }
  return precios;
}

/**
 * Formas en que el mismo telefono puede estar guardado en `clientes`: el
 * formulario de empleados guarda lo que se tipea, asi que un cliente cargado
 * como 3815551234 tiene que reconocerse cuando la tienda recibe 543815551234.
 */
export function variantesTelefono(telefono: string): string[] {
  const digitos = normalizarTelefono(telefono);
  if (!digitos) return [];
  const variantes = new Set<string>([digitos]);

  let local = digitos;
  if (local.startsWith('54')) {
    local = local.slice(2);
    variantes.add(local);
  }
  if (local.startsWith('9') && local.length > 10) {
    variantes.add(local);
    local = local.slice(1);
    variantes.add(local);
  }
  if (local.startsWith('0')) {
    variantes.add(local.slice(1));
  }
  return [...variantes];
}

// ---------------------------------------------------------------------------
// Orden guardada -> pedido validado (al aprobar)
// ---------------------------------------------------------------------------

export type OrdenSanguchitosGuardada = {
  tipo: TipoPedidoTienda;
  clienteNombre: string;
  clienteTelefono: string | null;
  fechaRetiro: string | null;
  horaRetiro: string | null;
  modoPago: ModoPagoSanguchitos | null;
  montoSena: number | null;
  /** Total de productos, sin envío. */
  total: number;
  /** Ausentes en órdenes de antes del envío: se toman como retiro. */
  modalidadEntrega?: 'takeaway' | 'delivery';
  costoEnvio?: number;
  direccionEntrega?: string | null;
  ubicacionPin?: string | null;
  items: Array<{
    id: string;
    precio: number;
    cantidad: number;
    subtotal: number;
    tipoPan?: string | null;
  }>;
};

/**
 * Reconstruye lo que se va a cargar en `pedidos` a partir de la orden que quedo
 * esperando. No recalcula nada: los importes ya los fijo el servidor al crear
 * la orden. Solo exige que esten todos los datos para armar el pedido real.
 */
export function pedidoDesdeOrden(orden: OrdenSanguchitosGuardada): Resultado<{ pedido: PedidoSanguchitosValidado }> {
  if (orden.tipo !== 'sanguchitos') {
    return { ok: false, error: 'El pedido no es de Sanguchitos.' };
  }
  if (!orden.fechaRetiro || !orden.horaRetiro || !orden.modoPago || orden.montoSena == null) {
    return { ok: false, error: 'Al pedido le faltan el retiro, el turno o el modo de pago.' };
  }
  const telefono = normalizarTelefono(orden.clienteTelefono ?? '');
  if (!telefono) {
    return { ok: false, error: 'Al pedido le falta el teléfono del cliente.' };
  }
  if (orden.items.length === 0 || orden.items.some((item) => !item.tipoPan)) {
    return { ok: false, error: 'Al pedido le falta el detalle de variedades o el tipo de pan.' };
  }
  const esEnvio = orden.modalidadEntrega === 'delivery';
  const direccion = esEnvio ? String(orden.direccionEntrega ?? '').trim() : '';
  if (esEnvio && !direccion) {
    return { ok: false, error: 'Al pedido con envío le falta la dirección.' };
  }
  const costoEnvio = esEnvio ? aPesosEnteros(orden.costoEnvio ?? 0) : 0;

  const lineas: LineaSanguchitos[] = orden.items.map((item) => ({
    variedad: item.id,
    tipoPan: String(item.tipoPan),
    cantidad: item.cantidad,
    precioUnitario: item.precio,
    subtotal: item.subtotal,
  }));

  return {
    ok: true,
    pedido: {
      lineas,
      totalProductos: orden.total,
      costoEnvio,
      total: orden.total + costoEnvio,
      totalUnidades: lineas.reduce((acc, l) => acc + l.cantidad, 0),
      modoPago: orden.modoPago,
      montoSena: orden.montoSena,
      fechaRetiro: orden.fechaRetiro,
      turno: orden.horaRetiro,
      clienteNombre: orden.clienteNombre,
      telefono,
      modalidad: esEnvio ? 'envio' : 'retiro',
      direccion: esEnvio ? direccion : null,
      ubicacion: esEnvio ? ubicacionDesdePin(orden.ubicacionPin) : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Pedido validado -> orden en espera (tienda_virtual_pedidos)
// ---------------------------------------------------------------------------

/** Sucursal con la que entran los pedidos web: la unica que atiende la tienda publica. */
export const SUCURSAL_SANGUCHITOS = 'don_bosco' as const;
export const CATEGORIA_SANGUCHITOS = 'Sanguchitos';

/**
 * Orden que queda esperando comprobante o aprobacion. El retiro se copia
 * tambien a `fechaPedido` para que la agenda y el ticket del panel la
 * muestren sin cambios.
 *
 * Se usan las mismas columnas que la tienda: `total` es solo productos y el
 * envio va en `costoEnvio` (el panel y el ticket suman los dos). `montoSena`
 * ya incluye el envio.
 */
export function ordenDesdePedido(
  pedido: PedidoSanguchitosValidado,
  datos: { id: string; creadoEn: string }
): TiendaOrder {
  const esEnvio = pedido.modalidad === 'envio';
  return {
    id: datos.id,
    createdAt: datos.creadoEn,
    total: pedido.totalProductos,
    costoEnvio: esEnvio ? pedido.costoEnvio : 0,
    totalUnidades: pedido.totalUnidades,
    canal: 'manual',
    clienteNombre: pedido.clienteNombre,
    modalidadEntrega: esEnvio ? 'delivery' : 'takeaway',
    medioPago: 'transferencia',
    sucursal: SUCURSAL_SANGUCHITOS,
    direccionEntrega: esEnvio ? pedido.direccion : null,
    ubicacionPin: esEnvio && pedido.ubicacion ? ubicacionPin(pedido.ubicacion.lat, pedido.ubicacion.lon) : null,
    estado: 'pendiente_comprobante',
    comprobanteRecibido: false,
    comprobanteMonto: null,
    comprobanteRecibidoAt: null,
    comprobanteArchivoTipo: null,
    comprobanteArchivoId: null,
    comprobanteArchivoUrl: null,
    confirmadoAt: null,
    nota: null,
    fechaPedido: pedido.fechaRetiro,
    franjaHoraria: null,
    tipo: 'sanguchitos',
    clienteTelefono: pedido.telefono,
    pedidoRealId: null,
    fechaRetiro: pedido.fechaRetiro,
    horaRetiro: pedido.turno,
    modoPago: pedido.modoPago,
    montoSena: pedido.montoSena,
    items: pedido.lineas.map((linea) => ({
      id: linea.variedad,
      nombre: `${linea.variedad} · ${linea.tipoPan}`,
      precio: linea.precioUnitario,
      cantidad: linea.cantidad,
      subtotal: linea.subtotal,
      categoria: CATEGORIA_SANGUCHITOS,
      tipoPan: linea.tipoPan,
    })),
  };
}

// ---------------------------------------------------------------------------
// Telefonos y aprobacion
// ---------------------------------------------------------------------------

/**
 * Forma canonica de un telefono argentino para compararlo: solo digitos, sin
 * codigo de pais (54), sin el 9 de celular y sin el 0 inicial. Sirve para
 * reconocer '381 555-1234' y '543815551234' como el mismo numero.
 */
export function claveTelefono(telefono: string): string {
  let digitos = normalizarTelefono(String(telefono ?? ''));
  if (digitos.startsWith('54')) digitos = digitos.slice(2);
  if (digitos.startsWith('9') && digitos.length > 10) digitos = digitos.slice(1);
  if (digitos.startsWith('0')) digitos = digitos.slice(1);
  return digitos;
}

export const telefonosCoinciden = (a: string, b: string): boolean => {
  const claveA = claveTelefono(a);
  return claveA !== '' && claveA === claveTelefono(b);
};

/** Ultimos 4 digitos: para traer candidatos de `clientes` sin depender del formato guardado. */
export function sufijoTelefono(telefono: string): string {
  const digitos = normalizarTelefono(String(telefono ?? ''));
  return digitos.length >= 4 ? digitos.slice(-4) : '';
}

export type DecisionAprobacion = 'crear' | 'solo_tienda' | 'ya_aprobada' | 'bloqueada';

/**
 * Solo los Sanguchitos de las fechas de fiestas (las que tienen cupo de
 * producción: 23, 24, 30 y 31 de diciembre) pasan al circuito de cocina. El
 * resto se aprueba y queda únicamente en la tienda virtual.
 */
export const entraEnCircuitoSanguchitos = (fechaRetiro: string | null | undefined): boolean =>
  getCapacidadPorFecha(fechaRetiro) != null;

/**
 * Que hacer al aprobar. Una orden 'confirmada' SIN pedido real quedo a medias
 * (se cayo el proceso despues de marcarla): hay que crear el pedido, salvo que
 * su fecha no entre en el circuito de cocina. Una rechazada no se puede aprobar.
 * Sin `fechaRetiro` se mantiene el comportamiento anterior (crear).
 */
export function decidirAprobacion(orden: {
  tipo: TipoPedidoTienda;
  estado: 'pendiente_comprobante' | 'confirmada' | 'rechazada';
  pedidoRealId: string | null;
  fechaRetiro?: string | null;
}): DecisionAprobacion {
  if (orden.estado === 'rechazada') return 'bloqueada';
  if (orden.estado === 'confirmada' && orden.pedidoRealId) return 'ya_aprobada';
  const soloTienda = orden.fechaRetiro !== undefined && !entraEnCircuitoSanguchitos(orden.fechaRetiro);
  if (soloTienda) return orden.estado === 'confirmada' ? 'ya_aprobada' : 'solo_tienda';
  return 'crear';
}
