import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_ADMIN_TIENDA } from '@/lib/server/permisos';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'tienda-virtual-fotos';

// Galeria del panel (/tienda-virtual-config): solo con sesion.
export async function GET(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.storage.from(BUCKET).list('', {
      limit: 500,
      sortBy: { column: 'name', order: 'asc' },
    });

    if (error) throw error;

    const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
    const photos = (data || [])
      .filter((f) => {
        const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
        return IMAGE_EXTENSIONS.has(ext);
      })
      .map((f) => {
        const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(f.name);
        return { name: f.name, url: urlData.publicUrl };
      });

    return NextResponse.json({ ok: true, photos });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo listar las fotos.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
