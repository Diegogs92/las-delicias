import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

function resolverBaseUrl(req: Request): string {
  const fromEnv =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_BASE_URL ||
    '';
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  const url = new URL(req.url);
  return `${url.protocol}//${url.host}`;
}

export async function GET(request: Request) {
  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { error: 'Configuración de Supabase faltante.' },
      { status: 500 },
    );
  }

  const { data, error } = await admin
    .from('sucursales')
    .select('id, codigo, nombre, direccion, qr_token, latitud, longitud, radio_metros, activo')
    .eq('activo', true)
    .order('nombre', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const base = resolverBaseUrl(request);

  const sucursales = await Promise.all(
    (data ?? []).map(async (s) => {
      const url = `${base}/fichar?s=${encodeURIComponent(s.codigo)}&t=${encodeURIComponent(s.qr_token)}`;
      const qrDataUrl = await QRCode.toDataURL(url, {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 800,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      return {
        id: s.id,
        codigo: s.codigo,
        nombre: s.nombre,
        direccion: s.direccion,
        latitud: s.latitud,
        longitud: s.longitud,
        radio_metros: s.radio_metros,
        url,
        qr_data_url: qrDataUrl,
      };
    }),
  );

  return NextResponse.json({ sucursales });
}
