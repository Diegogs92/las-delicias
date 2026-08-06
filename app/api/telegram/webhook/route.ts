import { NextResponse } from 'next/server';
import { discountStockForOrder, getOrderById, getOrderPayableTotal, updateOrderById } from '@/lib/tiendaVirtualOrders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type TelegramMessage = {
  message_id?: number;
  text?: string;
  caption?: string;
  chat?: { id?: number };
  photo?: Array<{ file_id?: string }>;
  document?: { file_id?: string; mime_type?: string };
};

const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || '';
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';

const normalizeMoney = (raw: string) => {
  const cleaned = raw.replace(/[^\d,.-]/g, '').trim();
  if (!cleaned) return null;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    return Math.round(Number(cleaned.replace(/\./g, '').replace(',', '.')));
  }
  if (cleaned.includes(',')) {
    return Math.round(Number(cleaned.replace(',', '.')));
  }
  return Math.round(Number(cleaned));
};

const extractOrderId = (text: string) => {
  const match = text.match(/\bped-\d{6,}\b/i);
  return match ? match[0].toLowerCase() : null;
};

const extractAmount = (text: string) => {
  const montoWithLabel = text.match(/monto[\s:]*\$?\s*([0-9][0-9.,]*)/i);
  if (montoWithLabel?.[1]) return normalizeMoney(montoWithLabel[1]);
  const anyCurrency = text.match(/\$\s*([0-9][0-9.,]*)/);
  if (anyCurrency?.[1]) return normalizeMoney(anyCurrency[1]);
  const generic = text.match(/\b([0-9]{3,})\b/);
  if (generic?.[1]) return normalizeMoney(generic[1]);
  return null;
};

const hasProofFile = (message: TelegramMessage) => {
  const hasPhoto = Array.isArray(message.photo) && message.photo.length > 0;
  const mime = String(message.document?.mime_type || '').toLowerCase();
  const hasPdfOrImageDoc =
    Boolean(message.document?.file_id) &&
    (mime.includes('pdf') || mime.includes('image') || mime.includes('jpg') || mime.includes('jpeg') || mime.includes('png'));
  return hasPhoto || hasPdfOrImageDoc;
};

const getProofType = (message: TelegramMessage): 'imagen' | 'pdf' | null => {
  if (Array.isArray(message.photo) && message.photo.length > 0) return 'imagen';
  const mime = String(message.document?.mime_type || '').toLowerCase();
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('image') || mime.includes('jpg') || mime.includes('jpeg') || mime.includes('png')) return 'imagen';
  return null;
};

const getProofFileId = (message: TelegramMessage) => {
  if (Array.isArray(message.photo) && message.photo.length > 0) {
    const last = message.photo[message.photo.length - 1];
    return last?.file_id || null;
  }
  return message.document?.file_id || null;
};

const sendBotMessage = async (chatId: number, text: string) => {
  if (!TELEGRAM_BOT_TOKEN || !chatId) return;
  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
  } catch (error) {
    console.error('No se pudo responder por Telegram:', error);
  }
};

export async function POST(request: Request) {
  try {
    if (WEBHOOK_SECRET) {
      const querySecret = new URL(request.url).searchParams.get('secret');
      const headerSecret = request.headers.get('x-telegram-bot-api-secret-token');
      if (querySecret !== WEBHOOK_SECRET && headerSecret !== WEBHOOK_SECRET) {
        return NextResponse.json({ ok: false, error: 'Unauthorized webhook.' }, { status: 401 });
      }
    }

    const update = (await request.json().catch(() => null)) as any;
    const message = (update?.message || update?.edited_message) as TelegramMessage | undefined;
    if (!message) return NextResponse.json({ ok: true, ignored: 'No message payload.' });

    const text = String(message.caption || message.text || '').trim();
    const chatId = Number(message.chat?.id || 0);
    const orderId = extractOrderId(text);
    const amount = extractAmount(text);
    const proofAttached = hasProofFile(message);

    if (!orderId) {
      await sendBotMessage(chatId, 'No encontre codigo de pedido. Inclui algo como: ped-123456.');
      return NextResponse.json({ ok: true, ignored: 'No order code.' });
    }

    // Los ids se guardan siempre en minuscula (ensureSixDigitOrderId los
    // normaliza), asi que alcanza con bajar el que llega por Telegram en vez de
    // traer todos los pedidos y comparar uno por uno.
    const found = await getOrderById(orderId.toLowerCase());
    if (!found) {
      await sendBotMessage(chatId, `No encontre el pedido ${orderId}. Verifica el codigo.`);
      return NextResponse.json({ ok: true, ignored: 'Order not found.' });
    }

    const nowIso = new Date().toISOString();
    const proofType = getProofType(message);
    const proofId = getProofFileId(message);

    const proofUpdated = await updateOrderById(found.id, (prev) => ({
      ...prev,
      comprobanteRecibido: proofAttached,
      comprobanteMonto: amount,
      comprobanteRecibidoAt: proofAttached ? nowIso : prev.comprobanteRecibidoAt,
      comprobanteArchivoTipo: proofType,
      comprobanteArchivoId: proofId,
    }));

    if (!proofUpdated) {
      await sendBotMessage(chatId, `No se pudo actualizar el pedido ${found.id}.`);
      return NextResponse.json({ ok: true, ignored: 'Update failed.' });
    }

    const nextOrder = proofUpdated.order;
    if (!proofAttached) {
      await sendBotMessage(chatId, 'Recibi tu mensaje, pero falta adjuntar imagen o PDF del comprobante.');
      return NextResponse.json({ ok: true, orderId: nextOrder.id, status: nextOrder.estado });
    }
    if (amount == null) {
      await sendBotMessage(chatId, `Recibi el comprobante de ${nextOrder.id}. Ahora envia el monto exacto en el mismo mensaje.`);
      return NextResponse.json({ ok: true, orderId: nextOrder.id, status: nextOrder.estado });
    }
    const expectedTotal = getOrderPayableTotal(nextOrder);
    if (Math.round(amount) !== expectedTotal) {
      await sendBotMessage(
        chatId,
        `El monto no coincide para ${nextOrder.id}. Esperado: $${expectedTotal}. Recibido: $${Math.round(amount)}.`
      );
      return NextResponse.json({ ok: true, orderId: nextOrder.id, status: nextOrder.estado });
    }

    if (found.estado === 'confirmada') {
      await sendBotMessage(chatId, `El pedido ${nextOrder.id} ya estaba confirmado.`);
      return NextResponse.json({ ok: true, orderId: nextOrder.id, status: 'confirmada' });
    }

    await discountStockForOrder(nextOrder);
    const confirmed = await updateOrderById(nextOrder.id, (prev) => ({
      ...prev,
      estado: 'confirmada',
      confirmadoAt: nowIso,
    }));

    await sendBotMessage(chatId, `Comprobante validado. Pedido ${nextOrder.id} confirmado.`);
    return NextResponse.json({ ok: true, orderId: nextOrder.id, status: confirmed?.order.estado || 'confirmada' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Webhook error';
    console.error('Telegram webhook error:', error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
