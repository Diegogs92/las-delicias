import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { generateSixDigitOrderId } from '@/lib/tiendaVirtualOrderId';
import { getFranja } from '@/lib/tiendaVirtual/franjas';
import {
  MODOS_PAGO_SANGUCHITOS,
  type ModoPagoSanguchitos,
  type TipoPedidoTienda,
} from '@/lib/tiendaVirtual/sanguchitos';

export type TiendaOrderItem = {
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  subtotal: number;
  unidadDeVenta?: string | null;
  /** Categoria al momento de la venta (snapshot). Dice QUE es el producto. */
  categoria?: string | null;
  /** Tipo de pan elegido. Solo en pedidos de Sanguchitos. */
  tipoPan?: string | null;
};

export type TiendaOrderStatus = 'pendiente_comprobante' | 'confirmada' | 'rechazada';
export type TiendaOrderFulfillment = 'takeaway' | 'delivery';
export type TiendaOrderBranch = 'fanzolato' | 'don_bosco';
export type TiendaOrderPayment = 'transferencia' | 'efectivo';

export type TiendaOrder = {
  id: string;
  createdAt: string;
  total: number;
  costoEnvio: number;
  totalUnidades: number;
  canal: 'manual';
  clienteNombre: string;
  modalidadEntrega: TiendaOrderFulfillment;
  medioPago: TiendaOrderPayment;
  sucursal: TiendaOrderBranch;
  direccionEntrega: string | null;
  ubicacionPin: string | null;
  estado: TiendaOrderStatus;
  comprobanteRecibido: boolean;
  comprobanteMonto: number | null;
  comprobanteRecibidoAt: string | null;
  comprobanteArchivoTipo: 'imagen' | 'pdf' | null;
  comprobanteArchivoId: string | null;
  comprobanteArchivoUrl: string | null;
  confirmadoAt: string | null;
  nota: string | null;
  fechaPedido: string | null;
  /** Id de franja (ver lib/tiendaVirtual/franjas.ts). NULL en pedidos viejos. */
  franjaHoraria: string | null;
  /** 'sanguchitos' = encargue por retiro que entra a `pedidos` al aprobarse. */
  tipo: TipoPedidoTienda;
  /** Telefono del cliente (solo digitos). Solo Sanguchitos: sirve para buscarlo en `clientes` al aprobar. */
  clienteTelefono: string | null;
  /** Id del pedido real creado al aprobar (solo Sanguchitos). Null = todavia no se creo. */
  pedidoRealId: string | null;
  /** Dia de retiro elegido. Solo en pedidos de Sanguchitos. */
  fechaRetiro: string | null;
  /** Turno de retiro (valor de RETIRO_TURNOS, p. ej. '12:00:00'). Solo Sanguchitos. */
  horaRetiro: string | null;
  modoPago: ModoPagoSanguchitos | null;
  /** Lo que el cliente se compromete a transferir por adelantado. */
  montoSena: number | null;
  items: TiendaOrderItem[];
};

export const PEDIDOS_TABLE = 'tienda_virtual_pedidos';
export const PEDIDO_ITEMS_TABLE = 'tienda_virtual_pedido_items';

/**
 * Se mantiene exportada solo por compatibilidad: hasta la migracion
 * 20261216000000 los pedidos vivian como filas de `comentarios` con este
 * autor_usuario. Ya no se escribe nada con este valor.
 *
 * @deprecated Los pedidos viven en `tienda_virtual_pedidos`.
 */
export const ORDER_AUTHOR_USER = 'tienda_virtual_order';

const STOCK_COLUMNS = ['stock', 'cantidad_stock', 'cantidad_disponible'] as const;
const BRANCH_STOCK_COLUMNS: Record<TiendaOrderBranch, string> = {
  fanzolato: 'stock_fanzolato',
  don_bosco: 'stock_don_bosco',
};

