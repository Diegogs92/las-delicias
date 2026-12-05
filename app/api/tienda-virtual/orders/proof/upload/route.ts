import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_ADMIN_TIENDA } from '@/lib/server/permisos';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAFE_NAME = /[^a-zA-Z0-9._-]/g;

export async function POST(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const formData = await request.formData();
    const orderId = String(formData.get('orderId') || '').trim();
    const file = formData.get('file');

    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'orderId requerido.' }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: 'Archivo requerido.' }, { status: 400 });
    }

    const mime = String(file.type || '').toLowerCase();
    const isPdf = mime.includes('pdf');
    const isImage = mime.includes('image');
    if (!isPdf && !isImage) {
      return NextResponse.json({ ok: false, error: 'Solo se permite imagen o PDF.' }, { status: 400 });
    }

    const extFromName = (file.name.split('.').pop() || '').replace(SAFE_NAME, '').toLowerCase();
    const ext = extFromName || (isPdf ? 'pdf' : 'jpg');
    const safeOrderId = orderId.replace(SAFE_NAME, '');
    const path = `tienda-virtual/comprobantes/${safeOrderId}_${Date.now()}.${ext}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage
      .from('empleados-documentos')
      .upload(path, buffer, { upsert: true, contentType: file.type || undefined });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const { data } = supabase.storage.from('empleados-documentos').getPublicUrl(path);
    return NextResponse.json({
      ok: true,
      fileUrl: data.publicUrl,
      fileType: isPdf ? 'pdf' : 'imagen',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo subir el comprobante.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
