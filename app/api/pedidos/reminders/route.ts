import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendWhatsAppMessage, formatCurrency } from '@/lib/whatsapp';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP_BASE_URL = process.env.APP_BASE_URL ?? process.env.NEXT_PUBLIC_APP_URL;

const supabase = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
      },
    })
  : null;

export async function GET() {
  if (!supabase) {
    return NextResponse.json(
      {
        error: 'Supabase no está configurado en este entorno. Define SUPABASE_SERVICE_ROLE_KEY.',
      },
      { status: 500 }
    );
  }

  const baseUrl = APP_BASE_URL ? APP_BASE_URL.replace(/\/$/, '') : null;
  if (!baseUrl) {
    return NextResponse.json(
      {
        error: 'No se pudo determinar la URL base para generar los PDF. Define APP_BASE_URL o NEXT_PUBLIC_APP_URL.',
      },
      { status: 500 }
    );
  }

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  const { data: pedidos, error } = await supabase
    .from('pedidos')
    .select(
      `
        id,
        precio_total,
        sena,
        estado,
        fecha_retiro,
        cliente:clientes (
          apellido_nombre,
          telefono
        )
      `
    )
    .eq('fecha_retiro', tomorrowStr)
    .neq('estado_pedido', 'Entregado');

  if (error) {
    return NextResponse.json(
      {
        error: 'Error al consultar pedidos a recordar',
        details: error.message,
      },
      { status: 500 }
    );
  }

  if (!pedidos || pedidos.length === 0) {
    return NextResponse.json({
      message: 'No hay pedidos para recordar.',
      date: tomorrowStr,
      remindersSent: 0,
    });
  }

  const reminders = [];

  for (const pedido of pedidos) {
    const clienteRaw = Array.isArray(pedido.cliente) ? pedido.cliente[0] : pedido.cliente;
    const nombre = clienteRaw?.apellido_nombre ?? 'cliente';
    const telefono = clienteRaw?.telefono ?? '';
    const total = Number(pedido.precio_total ?? 0);
    const sena = Number(pedido.sena ?? 0);
    const saldo = total - sena;

    if (!telefono) {
      reminders.push({
        pedidoId: pedido.id,
        success: false,
        error: 'Pedido sin teléfono asignado',
      });
      continue;
    }

    const message = [
      `Hola ${nombre}, nos comunicamos desde Las Delicias para recordarte que tenés un pedido para retirar mañana.`,
      `El precio del pedido es ${formatCurrency(total)}, ya señaste ${formatCurrency(sena)}, te queda por pagar ${formatCurrency(saldo)}.`,
      '¡Te esperamos! Muchas gracias!',
    ].join(' ');

    try {
      const pdfUrl = `${baseUrl}/api/pedidos/${pedido.id}/pdf`;
      const result = await sendWhatsAppMessage(telefono, message, [pdfUrl]);
      reminders.push({
        pedidoId: pedido.id,
        ...result,
      });
    } catch (sendError: unknown) {
      reminders.push({
        pedidoId: pedido.id,
        success: false,
        error: sendError instanceof Error ? sendError.message : 'Error desconocido al enviar WhatsApp',
      });
    }
  }

  return NextResponse.json({
    message: 'Proceso finalizado',
    date: tomorrowStr,
    remindersSent: reminders.filter((item) => item.success).length,
    reminders,
  });
}
