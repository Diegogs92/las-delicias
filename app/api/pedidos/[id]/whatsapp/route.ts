import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { buildPedidoWhatsAppMessage } from '@/lib/pedidos/utils';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import type { Pedido } from '@/types/database';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false },
      })
    : null;

const sanitizeBaseUrl = (value?: string | null) => {
  if (!value) return null;
  return value.endsWith('/') ? value.slice(0, -1) : value;
};

async function obtenerPedidoCompleto(pedidoId: string) {
  if (!supabaseAdmin) return { error: 'Supabase no configurado.' };

  const { data: pedidoData, error: pedidoError } = await supabaseAdmin
    .from('pedidos')
    .select('*')
    .eq('id', pedidoId)
    .maybeSingle();

  if (pedidoError || !pedidoData) {
    return { error: 'Pedido no encontrado.' };
  }

  const [clienteResult, sandwichesResult] = await Promise.all([
    pedidoData.cliente_id
      ? supabaseAdmin
          .from('clientes')
          .select('*')
          .eq('id', pedidoData.cliente_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabaseAdmin.from('sandwiches').select('*').eq('pedido_id', pedidoId),
  ]);

  if (clienteResult.error) {
    return { error: 'No fue posible obtener el cliente del pedido.' };
  }
  if (sandwichesResult.error) {
    return { error: 'No fue posible obtener el detalle del pedido.' };
  }

  return {
    pedido: {
      ...pedidoData,
      cliente: clienteResult.data,
      sandwiches: sandwichesResult.data ?? [],
    },
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: 'Supabase no está configurado. Define NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.' },
      { status: 500 }
    );
  }
  const { id } = await context.params;

  if (!id) {
    return NextResponse.json({ error: 'ID de pedido inválido.' }, { status: 400 });
  }

  const { pedido, error } = await obtenerPedidoCompleto(id);

  if (error || !pedido) {
    return NextResponse.json({ error: error ?? 'Pedido no encontrado.' }, { status: 404 });
  }

  const telefono = pedido.cliente?.telefono;
  if (!telefono) {
    return NextResponse.json({ error: 'El pedido no tiene un teléfono asociado.' }, { status: 400 });
  }

  const mensaje = buildPedidoWhatsAppMessage(pedido as Pedido);
  if (!mensaje) {
    return NextResponse.json({
      error: 'El pedido debe estar señado o completado para enviar el mensaje de WhatsApp.',
    }, { status: 400 });
  }

  const originHeader = request.headers.get('origin');
  const baseUrl =
    sanitizeBaseUrl(process.env.APP_BASE_URL) ??
    sanitizeBaseUrl(process.env.NEXT_PUBLIC_APP_URL) ??
    sanitizeBaseUrl(originHeader);

  if (!baseUrl) {
    return NextResponse.json(
      { error: 'No se pudo determinar la URL base para generar el PDF.' },
      { status: 500 }
    );
  }

  const pdfUrl = `${baseUrl}/api/pedidos/${id}/pdf`;

  const resultado = await sendWhatsAppMessage(telefono, mensaje, [pdfUrl]);

  if (!resultado.success) {
    return NextResponse.json(
      {
        error: resultado.error ?? 'No se pudo enviar el mensaje de WhatsApp.',
        status: resultado.status,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    sid: resultado.sid,
    to: resultado.to,
  });
}
