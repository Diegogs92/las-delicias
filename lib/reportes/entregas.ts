import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

type SupabaseAdmin = ReturnType<typeof createClient<Database>>;

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export interface PedidoEntrega {
  id: string;
  codigo: string;
  cliente: string;
  telefono: string;
  fechaRetiro: string | null;
  horaRetiro: string | null;
  estadoPago: string;
  estadoPedido: string;
  sena: number;
  saldoRestantePagado: boolean;
  total: number;
}

export interface EntregasReport {
  date: string;
  totalPedidos: number;
  pedidos: PedidoEntrega[];
  pedidosSenados: PedidoEntrega[];
  pedidosPagados: PedidoEntrega[];
}

export const assertSupabaseConfigured = () => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supabase service role no configurado');
  }
};

const getSupabaseAdmin = (): SupabaseAdmin => {
  assertSupabaseConfigured();
  return createClient<Database>(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
};

export const normalizeDate = (value?: string | null) => {
  if (value && dateRegex.test(value)) return value;
  return new Date().toISOString().split('T')[0];
};

const formatCodigo = (pedido: any) => pedido.codigo || `#${String(pedido.id ?? '').slice(0, 8)}`;

export const fetchPedidosEntrega = async (date: string) => {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('pedidos')
    .select(
      `
        id,
        codigo,
        precio_total,
        sena,
        saldo_restante_pagado,
        estado_pago,
        estado_pedido,
        fecha_retiro,
        hora_retiro,
        cliente:clientes (
          apellido_nombre,
          telefono
        )
      `
    )
    .eq('fecha_retiro', date)
    .neq('estado_pedido', 'Cancelado')
    .order('hora_retiro', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  const pedidos = (data ?? []).map((pedido: any) => {
    const clienteData = Array.isArray(pedido.cliente) ? pedido.cliente[0] : pedido.cliente;
    return {
      id: pedido.id,
      codigo: formatCodigo(pedido),
      cliente: clienteData?.apellido_nombre ?? 'Sin nombre',
      telefono: clienteData?.telefono ?? '',
      fechaRetiro: pedido.fecha_retiro ?? null,
      horaRetiro: pedido.hora_retiro ?? null,
      estadoPago: pedido.estado_pago ?? '',
      estadoPedido: pedido.estado_pedido ?? '',
      sena: Number(pedido.sena ?? 0),
      saldoRestantePagado: Boolean(pedido.saldo_restante_pagado),
      total: Number(pedido.precio_total ?? 0),
    } as PedidoEntrega;
  });

  return pedidos;
};

export const generateEntregasReport = async (date: string): Promise<EntregasReport> => {
  const targetDate = normalizeDate(date);
  const pedidos = await fetchPedidosEntrega(targetDate);
  const pedidosPagados = pedidos.filter(
    (pedido) => pedido.saldoRestantePagado || pedido.estadoPago === 'Pagado totalmente'
  );
  const pedidosSenados = pedidos.filter((pedido) => {
    if (pedido.saldoRestantePagado) {
      return false;
    }
    const sena = Number(pedido.sena ?? 0);
    const saldoRestante = Math.max(Number(pedido.total ?? 0) - sena, 0);
    return pedido.estadoPago === 'Se\u00f1ado' && sena > 0 && saldoRestante > 0;
  });

  return {
    date: targetDate,
    totalPedidos: pedidos.length,
    pedidos,
    pedidosSenados,
    pedidosPagados,
  };
};
