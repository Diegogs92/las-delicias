import { NextResponse } from 'next/server';
import { requerirSesion } from '@/lib/server/sesion';
import { ROLES_ADMIN_TIENDA } from '@/lib/server/permisos';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET publico: la tienda muestra las promos. Las escrituras son del panel.
export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase as any)
      .from('tienda_virtual_promos')
      .select('*')
      .order('orden', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, promos: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error cargando promos.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const body = await request.json().catch(() => null);
    const nombre = String(body?.nombre || '').trim();
    const descripcion = String(body?.descripcion || '').trim();
    const precio = Number(body?.precio ?? 0);
    const fotoUrl = String(body?.fotoUrl || '').trim() || null;
    if (!nombre) return NextResponse.json({ ok: false, error: 'Nombre requerido.' }, { status: 400 });

    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase as any)
      .from('tienda_virtual_promos')
      .insert([{ nombre, descripcion, precio, foto_url: fotoUrl, activo: true, orden: Number(body?.orden ?? 0) }])
      .select()
      .single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, promo: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error creando promo.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const body = await request.json().catch(() => null);
    const id = String(body?.id || '').trim();
    if (!id) return NextResponse.json({ ok: false, error: 'ID requerido.' }, { status: 400 });

    const updates: Record<string, unknown> = {};
    if (body?.nombre !== undefined) updates.nombre = String(body.nombre).trim();
    if (body?.descripcion !== undefined) updates.descripcion = String(body.descripcion).trim();
    if (body?.precio !== undefined) updates.precio = Number(body.precio);
    if (body?.fotoUrl !== undefined) updates.foto_url = String(body.fotoUrl || '').trim() || null;
    if (body?.activo !== undefined) updates.activo = Boolean(body.activo);
    if (body?.orden !== undefined) updates.orden = Number(body.orden);

    const supabase = getSupabaseAdmin();
    const { data, error } = await (supabase as any)
      .from('tienda_virtual_promos')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, promo: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error actualizando promo.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const sesion = requerirSesion(request, ROLES_ADMIN_TIENDA);
  if (sesion instanceof NextResponse) return sesion;
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id) return NextResponse.json({ ok: false, error: 'ID requerido.' }, { status: 400 });

    const supabase = getSupabaseAdmin();
    const { error } = await (supabase as any)
      .from('tienda_virtual_promos')
      .delete()
      .eq('id', id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error eliminando promo.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
