import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient<Database>(supabaseUrl, supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export async function POST(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: 'Configuración de Supabase faltante.' },
      { status: 500 }
    );
  }

  const body = await request.json().catch(() => null);
  const mensaje = typeof body?.mensaje === 'string' ? body.mensaje.trim() : '';

  if (!mensaje) {
    return NextResponse.json({ error: 'Mensaje requerido.' }, { status: 400 });
  }

  const payload: Database['public']['Tables']['comentarios']['Insert'] = {
    mensaje,
    autor_nombre: typeof body?.autor_nombre === 'string' ? body.autor_nombre.trim() || null : null,
    autor_usuario: typeof body?.autor_usuario === 'string' ? body.autor_usuario.trim() || null : null,
  };

  // Cast necesario por discrepancia de tipos en build (schema cache).
  const { error } = await supabaseAdmin.from('comentarios' as any).insert([payload] as any);

  if (error) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
