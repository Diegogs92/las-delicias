import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';
import { verificarCredenciales, type EmpleadoLogin } from '@/lib/server/login';
import { aplicarCookieSesion } from '@/lib/server/sesion';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function buscarEmpleado(usuario: string): Promise<EmpleadoLogin | null> {
  const { data, error } = await (getSupabaseAdmin() as any)
    .from('empleados')
    .select('id, nombre, usuario, password_hash, rol, sucursal')
    .eq('usuario', usuario)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as EmpleadoLogin | null) ?? null;
}

export async function POST(request: Request) {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ ok: false, error: 'Sesión no configurada en el servidor.' }, { status: 500 });
    }
    const body = await request.json().catch(() => null);
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!username.trim() || !password.trim()) {
      return NextResponse.json({ ok: false, error: 'Usuario y contraseña requeridos.' }, { status: 400 });
    }

    const session = await verificarCredenciales(username, password, buscarEmpleado);
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Usuario o contraseña incorrectos.' }, { status: 401 });
    }

    return aplicarCookieSesion(NextResponse.json({ ok: true, session }), session);
  } catch (error) {
    console.error('Error verificando credenciales', error);
    return NextResponse.json({ ok: false, error: 'No se pudo iniciar sesión.' }, { status: 500 });
  }
}