const PEDIDO_COLUMNS =
  'id, created_at, updated_at, total, costo_envio, total_unidades, canal, cliente_nombre, ' +
  'modalidad_entrega, medio_pago, sucursal, direccion_entrega, ubicacion_pin, estado, ' +
  'comprobante_recibido, comprobante_monto, comprobante_recibido_at, comprobante_archivo_tipo, ' +
  'comprobante_archivo_id, comprobante_archivo_url, confirmado_at, nota, fecha_pedido, franja_horaria, ' +
  'tipo, cliente_telefono, pedido_real_id, fecha_retiro, hora_retiro, modo_pago, monto_sena';

const ITEM_COLUMNS =
  'pedido_id, item_ref, nombre, categoria, unidad_de_venta, tipo_pan, precio, cantidad, subtotal, orden';

const toInt = (value: unknown, fallback = 0) => {
  const parsed = Math.round(Number(value ?? fallback));
  return Number.isFinite(parsed) ? parsed : fallback;
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const normalizeOrder = (input: any): TiendaOrder => {
  const items: TiendaOrderItem[] = Array.isArray(input?.items)
    ? input.items.map((item: any) => ({
        id: String(item?.id || ''),
        nombre: String(item?.nombre || ''),
        precio: Number(item?.precio || 0),
        cantidad: Number(item?.cantidad || 0),
        subtotal: Number(item?.subtotal || 0),
        ...(item?.unidadDeVenta ? { unidadDeVenta: String(item.unidadDeVenta) } : {}),
        ...(item?.categoria ? { categoria: String(item.categoria) } : {}),
        ...(item?.tipoPan ? { tipoPan: String(item.tipoPan) } : {}),
      }))
    : [];

  const total = Number(input?.total || 0);
  const costoEnvioRaw = Number(input?.costoEnvio || 0);
  const costoEnvio = Math.max(0, costoEnvioRaw);
  const totalUnidades = Number(input?.totalUnidades || items.reduce((acc, item) => acc + item.cantidad, 0));
  const estadoRaw = String(input?.estado || '').toLowerCase();
  const estado: TiendaOrderStatus =
    estadoRaw === 'confirmada' || estadoRaw === 'rechazada' || estadoRaw === 'pendiente_comprobante'
      ? estadoRaw
      : 'pendiente_comprobante';
  const modalidadEntrega: TiendaOrderFulfillment = input?.modalidadEntrega === 'delivery' ? 'delivery' : 'takeaway';
  const medioPago: TiendaOrderPayment =
    modalidadEntrega === 'delivery'
      ? 'transferencia'
      : input?.medioPago === 'efectivo'
        ? 'efectivo'
        : 'transferencia';

  return {
    id: String(input?.id || generateSixDigitOrderId()),
    createdAt: String(input?.createdAt || new Date().toISOString()),
    total,
    costoEnvio: modalidadEntrega === 'delivery' ? costoEnvio : 0,
    totalUnidades,
    canal: 'manual',
    clienteNombre: String(input?.clienteNombre || '').trim(),
    modalidadEntrega,
    medioPago,
    sucursal: input?.sucursal === 'don_bosco' ? 'don_bosco' : 'fanzolato',
    direccionEntrega: input?.direccionEntrega ? String(input.direccionEntrega) : null,
    ubicacionPin: input?.ubicacionPin ? String(input.ubicacionPin) : null,
    estado,
    comprobanteRecibido: Boolean(input?.comprobanteRecibido ?? estado === 'confirmada'),
    comprobanteMonto: input?.comprobanteMonto == null ? null : Number(input.comprobanteMonto),
    comprobanteRecibidoAt: input?.comprobanteRecibidoAt ? String(input.comprobanteRecibidoAt) : null,
    comprobanteArchivoTipo:
      input?.comprobanteArchivoTipo === 'imagen' || input?.comprobanteArchivoTipo === 'pdf'
        ? input.comprobanteArchivoTipo
        : null,
    comprobanteArchivoId: input?.comprobanteArchivoId ? String(input.comprobanteArchivoId) : null,
    comprobanteArchivoUrl: input?.comprobanteArchivoUrl ? String(input.comprobanteArchivoUrl) : null,
    confirmadoAt: input?.confirmadoAt ? String(input.confirmadoAt) : null,
    nota: input?.nota ? String(input.nota).trim() : null,
    fechaPedido: input?.fechaPedido ? String(input.fechaPedido) : null,
    // Se guarda solo si el id existe en el catalogo de franjas: una franja
    // desconocida que llegue por el body no tiene que terminar en la BD, donde
    // el CHECK la rechazaria con un 500 crudo de Postgres.
    franjaHoraria: getFranja(input?.franjaHoraria)?.id ?? null,
    // Cualquier otro valor cae en 'tienda': un tipo desconocido no puede llegar
    // a la BD, donde el CHECK lo rechazaria con un 500 crudo.
    tipo: input?.tipo === 'sanguchitos' ? 'sanguchitos' : 'tienda',
    pedidoRealId: input?.pedidoRealId ? String(input.pedidoRealId) : null,
    clienteTelefono: input?.clienteTelefono ? String(input.clienteTelefono).replace(/\D/g, '') || null : null,
    fechaRetiro: input?.fechaRetiro ? String(input.fechaRetiro) : null,
    horaRetiro: input?.horaRetiro ? String(input.horaRetiro) : null,
    modoPago: MODOS_PAGO_SANGUCHITOS.includes(input?.modoPago) ? input.modoPago : null,
    montoSena: input?.montoSena == null ? null : Math.max(0, Math.round(Number(input.montoSena) || 0)),
    items,
  };
};

export const getOrderPayableTotal = (order: Pick<TiendaOrder, 'total' | 'costoEnvio'>) =>
  Math.round(Number(order.total || 0) + Number(order.costoEnvio || 0));

// ---------------------------------------------------------------------------
// Mapeo fila <-> dominio
// ---------------------------------------------------------------------------

export const rowToOrder = (row: any, itemRows: any[]): TiendaOrder =>
  normalizeOrder({
    id: row.id,
    createdAt: row.created_at,
    total: row.total,
    costoEnvio: row.costo_envio,
    totalUnidades: row.total_unidades,
    clienteNombre: row.cliente_nombre,
    modalidadEntrega: row.modalidad_entrega,
    medioPago: row.medio_pago,
    sucursal: row.sucursal,
    direccionEntrega: row.direccion_entrega,
    ubicacionPin: row.ubicacion_pin,
    estado: row.estado,
    comprobanteRecibido: row.comprobante_recibido,
    comprobanteMonto: row.comprobante_monto,
    comprobanteRecibidoAt: row.comprobante_recibido_at,
    comprobanteArchivoTipo: row.comprobante_archivo_tipo,
    comprobanteArchivoId: row.comprobante_archivo_id,
    comprobanteArchivoUrl: row.comprobante_archivo_url,
    confirmadoAt: row.confirmado_at,
    nota: row.nota,
    fechaPedido: row.fecha_pedido,
    franjaHoraria: row.franja_horaria,
    tipo: row.tipo,
    clienteTelefono: row.cliente_telefono,
    pedidoRealId: row.pedido_real_id,
    fechaRetiro: row.fecha_retiro,
    horaRetiro: row.hora_retiro,
    modoPago: row.modo_pago,
    montoSena: row.monto_sena,
    items: itemRows
      .slice()
      .sort((a, b) => Number(a.orden || 0) - Number(b.orden || 0))
      .map((item) => ({
        id: item.item_ref,
        nombre: item.nombre,
        precio: item.precio,
        cantidad: item.cantidad,
        subtotal: item.subtotal,
        ...(item.unidad_de_venta ? { unidadDeVenta: item.unidad_de_venta } : {}),
        ...(item.categoria ? { categoria: item.categoria } : {}),
        ...(item.tipo_pan ? { tipoPan: item.tipo_pan } : {}),
      })),
  });

export const orderToRow =(order: TiendaOrder) => ({
  id: order.id,
  created_at: order.createdAt,
  total: toInt(order.total),
  costo_envio: toInt(order.costoEnvio),
  total_unidades: toInt(order.totalUnidades),
  canal: 'manual',
  // La columna es NOT NULL y rechaza vacio; el nombre ya se valida en la ruta,
  // esto es la red de seguridad para no tirar un 500 crudo de Postgres.
  cliente_nombre: order.clienteNombre.trim() || '(sin nombre)',
  modalidad_entrega: order.modalidadEntrega,
  medio_pago: order.medioPago,
  sucursal: order.sucursal,
  direccion_entrega: order.direccionEntrega,
  ubicacion_pin: order.ubicacionPin,
  estado: order.estado,
  comprobante_recibido: order.comprobanteRecibido,
  comprobante_monto: order.comprobanteMonto == null ? null : toInt(order.comprobanteMonto),
  comprobante_recibido_at: order.comprobanteRecibidoAt,
  comprobante_archivo_tipo: order.comprobanteArchivoTipo,
  comprobante_archivo_id: order.comprobanteArchivoId,
  comprobante_archivo_url: order.comprobanteArchivoUrl,
  confirmado_at: order.confirmadoAt,
  nota: order.nota,
  fecha_pedido: order.fechaPedido || null,
  franja_horaria: order.franjaHoraria || null,
  tipo: order.tipo,
  cliente_telefono: order.clienteTelefono || null,
  pedido_real_id: order.pedidoRealId || null,
  fecha_retiro: order.fechaRetiro || null,
  hora_retiro: order.horaRetiro || null,
  modo_pago: order.modoPago,
  monto_sena: order.montoSena == null ? null : toInt(order.montoSena),
});

/**
 * Ids que existen de verdad en el catalogo de productos.
 *
 * No alcanza con mirar la forma del id: las promos tambien tienen UUID (viven
 * en `tienda_virtual_promos`), asi que un test de formato las daba por
 * productos y el FK de `producto_id` rechazaba el insert entero. Resultado:
 * todo pedido con una promo en el carrito fallaba.
 *
 * La unica fuente de verdad es la tabla. Es una consulta extra por pedido, y
 * es barata: un solo IN sobre la PK.
 */
const fetchProductoIdsValidos = async (supabase: any, items: TiendaOrderItem[]) => {
  const candidatos = [...new Set(items.map((i) => i.id).filter((id) => UUID_REGEX.test(id)))];
  if (candidatos.length === 0) return new Set<string>();

  const { data, error } = await supabase
    .from('tienda_virtual_productos')
    .select('id')
    .in('id', candidatos);

  // Si la consulta falla se devuelve vacio en vez de propagar: dejar todos los
  // `producto_id` en NULL degrada la trazabilidad del pedido, pero guardarlo
  // es mas importante. `item_ref` conserva el id crudo igual.
  if (error) return new Set<string>();

  return new Set<string>((data || []).map((row: any) => String(row.id)));
};

const itemsToRows = (order: TiendaOrder, productoIdsValidos: Set<string>) =>
  order.items.map((item, index) => ({
    pedido_id: order.id,
    item_ref: item.id,
    // Solo se ata al catalogo si el id es un producto real. Una promo queda en
    // NULL: su id es UUID pero no existe en tienda_virtual_productos.
    producto_id: productoIdsValidos.has(item.id) ? item.id : null,
    nombre: item.nombre || '(sin nombre)',
    categoria: item.categoria || null,
    unidad_de_venta: item.unidadDeVenta || null,
    tipo_pan: item.tipoPan || null,
    precio: Math.max(0, toInt(item.precio)),
    cantidad: Math.max(0, toInt(item.cantidad)),
    subtotal: Math.max(0, toInt(item.subtotal)),
    orden: index,
  }));

const fetchItemsFor = async (supabase: any, pedidoIds: string[]) => {
  if (pedidoIds.length === 0) return new Map<string, any[]>();

  const { data, error } = await supabase
    .from(PEDIDO_ITEMS_TABLE)
    .select(ITEM_COLUMNS)
    .in('pedido_id', pedidoIds);

  if (error) throw new Error(error.message);

  const byPedido = new Map<string, any[]>();
  for (const item of (data || []) as any[]) {
    const bucket = byPedido.get(item.pedido_id);
    if (bucket) bucket.push(item);
    else byPedido.set(item.pedido_id, [item]);
  }
  return byPedido;
};

const replaceItems = async (supabase: any, order: TiendaOrder) => {
  const { error: deleteError } = await supabase
    .from(PEDIDO_ITEMS_TABLE)
    .delete()
    .eq('pedido_id', order.id);
  if (deleteError) throw new Error(deleteError.message);

  const rows = itemsToRows(order, await fetchProductoIdsValidos(supabase, order.items));
  if (rows.length === 0) return;

  const { error: insertError } = await supabase.from(PEDIDO_ITEMS_TABLE).insert(rows);
  if (insertError) throw new Error(insertError.message);
};

const sameItems = (a: TiendaOrderItem[], b: TiendaOrderItem[]) =>
  JSON.stringify(a.map((i) => [i.id, i.nombre, i.precio, i.cantidad, i.subtotal, i.unidadDeVenta ?? null, i.tipoPan ?? null])) ===
  JSON.stringify(b.map((i) => [i.id, i.nombre, i.precio, i.cantidad, i.subtotal, i.unidadDeVenta ?? null, i.tipoPan ?? null]));

// ---------------------------------------------------------------------------
// API publica (mismas firmas que la version basada en `comentarios`)
// ---------------------------------------------------------------------------

export const listOrders = async () => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await (supabase as any)
    .from(PEDIDOS_TABLE)
    .select(PEDIDO_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  const rows = (data || []) as any[];
  const itemsByPedido = await fetchItemsFor(supabase, rows.map((row) => row.id));

  return rows.map((row) => ({ order: rowToOrder(row, itemsByPedido.get(row.id) || []) }));
};

/**
 * Solo los ids, para chequear unicidad al crear un pedido. Traer el listado
 * completo con items para eso era desperdicio puro.
 */
export const listOrderIds = async (): Promise<string[]> => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await (supabase as any).from(PEDIDOS_TABLE).select('id');
  if (error) throw new Error(error.message);
  return ((data || []) as Array<{ id: string }>).map((row) => row.id);
};

