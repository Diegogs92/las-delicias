import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const sucursalId = body?.sucursal_id as string | undefined;
  const geoHabilitado = body?.geo_habilitado as boolean | undefined;

  if (!sucursalId || typeof geoHabilitado !== 'boolean') {
    return NextResponse.json({ error: 'Parámetros inválidos.' }, { status: 400 });
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json({ error: 'Configuración de Supabase faltante.' }, { status: 500 });
  }

  const { error } = await admin
    .from('sucursales')
    .update({ geo_habilitado: geoHabilitado })
    .eq('id', sucursalId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, geo_habilitado: geoHabilitado });
}
