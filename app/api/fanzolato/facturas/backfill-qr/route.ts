import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

const QR_PREFIX = 'https://www.afip.gob.ar/fe/qr/?p=';

// Convierte un string base64url (ARCA buggeado) a base64 estándar URL-encoded.
// Devuelve null si el input no es base64url válido.
function reencodeQrParam(b64url: string): string | null {
  try {
    const json = Buffer.from(b64url, 'base64url').toString('utf8');
    // Validación mínima: tiene que parsear como JSON con los campos del QR fiscal
    const parsed = JSON.parse(json);
    if (typeof parsed?.ver !== 'number' || typeof parsed?.codAut !== 'number') {
      return null;
    }
    const b64std = Buffer.from(json, 'utf8').toString('base64');
    return encodeURIComponent(b64std);
  } catch {
    return null;
  }
}

// POST /api/fanzolato/facturas/backfill-qr
// Regenera qr_data.url de las facturas históricas que quedaron con base64url.
// Idempotente: las facturas ya migradas (URL-encoded) se ignoran.
export async function POST() {
  const db = getSupabaseAdmin();

  const { data: facturas, error } = await (db as any)
    .from('fanzolato_facturas')
    .select('id, qr_data')
    .eq('estado', 'emitida')
    .not('qr_data', 'is', null);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let actualizadas = 0;
  let saltadas    = 0;
  let invalidas   = 0;
  const errores: Array<{ id: string; motivo: string }> = [];

  for (const f of facturas ?? []) {
    const url: string | undefined = f.qr_data?.url;
    if (!url || !url.startsWith(QR_PREFIX)) {
      invalidas++;
      errores.push({ id: f.id, motivo: 'qr_data.url ausente o con prefijo inesperado' });
      continue;
    }

    const param = url.slice(QR_PREFIX.length);

    // Si ya contiene caracteres URL-encoded (%2B, %2F, %3D) o '+' '/' '=',
    // ya es base64 estándar — saltar.
    if (/%2B|%2F|%3D|\+|\/|=/i.test(param)) {
      saltadas++;
      continue;
    }

    const reencoded = reencodeQrParam(param);
    if (!reencoded) {
      invalidas++;
      errores.push({ id: f.id, motivo: 'no se pudo decodificar base64url' });
      continue;
    }

    const nuevaUrl = `${QR_PREFIX}${reencoded}`;
    const { error: updErr } = await (db as any)
      .from('fanzolato_facturas')
      .update({ qr_data: { ...f.qr_data, url: nuevaUrl } })
      .eq('id', f.id);

    if (updErr) {
      errores.push({ id: f.id, motivo: updErr.message });
      continue;
    }

    actualizadas++;
  }

  return NextResponse.json({
    total: facturas?.length ?? 0,
    actualizadas,
    saltadas,
    invalidas,
    errores,
  });
}
