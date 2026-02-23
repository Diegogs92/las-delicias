import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAFE_NAME = /[^a-zA-Z0-9._-]/g;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const productId = String(formData.get('productId') || '').trim();
    const file = formData.get('file');

    if (!productId) {
      return NextResponse.json({ ok: false, error: 'productId requerido.' }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: 'Archivo requerido.' }, { status: 400 });
    }

    const mime = String(file.type || '').toLowerCase();
    if (!mime.includes('image')) {
      return NextResponse.json({ ok: false, error: 'Solo se permiten imagenes.' }, { status: 400 });
    }

    const extFromName = (file.name.split('.').pop() || '').replace(SAFE_NAME, '').toLowerCase();
    const ext = extFromName || 'jpg';
    const safeProductId = productId.replace(SAFE_NAME, '');
    const filePath = `tienda-virtual/salon_${safeProductId}_${Date.now()}.${ext}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage
      .from('empleados-fotos')
      .upload(filePath, buffer, { upsert: true, contentType: file.type || undefined });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const { data } = supabase.storage.from('empleados-fotos').getPublicUrl(filePath);
    return NextResponse.json({ ok: true, imageUrl: data.publicUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo subir la imagen.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