export const getOrderById = async (orderId: string): Promise<TiendaOrder | null> => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await (supabase as any)
    .from(PEDIDOS_TABLE)
    .select(PEDIDO_COLUMNS)
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const itemsByPedido = await fetchItemsFor(supabase, [data.id]);
  return rowToOrder(data, itemsByPedido.get(data.id) || []);
};

export const createOrder = async (order: TiendaOrder) => {
  const supabase = getSupabaseAdmin();

  // Se resuelve ANTES de insertar la cabecera. En cuanto la cabecera existe, el
  // widget del panel la ve por realtime e imprime el ticket, asi que todo lo
  // que se pueda hacer antes achica la ventana en la que un pedido puede
  // imprimirse y despues desaparecer por el rollback.
  const productoIdsValidos = await fetchProductoIdsValidos(supabase, order.items);

  const { error } = await (supabase as any).from(PEDIDOS_TABLE).insert([orderToRow(order)]);
  if (error) throw new Error(error.message);

  // Cabecera e items no comparten transaccion porque supabase-js no expone uno.
  // Si el insert de items falla, se borra la cabecera para no dejar un pedido
  // fantasma sin productos. Si esto llegara a pasar seguido, el paso siguiente
  // es mover createOrder a una funcion RPC en Postgres.
  try {
    const rows = itemsToRows(order, productoIdsValidos);
    if (rows.length > 0) {
      const { error: itemsError } = await (supabase as any).from(PEDIDO_ITEMS_TABLE).insert(rows);
      if (itemsError) throw new Error(itemsError.message);
    }
  } catch (itemsError) {
    await (supabase as any).from(PEDIDOS_TABLE).delete().eq('id', order.id);
    throw itemsError;
  }

  return { order };
};

