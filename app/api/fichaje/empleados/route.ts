import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const codigo = url.searchParams.get('s')?.trim().toUpperCase();
  const token = url.searchParams.get('t')?.trim();

  if (!codigo || !token) {
    return NextResponse.json({ error: 'Parámetros faltantes.' }, { status: 400 });
  }

  let admin;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return NextResponse.json(
      { error: 'Configuración de Supabase faltante.' },
      { status: 500 },
    );
  }

  const { data: sucursal, error: sucursalError } = await admin
    .from('sucursales')
    .select('id, codigo, nombre, qr_token, activo')
    .eq('codigo', codigo)
    .maybeSingle();

  if (sucursalError) {
    return NextResponse.json({ error: sucursalError.message }, { status: 500 });
  }
  if (!sucursal || !sucursal.activo || sucursal.qr_token !== token) {
    return NextResponse.json({ error: 'QR inválido.' }, { status: 403 });
  }

  const { data: empleados, error: empleadosError } = await admin
    .from('empleados')
    .select('id, nombre, apellido, usuario, rol')
    .order('nombre', { ascending: true });

  if (empleadosError) {
    return NextResponse.json({ error: empleadosError.message }, { status: 500 });
  }

  const lista = (empleados ?? [])
    .filter((e) => e.rol !== 'admin')
    .map((e) => ({
      id: e.id,
      nombre: [e.nombre, e.apellido].filter(Boolean).join(' ').trim() || e.usuario,
      usuario: e.usuario,
    }));

  return NextResponse.json({
    sucursal: { id: sucursal.id, codigo: sucursal.codigo, nombre: sucursal.nombre },
    empleados: lista,
  });
}
