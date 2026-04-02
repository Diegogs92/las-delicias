import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { generateSixDigitOrderId } from '@/lib/tiendaVirtualOrderId';

export type TiendaOrderItem = {
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  subtotal: number;
  unidadDeVenta?: string | null;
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
  items: TiendaOrderItem[];
};

type CommentRow = {
  id: string;
  mensaje: string;
  autor_nombre: string | null;
  autor_usuario: string | null;
  created_at: string;
};

export const ORDER_AUTHOR_USER = 'tienda_virtual_order';
const ORDER_PREFIX = 'TV_ORDER:';
const STOCK_COLUMNS = ['stock', 'cantidad_stock', 'cantidad_disponible'] as const;
const BRANCH_STOCK_COLUMNS: Record<TiendaOrderBranch, string> = {
  fanzolato: 'stock_fanzolato',
  don_bosco: 'stock_don_bosco',
};

const normalizeOrder = (input: any): TiendaOrder => {
  const items: TiendaOrderItem[] = Array.isArray(input?.items)
    ? input.items.map((item: any) => ({
        id: String(item?.id || ''),
        nombre: String(item?.nombre || ''),
        precio: Number(item?.precio || 0),
        cantidad: Number(item?.cantidad || 0),
        subtotal: Number(item?.subtotal || 0),
        ...(item?.unidadDeVenta ? { unidadDeVenta: String(item.unidadDeVenta) } : {}),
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
    items,
  };
};

export const getOrderPayableTotal = (order: Pick<TiendaOrder, 'total' | 'costoEnvio'>) =>
  Math.round(Number(order.total || 0) + Number(order.costoEnvio || 0));

const encodeOrderMessage = (order: TiendaOrder) => `${ORDER_PREFIX}${JSON.stringify(order)}`;

const decodeOrderMessage = (message: string): TiendaOrder | null => {
  if (!message.startsWith(ORDER_PREFIX)) return null;
  try {
    const payload = JSON.parse(message.slice(ORDER_PREFIX.length));
    return normalizeOrder(payload);
  } catch {
    return null;
  }
};

export const listOrders = async () => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await (supabase as any)
    .from('comentarios')
    .select('id, mensaje, autor_nombre, autor_usuario, created_at')
    .eq('autor_usuario', ORDER_AUTHOR_USER)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  const rows = (data || []) as CommentRow[];
  return rows
    .map((row) => {
      const order = decodeOrderMessage(String(row.mensaje || ''));
      if (!order) return null;
      return { commentId: row.id, order };
    })
    .filter(Boolean) as Array<{ commentId: string; order: TiendaOrder }>;
};

export const createOrder = async (order: TiendaOrder) => {
  const supabase = getSupabaseAdmin();
  const payload = {
    mensaje: encodeOrderMessage(order),
    autor_nombre: `tv_order:${order.id}`,
    autor_usuario: ORDER_AUTHOR_USER,
  };

  const { data, error } = await (supabase as any)
    .from('comentarios')
    .insert([payload])
    .select('id, mensaje, autor_nombre, autor_usuario, created_at')
    .single();

  if (error) throw new Error(error.message);
  return { commentId: String(data.id), order };
};

export const updateOrderById = async (orderId: string, updater: (order: TiendaOrder) => TiendaOrder) => {
  const supabase = getSupabaseAdmin();
  const rows = await listOrders();
  const found = rows.find((row) => row.order.id === orderId);
  if (!found) return null;

  const nextOrder = normalizeOrder(updater(found.order));
  const { error } = await (supabase as any)
    .from('comentarios')
    .update({
      mensaje: encodeOrderMessage(nextOrder),
      autor_nombre: `tv_order:${nextOrder.id}`,
      autor_usuario: ORDER_AUTHOR_USER,
    })
    .eq('id', found.commentId);

  if (error) throw new Error(error.message);
  return { commentId: found.commentId, order: nextOrder };
};

export const clearOrders = async () => {
  const supabase = getSupabaseAdmin();
  const { error } = await (supabase as any).from('comentarios').delete().eq('autor_usuario', ORDER_AUTHOR_USER);
  if (error) throw new Error(error.message);
};

export const deleteOrderById = async (orderId: string) => {
  const supabase = getSupabaseAdmin();
  const rows = await listOrders();
  const found = rows.find((row) => row.order.id === orderId);
  if (!found) return false;

  const { error } = await (supabase as any).from('comentarios').delete().eq('id', found.commentId);
  if (error) throw new Error(error.message);
  return true;
};

export const detectStockColumn = async () => {
  const supabase = getSupabaseAdmin();
  for (const col of STOCK_COLUMNS) {
    const { error } = await (supabase as any).from('reventa_productos_salon').select(`id, ${col}`).limit(1);
    if (!error) return col;
  }
  return null;
};

const detectBranchStockColumn = async (sucursal: TiendaOrderBranch) => {
  const column = BRANCH_STOCK_COLUMNS[sucursal];
  const supabase = getSupabaseAdmin();
  const { error } = await (supabase as any).from('reventa_productos_salon').select(`id, ${column}`).limit(1);
  if (!error) return column;
  return null;
};

export const discountStockForOrder = async (order: TiendaOrder) => {
  const stockColumn = BRANCH_STOCK_COLUMNS[order.sucursal];
  const supabase = getSupabaseAdmin();

  for (const item of order.items) {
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
      throw new Error(`Stock insuficiente para ${item.nombre}.`);
    }

    const { error: updateError } = await (supabase as any)
      .from('tienda_virtual_productos')
      .update({ [stockColumn]: currentStock - item.cantidad })
      .eq('id', item.id);

    if (updateError) throw new Error(updateError.message);
  }
};
