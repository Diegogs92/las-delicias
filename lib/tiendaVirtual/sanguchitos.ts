/**
 * Pedidos de Sanguchitos de la tienda virtual: reglas de negocio puras.
 *
 * Todo lo que decide dinero o validez vive acá y no en la ruta ni en la
 * pantalla: la API recalcula con estas funciones (nunca confía en los precios
 * que manda el cliente) y la pantalla las usa solo para mostrar lo mismo que
 * va a calcular el servidor.
 */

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
import { RETIRO_TURNOS, formatHoraRetiroDisplay } from '@/lib/pedidos/turnos';

export type ModoPagoSanguchitos = 'sena' | 'total' | 'sin_sena';
export type TipoPedidoTienda = 'tienda' | 'sanguchitos';

export const MODOS_PAGO_SANGUCHITOS: ModoPagoSanguchitos[] = ['sena', 'total', 'sin_sena'];
export const MAX_LINEAS_SANGUCHITOS = 12;
const TELEFONO_MIN_DIGITOS = 8;
const TELEFONO_MAX_DIGITOS = 15;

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
  total: number;
  totalUnidades: number;
  modoPago: ModoPagoSanguchitos;
  montoSena: number;
  fechaRetiro: string;
  turno: string;
  clienteNombre: string;
  /** Solo dígitos, con código de país si el cliente lo escribió. */
  telefono: string;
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
 * La seña es la mitad del total y, si el total es impar, se redondea hacia
 * arriba al peso: así nunca queda una seña menor al 50% prometido.
 */
export function calcularSena(total: number, modo: ModoPagoSanguchitos): number {
  const base = aPesosEnteros(total);
  if (modo === 'total') return base;
  if (modo === 'sena') return Math.ceil(base / 2);
  return 0;
}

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

export function validarPedidoSanguchitos(
  entrada: unknown,
  preciosVigentes: Record<string, number>,
  hoy: string = hoyIsoLocal()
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

  const lineas = resolverLineas(datos.lineas, preciosVigentes);
  if (!lineas.ok) return { ok: false, error: lineas.error ?? "Pedido invalido." };

  const total = lineas.lineas.reduce((acc, l) => acc + l.subtotal, 0);
  const totalUnidades = lineas.lineas.reduce((acc, l) => acc + l.cantidad, 0);

  return {
    ok: true,
    pedido: {
      lineas: lineas.lineas,
      total,
      totalUnidades,
      modoPago,
      montoSena: calcularSena(total, modoPago),
      fechaRetiro: fecha.fecha,
      turno: turno.turno,
      clienteNombre,
      telefono,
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
 */
export function armarFilasPedido(pedido: PedidoSanguchitosValidado, contexto: ContextoFilasPedido) {
  const saldoCubierto = pedido.montoSena >= pedido.total;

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
      observaciones: null,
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
  total: number;
  montoSena: number;
  lineas: Array<Pick<LineaSanguchitos, 'variedad' | 'tipoPan' | 'cantidad' | 'subtotal'>>;
};

export function armarMensajeWhatsApp(datos: DatosMensajeWhatsApp): string {
  const { total, sena, saldo } = calcularMontos(datos.total, datos.modoPago);
  const detalle = datos.lineas.map(
    (l) => `• ${l.cantidad} x ${l.variedad} (${l.tipoPan}) = ${formatCurrency(l.subtotal)}`
  );

  const lineasPago =
    datos.modoPago === 'sin_sena'
      ? [
          `\u{1F4B0} Total: ${formatCurrency(total)}`,
          'Sin seña: el pedido queda a la espera de aprobación.',
          `Saldo al retirar: ${formatCurrency(saldo)}`,
        ]
      : [
          `\u{1F4B0} Total: ${formatCurrency(total)}`,
          `Transferido (${etiquetaModoPago(datos.modoPago)}): ${formatCurrency(sena)}`,
          `Saldo al retirar: ${formatCurrency(saldo)}`,
          '',
          // El comprobante viaja por este chat, no se sube al sitio.
          '\u{1F4CE} Te adjunto el comprobante de la transferencia.',
        ];

  return [
    '\u{1F44B} Hola Las Delicias...',
    '',
    `\u{1F4DD} Nuevo pedido de Sanguchitos #${datos.id.toUpperCase()}`,
    '',
    `\u{1F464} Cliente: ${datos.clienteNombre}`,
    `\u{1F4C5} Retiro: ${formatearFechaAR(datos.fechaRetiro)} · ${formatHoraRetiroDisplay(datos.turno)}`,
    '',
    ...lineasPago,
    '',
    '\u{1F96A} Detalle del pedido:',
    ...detalle,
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
  total: number;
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
      total: orden.total,
      totalUnidades: lineas.reduce((acc, l) => acc + l.cantidad, 0),
      modoPago: orden.modoPago,
      montoSena: orden.montoSena,
      fechaRetiro: orden.fechaRetiro,
      turno: orden.horaRetiro,
      clienteNombre: orden.clienteNombre,
      telefono,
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
 */
export function ordenDesdePedido(
  pedido: PedidoSanguchitosValidado,
  datos: { id: string; creadoEn: string }
): TiendaOrder {
  return {
    id: datos.id,
    createdAt: datos.creadoEn,
    total: pedido.total,
    costoEnvio: 0,
    totalUnidades: pedido.totalUnidades,
    canal: 'manual',
    clienteNombre: pedido.clienteNombre,
    modalidadEntrega: 'takeaway',
    medioPago: 'transferencia',
    sucursal: SUCURSAL_SANGUCHITOS,
    direccionEntrega: null,
    ubicacionPin: null,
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

export type DecisionAprobacion = 'crear' | 'ya_aprobada' | 'bloqueada';

/**
 * Que hacer al aprobar. Una orden 'confirmada' SIN pedido real quedo a medias
 * (se cayo el proceso despues de marcarla): hay que crear el pedido. Una
 * rechazada no se puede aprobar.
 */
export function decidirAprobacion(orden: {
  tipo: TipoPedidoTienda;
  estado: 'pendiente_comprobante' | 'confirmada' | 'rechazada';
  pedidoRealId: string | null;
}): DecisionAprobacion {
  if (orden.estado === 'rechazada') return 'bloqueada';
  if (orden.estado === 'confirmada' && orden.pedidoRealId) return 'ya_aprobada';
  return 'crear';
}
