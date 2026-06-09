import { supabase } from '@/lib/supabase';

/**
 * Resumen de Sanguchitos para Contabilidad.
 * Reusa la misma fuente (tabla pedidos) y las mismas métricas clave que la página
 * de Estadísticas, pero acotado a un período y sin la maquinaria de gráficos/fiestas,
 * que es propia del dashboard de estadísticas.
 */

type PedidoRow = {
  id: string;
  created_at?: string | null;
  fecha_retiro?: string | null;
  estado_pedido?: string | null;
  estado_pago?: string | null;
  precio_total?: number | null;
  cliente?: { apellido_nombre?: string | null } | null;
  sandwiches?: Array<{ cantidad?: number | null; variedad?: string | null }> | null;
};

export interface SanguchitosResumen {
  totalPedidos: number;
  totalIngresos: number;
  totalSandwiches: number;
  pedidosPagados: number;
  pedidosSenados: number;
  ticketPromedio: number;
  promedioProductos: number;
  ingresoPorProducto: number;
  clientesUnicos: number;
  topProductos: Array<{ nombre: string; cantidad: number }>;
  topClientes: Array<{ nombre: string; cantidad: number }>;
  estados: Array<{ estado: string; cantidad: number }>;
}

const safeDate = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export async function buildSanguchitosResumen(from: string, to: string): Promise<SanguchitosResumen> {
  const fromIso = new Date(`${from}T00:00:00`).toISOString();
  const toIso = new Date(`${to}T23:59:59.999`).toISOString();

  const { data, error } = await supabase
    .from('pedidos')
    .select(
      'id, created_at, fecha_retiro, estado_pedido, estado_pago, precio_total, cliente:clientes(apellido_nombre), sandwiches(cantidad, variedad)',
    )
    .gte('created_at', fromIso)
    .lte('created_at', toIso);

  if (error) throw error;

  const pedidos = (data as PedidoRow[]) ?? [];

  const totalPedidos = pedidos.length;
  const totalIngresos = pedidos.reduce((sum, pedido) => sum + Number(pedido.precio_total ?? 0), 0);
  const totalSandwiches = pedidos.reduce((sum, pedido) => {
    const items = Array.isArray(pedido.sandwiches) ? pedido.sandwiches : [];
    return sum + items.reduce((acc, item) => acc + Number(item.cantidad ?? 0), 0);
  }, 0);
  const pedidosPagados = pedidos.filter(
    (pedido) => (pedido.estado_pago ?? '').toLowerCase() === 'pagado totalmente',
  ).length;
  const pedidosSenados = pedidos.filter(
    (pedido) => (pedido.estado_pago ?? '').toLowerCase() === 'señado',
  ).length;
  const ticketPromedio = totalPedidos > 0 ? totalIngresos / totalPedidos : 0;
  const promedioProductos = totalPedidos > 0 ? totalSandwiches / totalPedidos : 0;
  const ingresoPorProducto = totalSandwiches > 0 ? totalIngresos / totalSandwiches : 0;

  const productosMap = new Map<string, number>();
  pedidos.forEach((pedido) => {
    (pedido.sandwiches ?? []).forEach((item) => {
      const key = item.variedad ?? 'Sin variedad';
      productosMap.set(key, (productosMap.get(key) ?? 0) + Number(item.cantidad ?? 0));
    });
  });
  const topProductos = Array.from(productosMap.entries())
    .map(([nombre, cantidad]) => ({ nombre, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad)
    .slice(0, 6);

  const clientesMap = new Map<string, number>();
  pedidos.forEach((pedido) => {
    const cliente = pedido.cliente?.apellido_nombre || 'Sin cliente';
    clientesMap.set(cliente, (clientesMap.get(cliente) ?? 0) + 1);
  });
  const clientesUnicos = clientesMap.size;
  const topClientes = Array.from(clientesMap.entries())
    .map(([nombre, cantidad]) => ({ nombre, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad)
    .slice(0, 6);

  const estadosMap = new Map<string, number>();
  pedidos.forEach((pedido) => {
    const estado = pedido.estado_pedido || 'Sin estado';
    estadosMap.set(estado, (estadosMap.get(estado) ?? 0) + 1);
  });
  const estados = Array.from(estadosMap.entries())
    .map(([estado, cantidad]) => ({ estado, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad);

  return {
    totalPedidos,
    totalIngresos,
    totalSandwiches,
    pedidosPagados,
    pedidosSenados,
    ticketPromedio,
    promedioProductos,
    ingresoPorProducto,
    clientesUnicos,
    topProductos,
    topClientes,
    estados,
  };
}
