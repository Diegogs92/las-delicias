import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_ADMIN_TIENDA } from '@/lib/server/permisos';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAFE_NAME = /[^a-zA-Z0-9._-]/g;
const PRODUCT_IMAGE_BUCKET = process.env.TIENDA_PRODUCTOS_BUCKET || 'tienda-productos';

export async function POST(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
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
      .from(PRODUCT_IMAGE_BUCKET)
      .upload(filePath, buffer, { upsert: true, contentType: file.type || undefined });

    if (error) {
      const isMissingBucket = /bucket not found/i.test(error.message || '');
      const hint = isMissingBucket
        ? ` Crea el bucket "${PRODUCT_IMAGE_BUCKET}" en Supabase Storage (publico).`
        : '';
      return NextResponse.json(
        { ok: false, error: `${error.message}.${hint}`.trim() },
        { status: 500 }
      );
    }

    const { data } = supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(filePath);
    return NextResponse.json({ ok: true, imageUrl: data.publicUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo subir la imagen.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