/**
 * Lee el pedido, le aplica `updater` y lo guarda.
 *
 * El update va condicionado a `updated_at` (bloqueo optimista). Si otro proceso
 * modifico el pedido entre la lectura y la escritura, el WHERE no matchea, se
 * relee y se reintenta. Antes esto era read-parse-modify-write sobre un JSON
 * sin ninguna condicion, asi que dos confirmaciones simultaneas se pisaban y
 * una de las dos se perdia en silencio.
 */
export const updateOrderById = async (orderId: string, updater: (order: TiendaOrder) => TiendaOrder) => {
  const supabase = getSupabaseAdmin();
  const MAX_INTENTOS = 3;

  for (let intento = 0; intento < MAX_INTENTOS; intento += 1) {
    const { data: current, error: readError } = await (supabase as any)
      .from(PEDIDOS_TABLE)
      .select(PEDIDO_COLUMNS)
      .eq('id', orderId)
      .maybeSingle();

    if (readError) throw new Error(readError.message);
    if (!current) return null;

    const itemsByPedido = await fetchItemsFor(supabase, [current.id]);
    const previous = rowToOrder(current, itemsByPedido.get(current.id) || []);

    // El id no se puede reescribir: es la PK y la referencia de los items.
    const nextOrder = normalizeOrder({ ...updater(previous), id: previous.id });

    const { data: updated, error: updateError } = await (supabase as any)
      .from(PEDIDOS_TABLE)
      .update(orderToRow(nextOrder))
      .eq('id', orderId)
      .eq('updated_at', current.updated_at)
      .select('id');

    if (updateError) throw new Error(updateError.message);

    // 0 filas = alguien mas escribio primero. Se relee y se vuelve a intentar.
    if (!updated || updated.length === 0) continue;

    if (!sameItems(previous.items, nextOrder.items)) {
      await replaceItems(supabase, nextOrder);
    }

    return { order: nextOrder };
  }

  throw new Error('No se pudo actualizar el pedido: hubo modificaciones simultaneas. Reintenta.');
};

