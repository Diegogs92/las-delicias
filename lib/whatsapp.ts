import { formatCurrency as formatCurrencyDisplay } from '@/lib/format';

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_WHATSAPP_FROM = process.env.TWILIO_WHATSAPP_FROM ?? '+5493816774201';

interface SendWhatsAppResult {
  to: string;
  success: boolean;
  status?: number;
  error?: string;
  sid?: string;
}

export async function sendWhatsAppMessage(
  to: string,
  body: string,
  mediaUrls: string[] = []
): Promise<SendWhatsAppResult> {
  if (!twilioConfigured()) {
    return {
      to,
      success: false,
      error: 'Twilio WhatsApp no está configurado. Define TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN y TWILIO_WHATSAPP_FROM.',
    };
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`;
  const params = new URLSearchParams();
  params.append('To', ensureWhatsAppPrefix(normalizePhone(to)));
  params.append('From', ensureWhatsAppPrefix(normalizePhone(TWILIO_WHATSAPP_FROM)));
  params.append('Body', body);
  mediaUrls
    .filter((url) => Boolean(url))
    .forEach((url) => params.append('MediaUrl', url));

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    return {
      to,
      success: false,
      status: response.status,
      error: errorText,
    };
  }

  const data = await response.json();
  return {
    to,
    success: true,
    status: response.status,
    sid: data.sid,
  };
}

function twilioConfigured() {
  return Boolean(TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_WHATSAPP_FROM);
}

function normalizePhone(raw: string): string {
  if (!raw) return '';
  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) {
    return digits;
  }
  if (!digits.startsWith('54')) {
    digits = `54${digits.replace(/^0+/, '')}`;
  }
  if (!digits.startsWith('+')) {
    digits = `+${digits}`;
  }
  return digits;
}

function ensureWhatsAppPrefix(phone: string) {
  if (!phone) return phone;
  return phone.startsWith('whatsapp:') ? phone : `whatsapp:${phone}`;
}

export const formatCurrency = (value: number) => formatCurrencyDisplay(value);