export const clearOrders = async () => {
  const supabase = getSupabaseAdmin();
  // Los items caen solos por ON DELETE CASCADE.
  const { error } = await (supabase as any)
    .from(PEDIDOS_TABLE)
    .delete()
    .not('id', 'is', null);
  if (error) throw new Error(error.message);
};

export const deleteOrderById = async (orderId: string) => {
  const supabase = getSupabaseAdmin();
  // Antes esto traia y parseaba TODOS los pedidos para encontrar uno. Ahora
  // borra por PK; los items se van por CASCADE.
  const { data, error } = await (supabase as any)
    .from(PEDIDOS_TABLE)
    .delete()
    .eq('id', orderId)
    .select('id');

  if (error) throw new Error(error.message);
  return Array.isArray(data) && data.length > 0;
};

// ---------------------------------------------------------------------------
// Stock (sin cambios: sigue operando sobre tienda_virtual_productos)
// ---------------------------------------------------------------------------

export const detectStockColumn = async () => {
  const supabase = getSupabaseAdmin();
  for (const col of STOCK_COLUMNS) {
    const { error } = await (supabase as any).from('reventa_productos_salon').select(`id, ${col}`).limit(1);
    if (!error) return col;
  }
  return null;
};

/** Se distingue del resto para que la ruta pueda responder 409 y no un 500. */
export class StockNoDisponibleError extends Error {
  readonly productos: string[];

  constructor(productos: string[]) {
    super(
      productos.length === 1
        ? `"${productos[0]}" ya no esta disponible. Quitalo del carrito para continuar.`
        : `Estos productos ya no estan disponibles: ${productos.join(', ')}. Quitalos del carrito para continuar.`
    );
    this.name = 'StockNoDisponibleError';
    this.productos = productos;
  }
}

/**
 * Corta el checkout si algun item del carrito ya no tiene stock en la sucursal.
 *
 * El catalogo usa `stock = 0` como "no disponible en esta sucursal", asi que un
 * producto puede apagarse entre que el cliente arma el carrito y confirma. Sin
 * esta validacion el pedido entraba igual y despues NO se podia confirmar:
 * `discountStockForOrder` lo rechazaba y quedaba un pedido zombie en el panel.
 *
 * Misma regla que el descuento: solo se controlan ids de catalogo (UUID). Las
 * promos y las variantes con sabor/pan no tienen stock propio.
 */
export const assertStockDisponible = async (order: TiendaOrder) => {
  const stockColumn = BRANCH_STOCK_COLUMNS[order.sucursal];
  const supabase = getSupabaseAdmin();

  // Un mismo producto puede venir en varias lineas del carrito: se controla el
  // total pedido, no cada linea por separado.
  const pedidoPorProducto = new Map<string, number>();
  for (const item of order.items) {
    if (!UUID_REGEX.test(item.id)) continue;
    pedidoPorProducto.set(item.id, (pedidoPorProducto.get(item.id) || 0) + toInt(item.cantidad));
  }
  if (pedidoPorProducto.size === 0) return;

  const { data, error } = await (supabase as any)
    .from('tienda_virtual_productos')
    .select(`id, nombre, activo, ${stockColumn}`)
    .in('id', [...pedidoPorProducto.keys()]);
  if (error) throw new Error(error.message);

  const sinStock: string[] = [];
  for (const row of (data || []) as any[]) {
    const pedido = pedidoPorProducto.get(String(row.id)) || 0;
    const nombre = String(row.nombre || 'Producto');
    if (row.activo === false) {
      sinStock.push(nombre);
      continue;
    }
    // null = sin control de stock: siempre disponible.
    if (row[stockColumn] == null) continue;
    if (Number(row[stockColumn]) < pedido) sinStock.push(nombre);
  }

  if (sinStock.length > 0) {
    throw new StockNoDisponibleError(sinStock);
  }
};

/**
 * Descuenta el stock de un pedido que se esta confirmando.
 *
 * No falla por falta de stock: devuelve los nombres en `faltantes` para que el
 * panel lo avise. Un pedido ya creado siempre se tiene que poder confirmar o
 * rechazar; la validacion que corta esta en el checkout.
 */
export const discountStockForOrder = async (order: TiendaOrder) => {
  const stockColumn = BRANCH_STOCK_COLUMNS[order.sucursal];
  const supabase = getSupabaseAdmin();
  const faltantes: string[] = [];

  for (const item of order.items) {
    // Los items de promo no son productos del catalogo: no tienen stock propio.
    if (!UUID_REGEX.test(item.id)) continue;

    const { data, error } = await (supabase as any)
      .from('tienda_virtual_productos')
      .select(`id, ${stockColumn}`)
      .eq('id', item.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) continue; // producto no encontrado, omitir

    // Si stock es null en BD, no hay nada que descontar
    if (data[stockColumn] == null) continue;

    const currentStock = Number(data[stockColumn]);
    if (currentStock < item.cantidad) {
      // Falta stock, pero el pedido YA existe: el cliente compro y hay que
      // poder cerrarlo. Antes esto tiraba y dejaba el pedido zombie, imposible
      // de confirmar para siempre. La barrera real esta en el checkout
      // (`assertStockDisponible`); aca solo se avisa al operador.
      faltantes.push(item.nombre);
    }

    // Nunca por debajo de 0: un stock negativo se leeria como disponible
    // negativo y ensuciaria el catalogo.
    const nuevoStock = Math.max(0, currentStock - item.cantidad);
    const { error: updateError } = await (supabase as any)
      .from('tienda_virtual_productos')
      .update({ [stockColumn]: nuevoStock })
      .eq('id', item.id);

    if (updateError) throw new Error(updateError.message);
  }

  return { faltantes };
};
